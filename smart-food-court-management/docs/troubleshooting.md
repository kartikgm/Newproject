# AWS & Application Troubleshooting Runbook

## 1. EC2 SSH Connection Failure
- **Symptoms**: `ssh: connect to host <IP> port 22: Connection timed out` or `Permission denied (publickey)`.
- **Linux Commands**:
  ```bash
  chmod 400 sfc-key.pem
  ssh -vvv -i sfc-key.pem ec2-user@<EC2_PUBLIC_IP>
  ```
- **AWS Console Steps**:
  1. Check **EC2 -> Security Groups** (`sfc-app-sg`): verify inbound TCP `22` allows your current public IP (`/32`).
  2. Verify the EC2 instance is in a **Public Subnet** with an Internet Gateway route (`0.0.0.0/0 -> igw-...`) and has a Public IPv4 assigned.
  3. Check **Network ACLs** allow inbound `22` and outbound ephemeral ports `1024-65535`.
  4. Use **AWS Systems Manager Session Manager** if port 22 is intentionally closed.

## 2. Flask Application Failure
- **Symptoms**: Service fails to start or crashes on boot.
- **Linux Commands**:
  ```bash
  sudo systemctl status smart-food-court -l
  sudo journalctl -u smart-food-court -n 100 --no-pager
  tail -n 100 /var/log/smart-food-court/error.log
  cd /opt/smart-food-court/backend && .venv/bin/python -c "from app import create_app; create_app('production')"
  ```
- **Common Causes**: Missing `.env` variables (`SECRET_KEY`, `DATABASE_URL`), wrong file permissions, or unapplied migrations (`flask db upgrade`).

## 3. Nginx 502 Bad Gateway
- **Symptoms**: Browser/ALB receives HTTP `502 Bad Gateway`.
- **Linux Commands**:
  ```bash
  sudo nginx -t
  sudo tail -n 50 /var/log/nginx/error.log
  ss -tlnp | grep 5000
  sudo systemctl restart smart-food-court nginx
  ```
- **Root Cause**: Gunicorn is not listening on `127.0.0.1:5000` or SELinux blocks Nginx upstream connections (`sudo setsebool -P httpd_can_network_connect 1`).

## 4. RDS Connection Timeout
- **Symptoms**: `pymysql.err.OperationalError: (2003, "Can't connect to MySQL server ... timed out")`.
- **Linux Commands**:
  ```bash
  nc -zv <rds-endpoint>.ap-south-1.rds.amazonaws.com 3306
  nslookup <rds-endpoint>.ap-south-1.rds.amazonaws.com
  ```
- **AWS Console Steps**:
  1. Verify EC2 and RDS are in the **same VPC** (`10.0.0.0/16`).
  2. Open **RDS -> Connectivity & security -> VPC security groups** (`sfc-rds-sg`) -> Inbound rules: allow TCP `3306` from source `sfc-app-sg`.
  3. Confirm RDS status is `Available`.

## 5. MySQL Access Denied
- **Symptoms**: `(1045, "Access denied for user 'sfc_app'@'10.0.x.x' (using password: YES)")`.
- **Linux Commands**:
  ```bash
  mysql -h <rds-endpoint> -u sfc_app -p smart_food_court_db
  ```
- **Resolution**: Verify username/password in `.env` or SSM Parameter Store, URL-encode special characters (`@`, `#`, `/`) in `DATABASE_URL`, and verify MySQL user grants (`SHOW GRANTS FOR 'sfc_app'@'%';`).

## 6. Security Group Configuration Issues
- **Symptoms**: ALB health checks failing (`Unhealthy`), or app cannot reach RDS.
- **AWS Console Steps**:
  1. **EC2 -> Target Groups -> Health checks**: ensure path is `/api/health` and matcher is `200`.
  2. Verify `sfc-app-sg` allows TCP `80` from `sfc-alb-sg` (not just `127.0.0.1` or wrong SG ID).
  3. Verify `sfc-rds-sg` references `sfc-app-sg` ID on port `3306`.

## 7. S3 Access Denied (Media or Deployment)
- **Symptoms**: `AccessDenied` (403) when uploading menu images or syncing build artifacts.
- **Linux Commands**:
  ```bash
  aws sts get-caller-identity
  aws s3 ls s3://sfc-prod-media-ap-south-1/ --region ap-south-1
  ```
- **AWS Console Steps**:
  1. Confirm EC2 has the `sfc-ec2-app-role` IAM instance profile attached.
  2. Check IAM policy includes `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` on `arn:aws:s3:::sfc-prod-media-ap-south-1/menu/*` and `kms:GenerateDataKey` if bucket uses SSE-KMS.

## 8. CloudFront 403 Errors
- **Symptoms**: Loading `/orders` or `/admin` directly returns `403 Forbidden` XML from S3.
- **AWS Console Steps**:
  1. Ensure CloudFront **Origin Access Control (OAC)** is attached to the S3 origin and S3 Bucket Policy grants `s3:GetObject` to `cloudfront.amazonaws.com` with `AWS:SourceArn`.
  2. Add **CloudFront Custom Error Responses**: HTTP `403` -> `/index.html` with HTTP `200`, and HTTP `404` -> `/index.html` with HTTP `200` for React Router deep links.
  3. Create a CloudFront Invalidation (`/*`) after deploying a new `dist/` build.

## 9. CORS Errors
- **Symptoms**: Browser console shows `Access-Control-Allow-Origin` missing or blocked.
- **Resolution**:
  ```bash
  grep CORS_ORIGINS /opt/smart-food-court/.env
  ```
  Ensure `CORS_ORIGINS` contains the exact CloudFront origin (`https://dxxxxxxxx.cloudfront.net` without trailing slash). Restart Gunicorn (`sudo systemctl restart smart-food-court`). Also verify Nginx is not stripping headers or failing before Flask runs (`502` responses lack CORS headers).

## 10. High EC2 CPU Utilization
- **Symptoms**: CloudWatch `CPUUtilization >= 75%` alarm triggers.
- **Linux Commands**:
  ```bash
  top -H
  ps aux --sort=-%cpu | head -n 15
  ```
- **AWS Console Steps**:
  1. Inspect Gunicorn worker count (`2 * CPU_CORES + 1`) and slow SQL queries.
  2. Upgrade EC2 instance type or verify **Auto Scaling Group** target tracking policy (`CPUUtilization = 65%`) scales out new instances.

## 11. Database Storage Problems
- **Symptoms**: CloudWatch `FreeStorageSpace < 2 GB` alarm or RDS `storage-full` state.
- **SQL & AWS Console Steps**:
  1. Check largest tables:
     ```sql
     SELECT table_name, ROUND((data_length + index_length) / 1024 / 1024, 2) AS size_mb
     FROM information_schema.tables WHERE table_schema = 'smart_food_court_db' ORDER BY size_mb DESC;
     ```
  2. In **RDS Console -> Modify**: enable **Storage Autoscaling** and increase Allocated Storage. Archive old `audit_logs` / `notifications` to S3.

## 12. Unauthorized Vendor Access
- **Symptoms**: Vendor attempts to view/edit another vendor's menu or orders (`403 Forbidden`), or pending vendor attempts to receive orders.
- **Verification**:
  1. Application middleware checks `user.vendor_link.vendor_id == target_vendor_id` on every menu/order mutation.
  2. Check `audit_logs` and Flask access logs for repeated `403` attempts from suspicious IPs.
  3. Admin can immediately block a compromised vendor via **Admin Console -> Vendors -> Block** (`PUT /api/admin/vendors/:id/block`) and deactivate the user account (`PUT /api/admin/users/:id/status`), which increments `token_version` and invalidates all active JWTs.
