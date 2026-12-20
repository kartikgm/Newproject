# Smart Food Court Management System

A full-stack, multi-vendor digital food court platform built with **React + Vite**, **Python Flask REST API**, and **MySQL (Amazon RDS ready)**, architected for **AWS Three-Tier Infrastructure** in `ap-south-1` (Mumbai).

---

## Real-World Business Scenario
Modern mall and corporate food courts operate dozens of independent stalls (Pizza, Burgers, Juices, Biryani) sharing a single dining area and customer base. Customers want one unified digital menu and a single checkout, while each stall needs isolated order queues, kitchen preparation screens, and independent sales analytics—and food court management needs centralized governance, vendor onboarding approvals, payment monitoring, and audit logs.

---

## Key Features

### 1. Customer Portal
- Registration, secure login/logout (JWT with server-side session revocation), and profile management.
- Browse approved stalls, search dishes/vendors, filter by food category and Veg-only toggle, and inspect dish details.
- Persistent **multi-vendor cart** grouped by stall with quantity controls.
- **Unified Multi-Vendor Checkout**: splits 1 parent order into separate vendor sub-orders atomically inside a database transaction, calculates vendor subtotals + GST, stores immutable item price snapshots, and enforces `Idempotency-Key` duplicate protection.
- Simulated payments (**Demo Online Payment** & **Cash on Pickup** — zero card/CVV storage).
- Live order tracking with timestamped status history, eligible order cancellation, and printable **Tax Invoices**.

### 2. Vendor Portal (Sidebar Dashboard)
- Self-registration (starts `PENDING` until admin approval) and stall open/close toggle.
- Menu management: create, edit, delete dishes, manage pricing, toggle availability, and upload food images.
- Incoming & completed order queues: Accept, Reject, Preparing, Ready, and Completed transitions.
- Strict vendor data isolation + Daily & Monthly sales reports and top-selling items.

### 3. Kitchen Staff Portal (KDS)
- Live active preparation ticket queue and completed orders history.
- Claim/accept preparation tasks and advance order statuses (`CONFIRMED/ACCEPTED` -> `PREPARING` -> `READY` -> `COMPLETED`).

### 4. Admin Control Center (Sidebar Dashboard)
- Executive KPIs, daily/monthly revenue charts, and vendor sales leaderboards.
- Vendor governance: Approve, Reject, or Block/Unblock stalls.
- Customer/user account activation/deactivation, Kitchen Staff provisioning & stall assignment, and Food Category management.
- Order monitoring, payment simulation ledger, and immutable **Audit Logs**.

---

## Technology Stack
- **Frontend**: React 18, Vite, React Router, Lucide Icons, Custom Responsive CSS (Midnight Navy / White / Orange theme).
- **Backend**: Python Flask, Flask-REST API, SQLAlchemy ORM, PyMySQL, Flask-Migrate (Alembic), Flask-CORS, PyJWT, Werkzeug Security, Gunicorn.
- **Database**: MySQL 8.0 / Amazon RDS MySQL (`smart_food_court_db`, 16 normalized tables).
- **AWS Cloud Architecture (`ap-south-1`)**: VPC (`10.0.0.0/16`), Public & Private Subnets across 2 AZs, S3 + CloudFront (OAC), Application Load Balancer, EC2 + Nginx + Gunicorn, Auto Scaling Group, RDS MySQL, IAM, AWS KMS, CloudWatch, SNS, CloudTrail.

---

## Three-Tier AWS Architecture

```
Users ──HTTPS──▶ CloudFront (OAC) ──▶ Private S3 (React Vite Build)
  │
  └──HTTPS (/api/*)──▶ ALB (Public Subnets 10.0.1.0/24, 10.0.2.0/24)
                         │
                         ▼
                  EC2 / ASG (Nginx :80 -> Gunicorn :5000 -> Flask)
                         │
                         ▼ (TCP :3306, App SG -> RDS SG only)
                  Amazon RDS MySQL (Private Subnets 10.0.11.0/24, 10.0.12.0/24)
```

Detailed AWS specifications:
- [Three-Tier Architecture](aws/architecture/three-tier-architecture.md)
- [VPC, Subnets, Security Groups & NACLs](aws/networking/vpc-and-subnets.md)
- [IAM Least-Privilege Policy](aws/security/iam-least-privilege.json) & [Security Controls](aws/security/security-controls.md)
- [AWS Deployment Guide](aws/deployment/aws-deployment-guide.md), [Nginx Config](aws/deployment/nginx.conf), [Gunicorn Service](aws/deployment/gunicorn.service)
- [CloudWatch, SNS & CloudTrail Monitoring](aws/monitoring/cloudwatch-sns-cloudtrail.md)

---

## Database ER Diagram (`smart_food_court_db`)

```mermaid
erDiagram
    users ||--o| customer_profiles : has
    users ||--o| vendor_users : links
    users ||--o| kitchen_staff : links
    users ||--o| carts : owns
    users ||--o{ orders : places
    vendors ||--o{ menu_items : serves
    vendors ||--o{ vendor_orders : receives
    categories ||--o{ menu_items : groups
    orders ||--o{ vendor_orders : splits
    orders ||--o{ payments : records
    vendor_orders ||--o{ order_items : contains
    vendor_orders ||--o{ order_status_history : tracks
```

Full 16-table reference: [Database Design](docs/database-design.md) | DDL: [schema.sql](database/schema.sql) | Seed: [seed.sql](database/seed.sql)

---

## API Documentation
See complete endpoint contracts in [docs/api-documentation.md](docs/api-documentation.md).

---

## Local Installation & Setup

### 1. Clone & Environment
```bash
git clone <your-repo-url>
cd smart-food-court-management
cp .env.example .env
```
Edit `.env` with your local MySQL credentials (or leave `DATABASE_URL` unset to use SQLite for quick evaluation):
```env
DATABASE_URL=mysql+pymysql://sfc_app:<password>@localhost:3306/smart_food_court_db?charset=utf8mb4
```

### 2. MySQL Setup (Optional for Local MySQL 8.0)
```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
```

### 3. Backend Setup (Flask API)
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
export FLASK_APP=run.py   # PowerShell: $env:FLASK_APP="run.py"
flask db upgrade
python seed.py
python run.py
```
Backend runs at `http://localhost:5000` (health check: `GET /api/health`).

### 4. Frontend Setup (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Frontend runs at `http://localhost:5173`.

### Demo Credentials (Seeded Data)
| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@smartfoodcourt.in` | `Admin@123` |
| **Customer** | `customer@smartfoodcourt.in` | `Customer@123` |
| **Vendor (Pizza Corner)** | `pizza@smartfoodcourt.in` | `Vendor@123` |
| **Vendor (Burger House)** | `burger@smartfoodcourt.in` | `Vendor@123` |
| **Kitchen Staff** | `kitchen@smartfoodcourt.in` | `Kitchen@123` |

---

## Testing & Verification
Run backend tests:
```bash
cd backend
pytest -v
```
Build frontend production bundle:
```bash
cd frontend
npm run build
```
Latest verified results are documented in [docs/testing-report.md](docs/testing-report.md):
- **Backend (`pytest -v`)**: 8/8 integration & unit tests passing in `TestingConfig` (in-memory SQLite).
- **Frontend (`npm run build`)**: Vite production build succeeded (`1619 modules transformed`).

---

## Security & Troubleshooting
- Security implementation details: [aws/security/security-controls.md](aws/security/security-controls.md)
- Operational troubleshooting runbook (12 scenarios): [docs/troubleshooting.md](docs/troubleshooting.md)

---

## Screenshots
*(Add screenshots after starting local dev servers: Customer Home, Multi-Vendor Cart & Checkout, Order Tracking & Invoice, Vendor Sidebar Dashboard, Kitchen KDS, Admin Control Center.)*

## Future Enhancements
- Real-time WebSocket push notifications (Flask-SocketIO / AWS API Gateway WebSockets).
- Live payment gateway integration (Razorpay / Stripe) with webhook signature verification.
- Direct pre-signed S3 URL uploads for vendor menu images.
- Multi-branch food court tenant support and QR table ordering.
