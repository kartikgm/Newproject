# API Documentation

Base URL: `/api` (JSON responses follow `{"success": true|false, "data": ..., "meta": ..., "error": ...}`).

## Health & Media
- `GET /api/health` — Verifies Flask & DB connectivity (`SELECT 1`).
- `GET /api/media/<object_key>` — Serves locally stored vendor images when `STORAGE_BACKEND=local`.

## Authentication (Rate-Limited, Portal-Isolated)
- `POST /api/auth/customer/register` — Public registration (creates `CUSTOMER` only; rejects privileged `role`).
- `POST /api/auth/customer/login` — Customer portal login.
- `POST /api/auth/vendor/apply` — Submits pending vendor onboarding application (`is_active=False`).
- `POST /api/auth/vendor/login` — Approved Vendor portal login.
- `POST /api/auth/kitchen/login` — Kitchen Staff portal login.
- `POST /api/auth/admin/login` — Admin portal login.
- `POST /api/auth/refresh` — Rotates refresh token & issues new access token.
- `POST /api/auth/logout` — Revokes access & refresh tokens in `token_blocklist`.
- `GET /api/auth/me` — Returns authenticated user & portal context.

## Public Catalog
- `GET /api/categories` — Active categories.
- `GET /api/vendors` — Approved vendors (`search`, `open_only`, pagination).
- `GET /api/vendors/<vendor_id>` — Approved vendor details & menu items.
- `GET /api/menu-items` — Search/filter menu items (`search`, `category_id`, `vendor_id`, `vegetarian_only`, `min_price`, `max_price`).

## Customer (`/api/customer/*`, Role: `CUSTOMER`)
- `GET /api/customer/dashboard`
- `GET|PUT /api/customer/profile`
- `GET|DELETE /api/customer/cart`, `POST /api/customer/cart/items`, `PATCH|DELETE /api/customer/cart/items/<id>`
- `POST /api/customer/orders` (Multi-vendor transactional checkout with `idempotency_key`)
- `GET /api/customer/orders`, `GET /api/customer/orders/<order_id>`
- `POST /api/customer/orders/<order_id>/vendor-orders/<vo_id>/cancel`
- `POST /api/customer/orders/<order_id>/vendor-orders/<vo_id>/complete-pickup`
- `GET /api/customer/payments`

## Vendor (`/api/vendor/*`, Role: `VENDOR`, Vendor-Owned Scope)
- `GET /api/vendor/dashboard`
- `GET|PUT /api/vendor/profile`, `POST /api/vendor/profile/logo`
- `GET|POST /api/vendor/menu`, `PUT|DELETE /api/vendor/menu/<item_id>`, `PATCH /api/vendor/menu/<item_id>/availability`
- `POST|DELETE /api/vendor/menu/<item_id>/image`
- `GET /api/vendor/kitchen-staff`
- `GET /api/vendor/orders`, `GET /api/vendor/orders/<vo_id>`, `PATCH /api/vendor/orders/<vo_id>/status`
- `POST /api/vendor/orders/<vo_id>/collect-cash`
- `GET /api/vendor/reports/sales`

## Kitchen Staff (`/api/kitchen/*`, Role: `KITCHEN_STAFF`, Assigned Vendor/Staff Scope)
- `GET /api/kitchen/dashboard`
- `GET /api/kitchen/orders`, `GET /api/kitchen/orders/<vo_id>`
- `POST /api/kitchen/orders/<vo_id>/claim`
- `PATCH /api/kitchen/orders/<vo_id>/status`
- `PATCH /api/kitchen/orders/<vo_id>/items/<item_id>/prep-status`
- `PATCH /api/kitchen/duty`

## Admin (`/api/admin/*`, Role: `ADMIN`)
- `GET /api/admin/dashboard`
- `GET /api/admin/customers`, `PATCH /api/admin/customers/<user_id>/status`
- `GET|POST /api/admin/vendors`, `POST /api/admin/vendors/<id>/approve|reject`, `PATCH /api/admin/vendors/<id>/status`
- `GET|POST /api/admin/kitchen-staff`, `PATCH /api/admin/kitchen-staff/<id>`
- `GET|POST /api/admin/categories`, `PUT|DELETE /api/admin/categories/<id>`
- `GET /api/admin/menu-items`, `PATCH /api/admin/menu-items/<id>/availability`
- `GET /api/admin/orders`, `GET /api/admin/orders/<id>`
- `GET /api/admin/payments`, `POST /api/admin/payments/<id>/collect`
- `GET /api/admin/reports/sales`, `GET /api/admin/audit-logs`, `GET|PUT /api/admin/settings`

## Notifications (Authenticated)
- `GET /api/notifications`, `PATCH /api/notifications/<id>/read`, `POST /api/notifications/read-all`
