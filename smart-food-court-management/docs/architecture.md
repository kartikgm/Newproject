# System Architecture — Smart Food Court Management System

## 1. Three-Tier Cloud Architecture

```
+-----------------------------------------------------------------------+
| TIER 1: PRESENTATION LAYER                                            |
|  React 18 + Vite Production Build -> Private Amazon S3                |
|  Distributed globally via Amazon CloudFront (Origin Access Control)   |
+-----------------------------------+-----------------------------------+
                                    | HTTPS (/api/*)
                                    v
+-----------------------------------------------------------------------+
| TIER 2: APPLICATION LAYER (Public/App Subnets - ap-south-1)           |
|  Application Load Balancer (TLS Termination, /api/health checks)      |
|    -> Auto Scaling Group (Amazon EC2)                                 |
|       -> Nginx Reverse Proxy (:80)                                    |
|       -> Gunicorn WSGI (:5000) -> Python Flask REST API               |
+-----------------------------------+-----------------------------------+
                                    | TCP :3306 (App SG -> RDS SG only)
                                    v
+-----------------------------------------------------------------------+
| TIER 3: DATABASE LAYER (Private Subnets - 10.0.11.0/24, 10.0.12.0/24) |
|  Amazon RDS for MySQL 8.0 (smart_food_court_db)                       |
|  Publicly Accessible: NO | KMS Encryption at Rest | Multi-AZ Ready    |
+-----------------------------------------------------------------------+
```

## 2. Backend Module Structure
- `backend/app/models/`: 16 normalized SQLAlchemy ORM models.
- `backend/app/middleware/auth.py`: HS256 JWT generation/verification, `token_version` logout revocation, `@login_required`, `@require_roles`.
- `backend/app/services/order_service.py`: Atomic multi-vendor checkout, idempotency guard, immutable price snapshots, role-enforced state machine.
- `backend/app/services/report_service.py`: Daily, monthly, and vendor-wise SQL aggregations.
- `backend/app/services/audit_service.py`: Audit log writer & notification publisher.
- `backend/app/routes/`: REST blueprints cleanly separated by domain.

## 3. Frontend Module Structure
- `frontend/src/context/`: `AuthContext` (JWT + profile) and `CartContext` (live multi-vendor cart sync).
- `frontend/src/services/api.js`: Centralized fetch wrapper attaching Bearer tokens and parsing unified JSON envelopes.
- `frontend/src/layouts/`: Top-bar `CustomerLayout` and persistent-sidebar `SidebarLayout` for Vendor, Kitchen Staff, and Admin portals.
- `frontend/src/pages/`: Dedicated views for every role without single-page mockups.
