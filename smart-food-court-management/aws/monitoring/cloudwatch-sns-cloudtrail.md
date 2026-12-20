# AWS Monitoring, Alerting & Auditing (`CloudWatch`, `SNS`, `CloudTrail`)

## 1. Amazon SNS Email Alerting Setup
1. Open **AWS Console -> Simple Notification Service (SNS)** in `ap-south-1`.
2. Create Standard Topic: `sfc-ops-alerts`.
3. Create Subscription:
   - Protocol: **Email**
   - Endpoint: `<oncall-engineer@example.com>`
4. Confirm the subscription email sent by AWS SNS.

## 2. CloudWatch Metrics & Alarms

| Resource | Metric | Threshold | Evaluation | Action |
|---|---|---|---|---|
| **EC2 App Tier** | `CPUUtilization` | `>= 75%` for 5 mins (2 datapoints) | 5 min | Publish to `sfc-ops-alerts` (+ ASG Scale-Out) |
| **EC2 App Tier** | `StatusCheckFailed` | `>= 1` for 2 mins | 1 min | Publish to `sfc-ops-alerts` + EC2 Auto-Recovery |
| **RDS MySQL** | `CPUUtilization` | `>= 80%` for 5 mins | 5 min | Publish to `sfc-ops-alerts` |
| **RDS MySQL** | `DatabaseConnections` | `>= 80% of max_connections` | 5 min | Publish to `sfc-ops-alerts` |
| **RDS MySQL** | `FreeStorageSpace` | `< 2 GB` (`2147483648` bytes) | 5 min | Publish to `sfc-ops-alerts` |
| **Application Logs** | Metric Filter on `ERROR` / `500` | `>= 5` occurrences in 5 mins | 5 min | Publish to `sfc-ops-alerts` |

## 3. CloudWatch Agent for Application & Nginx Logs
Install `amazon-cloudwatch-agent` on EC2 to stream:
- `/var/log/smart-food-court/error.log` -> Log Group `/sfc/prod/flask-error`
- `/var/log/smart-food-court/access.log` -> Log Group `/sfc/prod/flask-access`
- `/var/log/nginx/error.log` -> Log Group `/sfc/prod/nginx-error`

Create a **CloudWatch Log Metric Filter** on `/sfc/prod/flask-error` matching pattern `?ERROR ?CRITICAL ?"Unhandled error"` and attach a CloudWatch Alarm notifying `sfc-ops-alerts`.

## 4. AWS CloudTrail Auditing
1. Open **AWS CloudTrail** -> Create Trail: `sfc-management-events-trail`.
2. Enable **Multi-region trail** and **Log file validation**.
3. Store encrypted CloudTrail logs in a dedicated S3 bucket (`sfc-cloudtrail-logs-ap-south-1`) protected by SSE-KMS and lifecycle retention (90 days standard -> Glacier -> 365 days).
4. Monitor critical AWS control-plane events:
   - `AuthorizeSecurityGroupIngress` (detect accidental `0.0.0.0/0` rules on port `3306` or `22`)
   - `ModifyDBInstance` / `DeleteDBInstance`
   - `PutBucketPolicy` / `PutBucketPublicAccessBlock`
   - `AttachRolePolicy` / `CreateAccessKey`
