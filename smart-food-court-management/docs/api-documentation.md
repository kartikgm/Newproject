# REST API Documentation

Base URL (Local): `http://localhost:5000/api`  
Response Envelope:
```json
{
  "success": true,
  "message": "Human readable message",
  "data": {}
}
```
Auth Header: `Authorization: Bearer <access_token>`

---

## 1. Health & Authentication
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Verifies API and database connectivity (`SELECT 1`). |
| `POST` | `/api/auth/register` | Public | Registers `CUSTOMER` or `VENDOR` (`vendor_name`, `stall_number` required for vendor). |
| `POST` | `/api/auth/login` | Public | Authenticates user and returns JWT + profile. |
| `POST` | `/api/auth/logout` | Any Authenticated | Increments `token_version` to revoke active JWT. |
| `GET` | `/api/auth/profile` | Any Authenticated | Fetches current user & role profile. |
| `PUT` | `/api/auth/profile` | Any Authenticated | Updates name, phone, pickup preferences. |

## 2. Vendors & Menu
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/vendors` | Public (Admin `?include_all=true`) | Lists approved vendors; supports `search`, `cuisine`. |
| `POST` | `/api/vendors` | `ADMIN` | Creates a vendor directly. |
| `GET` | `/api/vendors/:id` | Public | Returns vendor details + available menu items. |
| `PUT` | `/api/vendors/:id` | `VENDOR` (own) / `ADMIN` | Updates vendor details, prep time, or `is_open` status. |
| `GET` | `/api/categories` | Public | Lists active food categories. |
| `POST/PUT/DELETE` | `/api/categories` / `/:id` | `ADMIN` | Manages food categories. |
| `GET` | `/api/menu` | Public | Filters menu by `vendor_id`, `category_id`, `search`, `is_veg`. |
| `GET` | `/api/menu/:id` | Public | Gets single menu item details. |
| `POST` | `/api/menu` | `VENDOR` / `ADMIN` | Creates a food item. |
| `PUT` | `/api/menu/:id` | `VENDOR` (own) / `ADMIN` | Updates price, availability, category, image, or name. |
| `DELETE` | `/api/menu/:id` | `VENDOR` (own) / `ADMIN` | Deletes a food item. |
| `POST` | `/api/menu/upload-image` | `VENDOR` / `ADMIN` | Multipart upload (`image`) returning `/api/uploads/menu/<file>`. |

## 3. Cart & Multi-Vendor Orders
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/cart` | `CUSTOMER` | Returns cart items grouped by vendor + tax & grand total. |
| `POST` | `/api/cart` | `CUSTOMER` | Adds item (`menu_item_id`, `quantity`, `notes`). |
| `PUT` | `/api/cart/:item_id` | `CUSTOMER` | Updates quantity (0 removes item). |
| `DELETE` | `/api/cart/:item_id` | `CUSTOMER` | Removes item from cart. |
| `DELETE` | `/api/cart` | `CUSTOMER` | Clears entire cart. |
| `POST` | `/api/orders` | `CUSTOMER` | Atomic multi-vendor checkout. Supports `Idempotency-Key` header, `payment_method` (`DEMO_ONLINE` / `CASH_ON_PICKUP`). |
| `GET` | `/api/orders` | Authenticated | Customer gets own orders; Admin gets all; Vendor/Kitchen get scoped vendor orders. |
| `GET` | `/api/orders/:id` | `CUSTOMER` (own) / `ADMIN` / `VENDOR` | Detailed parent order with vendor sub-orders and status history. |
| `GET` | `/api/orders/:id/invoice` | `CUSTOMER` (own) / `ADMIN` | Structured invoice breakdown by vendor. |
| `PUT` | `/api/orders/:id/status` | Role-enforced | Updates `VendorOrder` status (`PENDING`, `CONFIRMED`, `ACCEPTED`, `PREPARING`, `READY`, `COMPLETED`, `CANCELLED`, `REJECTED`). |

## 4. Vendor, Kitchen, Admin & Notifications
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/vendor/dashboard` | `VENDOR` | KPIs, recent orders, daily chart, top items. |
| `GET` | `/api/vendor/orders` | `VENDOR` | Lists vendor's own orders (`?status=`). |
| `GET` | `/api/vendor/menu` | `VENDOR` | Lists all vendor items including unavailable ones. |
| `GET` | `/api/vendor/reports` | `VENDOR` | Daily & monthly sales reports. |
| `GET` | `/api/kitchen/orders` | `KITCHEN_STAFF` | Active (`?view=active`) or completed (`?view=completed`) prep tickets. |
| `PUT` | `/api/kitchen/orders/:id/claim` | `KITCHEN_STAFF` | Assigns kitchen staff to a vendor order. |
| `PUT` | `/api/kitchen/orders/:id/status` | `KITCHEN_STAFF` | Moves order to `PREPARING`, `READY`, or `COMPLETED`. |
| `GET` | `/api/admin/dashboard` | `ADMIN` | Platform KPIs, daily/monthly stats, vendor leaderboard. |
| `GET` | `/api/admin/users` | `ADMIN` | Lists all users (`?role=`). |
| `PUT` | `/api/admin/users/:id/status` | `ADMIN` | Activates/deactivates user and revokes sessions. |
| `GET` | `/api/admin/vendors` | `ADMIN` | Lists all vendors including `PENDING`/`BLOCKED`. |
| `PUT` | `/api/admin/vendors/:id/approve` | `ADMIN` | Sets `APPROVED` / `REJECTED` + audit log. |
| `PUT` | `/api/admin/vendors/:id/block` | `ADMIN` | Blocks/unblocks vendor + audit log. |
| `GET/POST/PUT` | `/api/admin/kitchen-staff` | `ADMIN` | Manages kitchen staff accounts and vendor/station assignments. |
| `GET` | `/api/admin/orders` | `ADMIN` | Monitors all multi-vendor orders. |
| `GET` | `/api/admin/payments` | `ADMIN` | Monitors simulated payment transactions. |
| `GET` | `/api/admin/reports` | `ADMIN` | Daily, monthly, and vendor-wise revenue analytics. |
| `GET` | `/api/admin/audit-logs` | `ADMIN` | Lists administrative audit logs. |
| `GET/PUT` | `/api/notifications` | Authenticated | Lists notifications and marks read/read-all. |
