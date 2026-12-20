# Application Load Balancer & Auto Scaling Group (`ap-south-1`)

## Application Load Balancer (ALB)
- **Scheme**: Internet-facing, deployed in `sfc-public-az1` and `sfc-public-az2`.
- **Listeners**:
  - HTTPS `:443` with ACM TLS certificate (TLS 1.3 / `ELBSecurityPolicy-TLS13-1-2-2021-06`).
  - HTTP `:80` redirecting permanently to HTTPS `:443`.
- **Target Group (`sfc-api-tg`)**:
  - Protocol/Port: `HTTP:80`
  - Health Check Path: `/api/health`
  - Matcher: `200`
  - Interval: `30s`, Timeout: `5s`, Healthy Threshold: `2`, Unhealthy Threshold: `3`

## Auto Scaling Group (ASG)
- **Launch Template**: `sfc-backend-lt` (Ubuntu 24.04 LTS AMI, IAM Instance Profile `sfc-ec2-app-role`, Security Group `sfc-app-sg`, User-Data bootstrap script from `aws/ec2.md`).
- **Availability Zones**: `ap-south-1a`, `ap-south-1b` (`sfc-app-az1`, `sfc-app-az2`).
- **Capacity**: Min `2`, Desired `2`, Max `6`.
- **Health Check Type**: `ELB` (grace period `180s` so bootstrap completes before health verification).
- **Scaling Policy**: Target Tracking at `60%` Average CPU Utilization.
