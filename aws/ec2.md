# EC2 Application Tier Configuration (Ubuntu + Nginx + Gunicorn + systemd)

## 1. systemd Unit (`/etc/systemd/system/smart-food-court.service`)

```ini
[Unit]
Description=Smart Food Court Gunicorn Flask API
After=network.target

[Service]
User=www-data
Group=www-data
WorkingDirectory=/opt/smart-food-court/backend
EnvironmentFile=/etc/smart-food-court/backend.env
ExecStart=/opt/smart-food-court/backend/.venv/bin/gunicorn \
  --workers 3 \
  --threads 2 \
  --bind 127.0.0.1:8000 \
  --timeout 60 \
  --access-logfile /var/log/smart-food-court/access.log \
  --error-logfile /var/log/smart-food-court/error.log \
  run:app
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

## 2. Nginx Reverse Proxy (`/etc/nginx/sites-available/smart-food-court`)

```nginx
server {
    listen 80;
    server_name _;

    client_max_body_size 8M;

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

## 3. Auto Scaling Launch Template User-Data Bootstrap Strategy

```bash
#!/bin/bash
set -euo pipefail

apt-get update -y
apt-get install -y python3 python3-venv python3-pip nginx git awscli

mkdir -p /opt/smart-food-court /etc/smart-food-court /var/log/smart-food-court
chown -R www-data:www-data /var/log/smart-food-court

# Fetch environment file securely from AWS SSM Parameter Store (no hardcoded secrets)
aws ssm get-parameter --region ap-south-1 --name "/sfc/prod/backend-env" --with-decryption \
  --query "Parameter.Value" --output text > /etc/smart-food-court/backend.env
chmod 600 /etc/smart-food-court/backend.env
chown www-data:www-data /etc/smart-food-court/backend.env

# Pull release artifact from private deployment bucket or git deploy tag
aws s3 sync s3://<DEPLOY-ARTIFACTS-BUCKET>/backend/ /opt/smart-food-court/backend/ --region ap-south-1

python3 -m venv /opt/smart-food-court/backend/.venv
/opt/smart-food-court/backend/.venv/bin/pip install --no-cache-dir -r /opt/smart-food-court/backend/requirements.txt

systemctl daemon-reload
systemctl enable smart-food-court
systemctl restart smart-food-court
systemctl enable nginx
systemctl restart nginx
```
