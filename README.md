# Smart Food Court Management System

A production-oriented, multi-vendor **Smart Food Court Management System** built with **React + Vite + Bootstrap 5**, **Python + Flask + SQLAlchemy + PyJWT**, **MySQL 8**, and an **AWS 3-tier Cloud Architecture (`ap-south-1`)**.

## Active User Roles (3-Role Architecture)
- **Customer** (`/customer/login`, `/customer/register`, `/customer/dashboard`): Browse approved stalls, filter menus, manage a unified multi-vendor cart, place orders, track live 5-step order progress, cancel pending orders, confirm pickup, and sign in with **Email OTP** or **Password**.
- **Vendor** (`/vendor/login`, `/vendor/apply`, `/vendor/dashboard`): Independently owns the complete order lifecycle (`PENDING → ACCEPTED → PREPARING → READY → COMPLETED` and `PENDING → REJECTED`), manages stall menu/images/availability, collects cash on single-vendor pickup orders, views vendor-scoped sales reports, and signs in with **Password** or **Email OTP**.
- **Admin** (`/admin/login`, `/admin/dashboard`, `/admin/profile`): Manages customers, vendors (approve/reject/suspend), orders & full status history timelines, categories, menus, payments, reports & analytics, audit logs, platform settings, **Admin Profile Settings** (update name/phone, OTP-verified email change, password change), and signs in with **Password** or **Email OTP**.

> **Note:** The legacy Kitchen module has been completely removed from active application routes, authentication, permissions, and UI. Vendors now own order preparation and completion directly. Historical database tables are retained without destructive migrations to preserve past records.

## Architecture Diagram

```mermaid
flowchart LR
    Client["React SPA (3 Isolated Portals)"] -->|HTTPS| CF["Amazon CloudFront (OAC)"]
    CF -->|"/*"| S3["Private S3 Frontend Bucket"]
    CF -->|"/api/*"| ALB["Application Load Balancer"]
    ALB --> EC2["EC2 ASG (Nginx + Gunicorn + Flask)"]
    EC2 -->|"TCP 3306"| RDS["Private RDS MySQL 8 (smart_food_court_db)"]
    EC2 -->|"IAM Role"| Media["Private S3 Media Bucket"]
```

## Complete Order & Simulated Demo Payment Lifecycle
> **IMPORTANT:** All payments in this project are **simulated DEMO payments** for college project demonstration. **No real money is deducted**, no real card/CVV/UPI PIN is collected, and no external payment gateway is connected.

```text
1. CUSTOMER places order (status=PENDING, payment_status=NOT_PAID — no payment yet)
   ↓
2. VENDOR receives only its own sub-order (PENDING)
   ↓
3. VENDOR accepts (ACCEPTED) or rejects with reason (REJECTED — no payment requested)
   ↓
4. CUSTOMER clicks "Pay Now" in My Orders → opens Demo Payment page (/customer/orders/:id/pay/:voId)
   ↓
5. CUSTOMER selects UPI Demo / Debit Card Demo / Credit Card Demo / Cash on Pickup (Demo)
   ↓
6. Backend generates unique DEMO-* transaction ID & marks payment_status=SUCCESS (or FAILED if simulated)
   ↓
7. VENDOR starts preparation (PREPARING — blocked with 402 if unpaid) → READY → COMPLETED
   ↓
8. CUSTOMER tracks live 5-step progress & ADMIN monitors orders + DEMO DATA payment analytics
```
Multi-vendor orders never mix items across vendors or request payment for rejected/cancelled sub-orders. All three dashboards auto-sync every **10 seconds** and include manual `Refresh` buttons. Set `REQUIRE_PAYMENT_BEFORE_PREP=true` (default) in `backend/.env`.

## Local Setup & Database Configuration

### 1. Backend Setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

### 2. Configure Database & Run Migrations
Set `DATABASE_URL` in `backend/.env`:
- **AWS RDS MySQL 8 / Local MySQL 8:**
  `mysql+pymysql://<user>:<password>@<host>:3306/smart_food_court_db?charset=utf8mb4`
- **Local SQLite (quick local dev):**
  `sqlite:///local_dev.db`

```powershell
cd backend
flask db upgrade
```

### 3. Securely Seed Initial Admin & Vendor Accounts (Idempotent)
No passwords are hardcoded or committed to GitHub. Pass credentials via environment variables (or temporarily in git-ignored `backend/.env`). Re-running skips existing accounts without duplicating rows or modifying existing customer records.

| Role | Default Email | Login URL | Password Env Var |
| --- | --- | --- | --- |
| Admin (`ADMIN`) | `admin@smartfoodcourt.com` | `/admin/login` | `ADMIN_PASSWORD` |
| Vendor (`VENDOR`) | `vendor@smartfoodcourt.com` | `/vendor/login` | `VENDOR_PASSWORD` |
| Customer (`CUSTOMER`) | Public signup at `/customer/register` | `/customer/login` | User-chosen |

```powershell
cd backend
$env:DATABASE_URL="mysql+pymysql://<user>:<password>@<rds-host>:3306/smart_food_court_db?charset=utf8mb4"
$env:ADMIN_EMAIL="admin@smartfoodcourt.com"
$env:ADMIN_PASSWORD="<strong-admin-password>"
$env:VENDOR_EMAIL="vendor@smartfoodcourt.com"
$env:VENDOR_PASSWORD="<strong-vendor-password>"
.\.venv\Scripts\python.exe scripts\seed_initial_accounts.py
```

### 4. Start Backend & Frontend
```powershell
# Terminal 1 — Backend
cd backend
.\.venv\Scripts\python.exe run.py
# (If port 5000 is occupied: $env:PORT="5050" before running)

# Terminal 2 — Frontend
cd frontend
copy .env.example .env
npm install
npm run dev
# (If backend runs on 5050: $env:VITE_PROXY_TARGET="http://127.0.0.1:5050" before running)
```

## SMTP Email OTP Configuration (All 3 Roles + Admin Email Change)
Customer, Vendor, and Admin login pages support **Password Login** and **Email OTP Login** (`secrets`-generated 6-digit OTP, hashed in DB, 5-minute expiry, 60-second resend cooldown, max 5 attempts, single-use invalidation, rate limiting by IP and email, generic non-enumerating responses).

Add these variables to your git-ignored `backend/.env` (never commit real secrets):
```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_EMAIL=your-sender-email@example.com
SMTP_PASSWORD=your-app-password
SMTP_USE_TLS=true
SMTP_FROM_NAME=Smart Food Court
OTP_EXPIRY_MINUTES=5
OTP_RESEND_COOLDOWN_SECONDS=60
OTP_MAX_VERIFY_ATTEMPTS=5
```
If any SMTP variable is missing, OTP endpoints return HTTP `503` listing the exact missing variable names.

## Security Controls
- `bcrypt` password hashing (never plaintext)
- JWT access & refresh token rotation with server-side `token_blocklist` revocation on logout
- Strict 3-role isolation on both backend APIs (`401`/`403`) and frontend protected routes (`PortalProtectedRoute`)
- Scoped queries (Customer sees only own orders; Vendor sees only own stall orders)
- Public registration restricted to `CUSTOMER` role (role escalation blocked with `403`)
- Rate limiting on auth endpoints, input validation, and audit logging

## Testing & Production Build
```powershell
# Frontend unit tests & build
cd frontend
npm test
npm run build
```

## GitHub Upload Instructions
`.env`, `*.db`, `instance/`, `backend/uploads/`, `node_modules/`, `.venv/`, and logs are excluded in `.gitignore`.
```bash
git init
git status   # Confirm no .env, *.db, *.pem, or credentials are listed
git add .
git commit -m "Professional UI redesign and 3-role Vendor-owned architecture"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

## Documentation Index
- [Schema Documentation](database/schema_documentation.md)
- [API Documentation](docs/api-documentation.md)
- [Security Architecture](docs/security.md)
- [Deployment Guide](docs/deployment-guide.md)
- [AWS Architecture](aws/architecture.md)
