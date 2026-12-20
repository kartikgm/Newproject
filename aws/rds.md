# Amazon RDS MySQL 8 Configuration (`ap-south-1`)

## Instance & Security Settings
- **Engine**: MySQL 8.0.x
- **DB Name**: `smart_food_court_db`
- **Subnet Group**: `sfc-db-az1`, `sfc-db-az2` (Private Subnets)
- **Publicly Accessible**: `No`
- **Security Group**: `sfc-db-sg` (Inbound TCP `3306` from `sfc-app-sg` only)
- **Encryption**: Enabled using dedicated AWS KMS Customer Managed Key (`alias/sfc-rds-kms`)
- **Automated Backups**: 7-day retention window, Multi-AZ recommended for production failover

## Least-Privilege Database Users

Create a dedicated application user rather than using the RDS master `admin` user in `DATABASE_URL`:

```sql
CREATE DATABASE IF NOT EXISTS smart_food_court_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'sfc_app_user'@'10.20.%' IDENTIFIED BY '<STRONG_PASSWORD_FROM_SSM>';
GRANT SELECT, INSERT, UPDATE, DELETE ON smart_food_court_db.* TO 'sfc_app_user'@'10.20.%';
FLUSH PRIVILEGES;
```

Run schema migrations (`flask db upgrade`) using a separate migration role with `CREATE, ALTER, INDEX, REFERENCES` privileges during CI/CD or controlled maintenance windows.
