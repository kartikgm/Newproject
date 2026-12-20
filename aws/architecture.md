# AWS 3-Tier Cloud Architecture (`ap-south-1` Mumbai)

## High-Level Architecture Diagram

```mermaid
flowchart LR
    U["Users (Customer / Vendor / Kitchen / Admin)"] -->|HTTPS| CF["Amazon CloudFront (OAC + Cache Policies)"]
    CF -->|"Default /* (SPA)"| S3Web["Private S3 Bucket (React Build)"]
    CF -->|"/api/* (Caching Disabled)"| ALB["Internet-Facing Application Load Balancer"]

    subgraph VPC["AWS VPC (ap-south-1: 2 Availability Zones)"]
        ALB -->|HTTP 80| ASG["Auto Scaling Group: EC2 Ubuntu (Nginx + Gunicorn + Flask)"]
        ASG -->|"TCP 3306 (SG-Restricted)"| RDS["Amazon RDS MySQL 8 (Private Subnets, KMS Encrypted)"]
        ASG -->|"IAM Role (Presigned / PutObject)"| S3Media["Private S3 Media Bucket (Vendor Food Images)"]
    end

    ASG --> CW["CloudWatch Logs & Alarms"]
    CW --> SNS["Amazon SNS Alerts"]
    VPC --> CT["AWS CloudTrail (Audit)"]
```

## Layer Summary

| Layer | AWS Services | Security Controls |
| :--- | :--- | :--- |
| **Presentation** | Amazon CloudFront + Private Amazon S3 | Block Public Access ON, OAC only, SSE-S3/KMS, SPA 403/404 -> `index.html`, `/api/*` routed to ALB with caching disabled |
| **Application** | ALB + Auto Scaling Group + EC2 (Ubuntu 24.04) | Nginx reverse proxy -> Gunicorn (`127.0.0.1:8000`), systemd, IAM Instance Profile (no static AWS keys) |
| **Database** | Amazon RDS for MySQL 8.0 | Private subnets only, PubliclyAccessible=False, SG allows TCP 3306 from App SG only, KMS encryption at rest |
| **Media Storage** | Private Amazon S3 Bucket | Presigned URLs / IAM `PutObject` & `DeleteObject`, KMS/AES256 encryption, Block Public Access ON |
| **Observability** | CloudWatch + SNS + CloudTrail | CPU/5xx alarms -> SNS email/ops, Gunicorn/Nginx logs, AWS API audit trail |
