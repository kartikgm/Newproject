# AWS Three-Tier Architecture — Smart Food Court Management System

Region: **AWS Asia Pacific (Mumbai) — `ap-south-1`**

## Architecture Overview

```
Users (Customers, Vendors, Kitchen Staff, Admins)
   │
   ├── HTTPS (Static React SPA) ──▶ [Amazon CloudFront] ──(OAC)──▶ [Private S3 Bucket: frontend-build]
   │
   └── HTTPS (/api/*) ────────────▶ [Application Load Balancer (Public Subnets)]
                                         │
                                         ▼ (HTTP :80 / :5000)
                                    [EC2 / Auto Scaling Group (App Tier)]
                                     ├── Nginx Reverse Proxy (:80)
                                     ├── Gunicorn WSGI Workers (:5000)
                                     ├── Python Flask REST API
                                     └── Media Uploads ──▶ [Private S3 Bucket: media-assets]
                                         │
                                         ▼ (TCP :3306, App SG only)
                                    [Amazon RDS MySQL 8.0 (Private Subnets)]
                                     ├── Multi-AZ (ap-south-1a / ap-south-1b)
                                     └── KMS Encryption at Rest + Automated Backups
```

## Tier Breakdown

### Tier 1: Presentation Layer (Serverless Static Hosting + Global CDN)
- **Amazon S3 (`sfc-prod-frontend-ap-south-1`)**: Stores the Vite production build (`frontend/dist/`). **Block All Public Access** is enabled.
- **Amazon CloudFront**: Serves React assets over HTTPS using **Origin Access Control (OAC)** so only CloudFront can read from S3. SPA routing rewrites `403/404` responses to `/index.html` with `200`.

### Tier 2: Application Layer (EC2 + Nginx + Gunicorn + ALB + ASG)
- **Amazon EC2 (Amazon Linux 2023 / Ubuntu 24.04 LTS)**: Hosts Python 3.x virtual environment, Gunicorn application server, and Nginx reverse proxy.
- **Application Load Balancer (ALB)**: Placed in Public Subnets (`10.0.1.0/24`, `10.0.2.0/24`), terminates TLS 1.2/1.3 using AWS ACM certificates, and forwards `/api/*` traffic to the EC2 target group on port 80 with health checks on `/api/health`.
- **Auto Scaling Group (ASG)**: Launches EC2 instances from a hardened Launch Template across two Availability Zones, scaling on CPU utilization (> 70% scale out, < 30% scale in).

### Tier 3: Database Layer (Private Amazon RDS MySQL)
- **Amazon RDS for MySQL 8.0**: Deployed inside Private Subnets (`10.0.11.0/24`, `10.0.12.0/24`) with a DB Subnet Group spanning `ap-south-1a` and `ap-south-1b`.
- **Zero Public Exposure**: `PubliclyAccessible = No`. Only the Application Tier Security Group is allowed on TCP `3306`.
- **Encryption & Durability**: Encrypted at rest with **AWS KMS**, automated daily backups (7-day retention), and Multi-AZ failover option for production HA.
