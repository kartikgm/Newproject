# Security Architecture

1. **Four-Portal Authentication Isolation**: Separate login endpoints and JWT `portal` + `role` claims verified against persisted database records on every request.
2. **Server-Side RBAC & Resource Ownership**: Decorators (`@require_customer`, `@require_vendor`, `@require_kitchen_staff`, `@require_admin`) enforce role, portal, active status, vendor approval status, and strict record ownership (`vendor_id`, `customer_id`, `assigned_kitchen_staff_id`).
3. **Password & Token Security**: Werkzeug password hashing (`scrypt`/`pbkdf2:sha256`), short-lived JWT access tokens, rotating refresh tokens, and `token_blocklist` revocation on logout.
4. **Rate Limiting**: Auth endpoints enforce per-IP sliding-window limits (`429 RATE_LIMIT_EXCEEDED`).
5. **Payment Safety**: Payment abstraction (`CASH_ON_PICKUP` and `SIMULATED_ONLINE`) explicitly rejects raw card/CVV fields (`400 FORBIDDEN_PAYMENT_FIELDS`).
6. **File Upload Hardening**: Pillow binary verification (`Image.open().verify()`), extension allowlist, size limit (`5MB`), UUID-based keys, and private S3 storage.
7. **HTTP Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cache-Control: no-store` on `/api/auth/*`.
