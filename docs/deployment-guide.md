# Deployment Guide (Local & AWS `ap-south-1`)

## Local Development Setup
1. Create MySQL 8 database `smart_food_court_db` and least-privilege user.
2. Configure `backend/.env` from `backend/.env.example`.
3. Run `flask db upgrade` inside `backend/` to apply migrations.
4. Provision the first Admin securely via `flask create-admin` (interactive prompt or `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME`).
5. Start backend: `python run.py` (port `5000`).
6. Configure `frontend/.env` from `frontend/.env.example`, install packages (`npm install`), and run `npm run dev` (port `5173`).

## Production AWS Deployment (`ap-south-1`)
1. Provision VPC, subnets, and security groups (`aws/networking.md`).
2. Provision private RDS MySQL 8 (`aws/rds.md`) and run `flask db upgrade` from a controlled bastion/CI runner.
3. Provision private S3 buckets for frontend static build and vendor media (`aws/s3-cloudfront.md`).
4. Launch ALB + ASG with Ubuntu EC2 running Nginx + Gunicorn + systemd (`aws/ec2.md`, `aws/alb-asg.md`).
5. Build frontend (`npm run build`), upload `frontend/dist/` to the private S3 frontend bucket, and invalidate CloudFront cache.
6. Configure CloudWatch alarms, SNS topic, and CloudTrail (`aws/monitoring.md`).
