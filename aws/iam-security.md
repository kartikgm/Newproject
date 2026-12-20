# IAM, KMS & Cloud Security Practices (`ap-south-1`)

## EC2 Instance Profile (`sfc-ec2-app-role`)
Zero static AWS access keys are stored on EC2 instances. Permissions follow strict least privilege:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "MediaBucketScopedAccess",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::sfc-media-prod-<account-id>/vendors/*"
    },
    {
      "Sid": "SSMBackendConfigRead",
      "Effect": "Allow",
      "Action": ["ssm:GetParameter"],
      "Resource": "arn:aws:ssm:ap-south-1:<account-id>:parameter/sfc/prod/*"
    },
    {
      "Sid": "KMSDecryptForSSMAndMedia",
      "Effect": "Allow",
      "Action": ["kms:Decrypt", "kms:GenerateDataKey"],
      "Resource": "arn:aws:kms:ap-south-1:<account-id>:key/<kms-key-id>"
    },
    {
      "Sid": "CloudWatchLogsWrite",
      "Effect": "Allow",
      "Action": ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"],
      "Resource": "arn:aws:logs:ap-south-1:<account-id>:log-group:/sfc/prod/*:*"
    }
  ]
}
```

## KMS Keys
- `alias/sfc-rds-kms`: Encrypts RDS storage, snapshots, and automated backups.
- `alias/sfc-media-kms`: Encrypts S3 media objects and SSM SecureString parameters.
