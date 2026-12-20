# AWS VPC Networking Design (`ap-south-1`)

## VPC & Subnet Layout
- **Region**: `ap-south-1` (Mumbai)
- **VPC CIDR**: `10.20.0.0/16`
- **Availability Zones**: `ap-south-1a`, `ap-south-1b`

| Subnet | CIDR | Tier | Route Table |
| :--- | :--- | :--- | :--- |
| `sfc-public-az1` | `10.20.1.0/24` | Public (ALB, NAT GW) | `0.0.0.0/0 -> IGW` |
| `sfc-public-az2` | `10.20.2.0/24` | Public (ALB) | `0.0.0.0/0 -> IGW` |
| `sfc-app-az1` | `10.20.11.0/24` | Private App (EC2 ASG) | `0.0.0.0/0 -> NAT GW` |
| `sfc-app-az2` | `10.20.12.0/24` | Private App (EC2 ASG) | `0.0.0.0/0 -> NAT GW` |
| `sfc-db-az1` | `10.20.21.0/24` | Private DB (RDS Primary) | Local VPC route only |
| `sfc-db-az2` | `10.20.22.0/24` | Private DB (RDS Standby) | Local VPC route only |

## Security Groups (Least Privilege)
1. **`sfc-alb-sg`**:
   - Inbound: `443/tcp` and `80/tcp` from CloudFront managed prefix list (`com.amazonaws.global.cloudfront.origin-facing`) or `0.0.0.0/0` (redirect HTTP -> HTTPS).
   - Outbound: `80/tcp` to `sfc-app-sg`.
2. **`sfc-app-sg`**:
   - Inbound: `80/tcp` from `sfc-alb-sg` ONLY. (No direct public SSH; use AWS SSM Session Manager).
   - Outbound: `3306/tcp` to `sfc-db-sg`, `443/tcp` to S3/CloudWatch/SSM endpoints or NAT.
3. **`sfc-db-sg`**:
   - Inbound: `3306/tcp` from `sfc-app-sg` ONLY.
   - Outbound: None required.
