# System Requirements — Smart Food Court Management System

## 1. Business Overview
The Smart Food Court Management System centralizes ordering, preparation, stall operations, and executive governance for a multi-vendor food court. Customers can mix dishes from multiple stalls into a single cart and complete one unified checkout, while each stall receives and fulfills its own vendor sub-order independently.

## 2. User Roles & Permissions

| Role | Capabilities | Isolation / Constraints |
|---|---|---|
| **CUSTOMER** | Register, browse approved vendors, filter menu by category/veg/search, manage cart, multi-vendor checkout, track orders & status history, cancel pre-prep sub-orders, view invoices | Cannot view or cancel other customers' orders; cannot access vendor/kitchen/admin portals |
| **VENDOR** | Register stall (starts `PENDING`), manage own profile & open/close toggle, CRUD own menu items & upload food images, accept/reject incoming orders, update prep statuses, view daily/monthly sales reports | Strictly isolated to own `vendor_id`; cannot accept customer orders while `PENDING` or `BLOCKED` |
| **KITCHEN_STAFF** | View incoming preparation queue, claim preparation tasks, transition orders (`CONFIRMED/ACCEPTED` -> `PREPARING` -> `READY` -> `COMPLETED`), view completed tickets | Scoped to assigned vendor or central kitchen; cannot modify menu prices or admin settings |
| **ADMIN** | Approve/reject/block vendors, manage customers & users, create/assign kitchen staff, manage food categories, monitor all orders & simulated payments, view daily/monthly/vendor revenue reports, inspect audit logs | Full governance; critical actions recorded in `audit_logs` |

## 3. Core Functional Requirements
1. **Multi-Vendor Order Splitting**: 1 parent `Order` splits atomically inside a DB transaction into N `VendorOrder` records and M `OrderItem` records with immutable `unit_price_snapshot`.
2. **Idempotency Protection**: `Idempotency-Key` header prevents duplicate order creation on double-click or network retries.
3. **8-State Order Lifecycle**: `PENDING`, `CONFIRMED`, `ACCEPTED`, `PREPARING`, `READY`, `COMPLETED`, `CANCELLED`, `REJECTED` with timestamped `order_status_history`.
4. **Payment Simulation**: Supports `DEMO_ONLINE` and `CASH_ON_PICKUP` (`PENDING`, `SUCCESS`, `FAILED`, `REFUNDED`). Never stores card numbers, CVV, or banking passwords.
