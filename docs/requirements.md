# System Requirements — Smart Food Court Management System

## Functional Requirements
- **Four Role-Isolated Portals**: Separate login endpoints, frontend routes, layouts, navigation, and protected dashboards for `CUSTOMER`, `VENDOR`, `KITCHEN_STAFF`, and `ADMIN`.
- **Multi-Vendor Ordering**: Customers browse approved open vendors and active categories, manage a persistent cart across multiple vendors, and check out in one atomic transaction (`Order -> VendorOrder -> OrderItem`).
- **Vendor Operations**: Approved vendors manage their stall profile, food photos, menu items, availability, incoming sub-orders (`ACCEPT` / `REJECT` / `PREPARING` / `READY` / `COMPLETED`), and stall-only sales reports.
- **Kitchen Staff Operations**: Admin-provisioned staff view and update preparation status strictly for their assigned vendor/station scope.
- **Central Admin Control**: Admin manages vendor approvals/suspensions, kitchen staff provisioning, customer access, food categories, order/payment monitoring, real analytics, audit logs, and platform settings.

## Non-Functional Requirements
- **Zero Hardcoded or Fake Data**: Fully functional empty database support with zero seed data or mocked API responses.
- **Security**: Werkzeug password hashing, JWT access/refresh tokens with server-side blocklist revocation, RBAC & ownership enforcement, rate limiting on auth endpoints, and strict input validation.
