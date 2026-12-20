# Monitoring, Logging & Auditing (`ap-south-1`)

## Amazon CloudWatch
- **Log Groups**:
  - `/sfc/prod/gunicorn-access`
  - `/sfc/prod/gunicorn-error`
  - `/sfc/prod/nginx-error`
- **Alarms**:
  1. `SFC-EC2-HighCPU`: `CPUUtilization > 75%` for 2 consecutive 5-minute periods -> SNS Alert.
  2. `SFC-ALB-5XX-Errors`: `HTTPCode_Target_5XX_Count > 5` in 5 minutes -> SNS Alert.
  3. `SFC-ALB-UnHealthyHosts`: `UnHealthyHostCount >= 1` for 2 minutes -> SNS Alert.
  4. `SFC-RDS-FreeStorageLow`: `FreeStorageSpace < 5GB` -> SNS Alert.

## Amazon SNS
- Topic: `arn:aws:sns:ap-south-1:<account-id>:sfc-ops-alerts` subscribed to operations email / incident webhook.

## AWS CloudTrail
- Multi-region or `ap-south-1` trail logging management events (`CreateUser`, `ModifyDBInstance`, `PutBucketPolicy`, `AuthorizeSecurityGroupIngress`) to an encrypted, versioned audit log bucket.
