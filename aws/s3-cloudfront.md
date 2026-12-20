# Amazon S3 & CloudFront Configuration (`ap-south-1`)

## 1. Frontend Hosting Bucket (`sfc-frontend-prod-<account-id>`)
- **Block Public Access**: All 4 settings enabled (`BlockPublicAcls`, `IgnorePublicAcls`, `BlockPublicPolicy`, `RestrictPublicBuckets`).
- **Versioning**: Enabled.
- **Encryption**: SSE-S3 (`AES256`) or SSE-KMS.
- **Bucket Policy**: Allow `s3:GetObject` ONLY from CloudFront distribution ARN via Origin Access Control (`AWS:SourceArn`).

## 2. Vendor Media Storage Bucket (`sfc-media-prod-<account-id>`)
- **Block Public Access**: All 4 settings enabled (NEVER public).
- **Versioning**: Enabled.
- **Encryption**: SSE-KMS (`alias/sfc-media-kms`) or SSE-S3.
- **Access Pattern**: Backend uploads via IAM Role (`PutObject`, `DeleteObject`) and issues time-limited Presigned GET URLs (`GetObject`) or proxies securely.

## 3. CloudFront Distribution
- **Origin 1 (Default)**: Private S3 Frontend Bucket via Origin Access Control (OAC).
  - Default Root Object: `index.html`
  - Custom Error Responses for SPA routing:
    - HTTP `403` -> `/index.html` (Response `200`)
    - HTTP `404` -> `/index.html` (Response `200`)
  - Cache Policy: `CachingOptimized` for static hashed assets (`/assets/*`).
- **Origin 2 (API)**: Internet-Facing ALB DNS name (HTTPS / HTTP).
  - Behavior Path Pattern: `/api/*`
  - Allowed Methods: `GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE`
  - Cache Policy: `CachingDisabled`
  - Origin Request Policy: `AllViewerExceptHostHeader` (forwards `Authorization`, `Idempotency-Key`, `Content-Type`, query strings).
