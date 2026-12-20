# AWS VPC & Networking Design (`ap-south-1` Mumbai)

## 1. VPC & Subnet Allocation

- **VPC Name**: `sfc-prod-vpc`
- **VPC CIDR**: `10.0.0.0/16` (65,536 IPv4 addresses)
- **Region**: `ap-south-1` (Mumbai)

| Subnet Name | CIDR Block | Availability Zone | Tier | Route Table |
|---|---|---|---|---|
| `sfc-public-subnet-a` | `10.0.1.0/24` | `ap-south-1a` | Presentation / ALB / Bastion | `sfc-public-rt` -> `sfc-igw` |
| `sfc-public-subnet-b` | `10.0.2.0/24` | `ap-south-1b` | Presentation / ALB | `sfc-public-rt` -> `sfc-igw` |
| `sfc-private-subnet-a` | `10.0.11.0/24` | `ap-south-1a` | App (ASG) / RDS Primary | `sfc-private-rt` -> Local (+ optional NAT GW) |
| `sfc-private-subnet-b` | `10.0.12.0/24` | `ap-south-1b` | App (ASG) / RDS Standby | `sfc-private-rt` -> Local (+ optional NAT GW) |

## 2. Gateways & Route Tables

- **Internet Gateway (`sfc-igw`)**: Attached to `sfc-prod-vpc`.
- **`sfc-public-rt`** (associated with `10.0.1.0/24`, `10.0.2.0/24`):
  - `10.0.0.0/16` -> `local`
  - `0.0.0.0/0` -> `sfc-igw`
- **`sfc-private-rt`** (associated with `10.0.11.0/24`, `10.0.12.0/24`):
  - `10.0.0.0/16` -> `local`
  - Optional: `0.0.0.0/0` -> NAT Gateway (in `sfc-public-subnet-a`) if private EC2 instances need outbound OS updates; RDS itself never requires `0.0.0.0/0`.
  - **S3 Gateway VPC Endpoint**: Route S3 traffic directly over the AWS backbone without traversing the public internet.

## 3. Security Groups (Stateful Firewalls)

### `sfc-alb-sg` (Application Load Balancer)
- **Inbound**:
  - TCP `443` (HTTPS) from `0.0.0.0/0`
  - TCP `80` (HTTP redirect to HTTPS) from `0.0.0.0/0`
- **Outbound**:
  - TCP `80` to `sfc-app-sg`

### `sfc-app-sg` (EC2 Flask / Nginx Instances)
- **Inbound**:
  - TCP `80` (HTTP from ALB) from `sfc-alb-sg`
  - TCP `22` (SSH, bastion/admin IP only — never `0.0.0.0/0`; prefer AWS SSM Session Manager)
- **Outbound**:
  - TCP `3306` to `sfc-rds-sg`
  - TCP `443` to `0.0.0.0/0` (AWS SDK / S3 / OS security patches)

### `sfc-rds-sg` (Amazon RDS MySQL)
- **Inbound**:
  - TCP `3306` (MySQL) ONLY from `sfc-app-sg`
- **Outbound**:
  - None required (or restricted to VPC CIDR `10.0.0.0/16`)

## 4. Network ACLs (Stateless Subnet-Level Defense)

- **Public NACL** (`10.0.1.0/24`, `10.0.2.0/24`):
  - Inbound: Allow `80`, `443`, Ephemeral (`1024-65535`) for return traffic.
  - Outbound: Allow `80`, `443`, Ephemeral (`1024-65535`).
- **Private DB NACL** (`10.0.11.0/24`, `10.0.12.0/24`):
  - Inbound: Allow TCP `3306` from `10.0.0.0/16` (VPC internal only); Deny all other inbound.
  - Outbound: Allow Ephemeral (`1024-65535`) to `10.0.0.0/16`; Deny external internet egress.
