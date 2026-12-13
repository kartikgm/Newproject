# AWS & Application Security Architecture

## 1. Identity & Access Management (IAM)
- **EC2 Instance Profile (`sfc-ec2-app-role`)**: Uses the least-privilege policy in `iam-least-privilege.json`. No IAM Access Keys (`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`) are ever stored on EC2 or in `.env`.
- **Admin Users**: Separate IAM users/SSO roles with MFA enforced; root account locked with hardware/virtual MFA and unused.

## 2. Encryption in Transit & at Rest (AWS KMS)
- **In Transit**:
  - CloudFront enforces `Redirect HTTP to HTTPS` with TLS 1.2+ (`TLSv1.2_2021`).
  - ALB terminates HTTPS with an ACM certificate and forwards internally within the VPC.
  - RDS MySQL enforces TLS connections (`require_secure_transport = ON`).
- **At Rest (AWS KMS)**:
  - Customer-Managed KMS Key (`alias/sfc-prod-kms`) encrypts RDS MySQL storage & automated snapshots, EC2 EBS root volumes, S3 buckets (SSE-KMS), and SSM Parameter Store SecureStrings.

## 3. S3 Security & Origin Access Control (OAC)
- **Block Public Access**: All 4 S3 Block Public Access settings enabled on both frontend and media buckets.
- **Bucket Policy (Frontend Bucket)**: Grants `s3:GetObject` ONLY to `cloudfront.amazonaws.com` conditioned on `AWS:SourceArn` matching the CloudFront distribution ARN.

## 4. Application-Level Security Controls
- **Password Hashing**: `werkzeug.security.generate_password_hash` (`scrypt`) — zero plain-text passwords.
- **JWT Authentication & Logout Revocation**: Signed HS256 JWTs carry `token_version` (`tv`), incremented on logout or user deactivation so revoked tokens fail immediately.
- **Role-Based Access Control (RBAC)**: Every protected endpoint enforces `@require_roles(...)` plus resource ownership checks (`vendor_id`, `customer_id`).
- **SQL Injection Protection**: SQLAlchemy ORM parameterized queries everywhere.
- **CORS Restriction**: Restricted to `CORS_ORIGINS` (e.g., `https://d1234abcd.cloudfront.net`) in production.
- **Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`.
- **Audit Logging**: `audit_logs` captures user registrations, vendor approvals/blocks, category changes, user deactivations, and admin order overrides with actor IP and JSON details.
