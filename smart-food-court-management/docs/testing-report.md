# Testing Report — Smart Food Court Management System

## 1. Test Environment
- **Backend Test Framework**: `pytest 8.3.5` (Python 3.14.2 virtual environment)
- **Test Configuration**: `TestingConfig` (Flask test client + isolated SQLite in-memory database per test)
- **Database Migration Verification**: `Flask-Migrate 4.1.0` (`flask db init`, `flask db migrate`, `flask db upgrade`) + `python seed.py`
- **Frontend Build Verification**: `Vite 6.4.6` (`npm run build`)

## 2. Backend Automated Test Results (`pytest -v`)
Command executed:
```powershell
.\.venv\Scripts\pytest.exe -v
```
Result: **`8 passed, 70 warnings in 7.69s`** (warnings are SQLAlchemy 2.0 `Query.get()` deprecation notices).

| Test Case | Coverage Area | Status |
|---|---|---|
| `test_health_and_database_connection` | `GET /api/health` database connectivity check | PASSED |
| `test_customer_registration_login_and_logout` | Customer registration, duplicate email `409`, admin self-reg blocked `403`, profile fetch, logout `token_version` revocation `401` | PASSED |
| `test_vendor_registration_and_admin_approval` | Vendor registration (`PENDING`), hidden from public list, admin approval (`APPROVED`), visible publicly, audit log entry | PASSED |
| `test_food_creation_image_upload_and_availability` | Image upload `/api/menu/upload-image`, dish creation, availability toggle, unavailable dish rejected from cart `400` | PASSED |
| `test_cart_and_multi_vendor_checkout_with_idempotency_and_immutable_price` | 3-vendor cart (₹150 + ₹100 + ₹50 = ₹300 + ₹15 tax = ₹315), quantity update, atomic 3-suborder checkout, `Idempotency-Key` duplicate prevention, cart cleared, immutable `unit_price_snapshot` after menu price change | PASSED |
| `test_payment_simulation_cash_and_failed` | Simulated `DEMO_ONLINE` failure (`402`), `CASH_ON_PICKUP` (`PENDING` -> `SUCCESS` upon order `COMPLETED`) | PASSED |
| `test_order_status_history_and_kitchen_workflow` | Kitchen staff `claim`, `ACCEPTED -> PREPARING -> READY`, timestamped `order_status_history` | PASSED |
| `test_vendor_isolation_and_unauthorized_access_and_api_errors` | Cross-vendor isolation (`403`), customer order privacy (`403`), unauthenticated (`401`), RBAC enforcement (`403`), validation/missing resource errors (`400`/`404`) | PASSED |

## 3. Database Migration & Seed Verification
- `flask db init` + `flask db migrate -m "Initial 16 table schema"` generated `backend/migrations/versions/56aca1515f4a_initial_16_table_schema.py` covering all 16 tables.
- `flask db upgrade` and `python seed.py` executed with exit code `0`.

## 4. Frontend Build Verification
Command executed:
```powershell
npm run build
```
Result: **Succeeded (`✓ built in 1.73s`, `1619 modules transformed`)**, generating `frontend/dist/index.html`, `frontend/dist/assets/index-1O5dwiuR.css`, and `frontend/dist/assets/index-B2MOvjn3.js`.

## 5. Verification Scope Notes
- Backend pytest runs used SQLAlchemy's in-memory SQLite backend (`TestingConfig`). Live execution against MySQL 8.0 / Amazon RDS MySQL requires supplying `DATABASE_URL` credentials in `.env` and running `database/schema.sql` or `flask db upgrade`.
- No AWS cloud resources were provisioned during testing.
