# AWS Deployment Guide (`ap-south-1` Mumbai)

> **Important**: Never provision AWS resources without explicit authorization and budget review.

## Step 1: VPC & Networking Setup
1. Create VPC `sfc-prod-vpc` (`10.0.0.0/16`) in `ap-south-1`.
2. Create 2 Public Subnets (`10.0.1.0/24` in `ap-south-1a`, `10.0.2.0/24` in `ap-south-1b`) and 2 Private Subnets (`10.0.11.0/24` in `ap-south-1a`, `10.0.12.0/24` in `ap-south-1b`).
3. Attach Internet Gateway `sfc-igw` and configure route tables and security groups (`sfc-alb-sg`, `sfc-app-sg`, `sfc-rds-sg`).

## Step 2: Tier 3 — Amazon RDS MySQL
1. Create DB Subnet Group `sfc-rds-subnet-group` using `10.0.11.0/24` and `10.0.12.0/24`.
2. Launch RDS MySQL 8.0 (`db.t3.micro` or `db.t4g.micro` for dev/portfolio; Multi-AZ for prod):
   - Initial database name: `smart_food_court_db`
   - Public access: **No**
   - Security group: `sfc-rds-sg`
   - Storage encryption: Enabled with AWS KMS.

## Step 3: Tier 2 — EC2, Gunicorn, Nginx & ALB
1. Launch EC2 instance(s) in `ap-south-1` with IAM Role `sfc-ec2-app-role`.
2. Install Python 3.11+, Nginx, and MySQL client libraries:
   ```bash
   sudo dnf update -y
   sudo dnf install -y python3 python3-pip nginx git
   ```
3. Clone/deploy `backend/` to `/opt/smart-food-court/backend`, create `.venv`, install `requirements.txt`, configure `/opt/smart-food-court/.env` pointing `DATABASE_URL` to the RDS endpoint.
4. Run database migrations and seed:
   ```bash
   export FLASK_APP=run.py
   .venv/bin/flask db upgrade
   .venv/bin/python seed.py
   ```
5. Install `aws/deployment/gunicorn.service` and `aws/deployment/nginx.conf`:
   ```bash
   sudo mkdir -p /var/log/smart-food-court
   sudo chown ec2-user:ec2-user /var/log/smart-food-court
   sudo systemctl daemon-reload
   sudo systemctl enable --now smart-food-court nginx
   ```
6. Create an Application Load Balancer in Public Subnets forwarding HTTPS `:443` to target group on EC2 `:80` (health check `/api/health`).
7. (Optional Scaling) Create an AMI & Launch Template from the configured EC2 instance and attach an Auto Scaling Group (`min=2`, `max=4`) behind the ALB.

## Step 4: Tier 1 — React Frontend on S3 + CloudFront (OAC)
1. Build frontend with production API URL:
   ```bash
   cd frontend
   VITE_API_BASE_URL=https://api.yourdomain.com/api npm run build
   ```
2. Create private S3 bucket (`sfc-prod-frontend-ap-south-1`) with **Block All Public Access = ON**.
3. Upload `frontend/dist/` to S3:
   ```bash
   aws s3 sync dist/ s3://sfc-prod-frontend-ap-south-1 --delete --region ap-south-1
   ```
4. Create CloudFront distribution pointing to the S3 bucket using **Origin Access Control (OAC)**, set Default Root Object = `index.html`, and add Custom Error Responses (`403 -> /index.html 200`, `404 -> /index.html 200`) for React Router.
5. Update backend `CORS_ORIGINS` to `https://<cloudfront-domain>.cloudfront.net`.
