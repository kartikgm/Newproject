# Database Schema Documentation — `smart_food_court_db`

## Engine & Normalization
- **RDBMS**: MySQL 8.0 (`InnoDB`, `utf8mb4` character set)
- **ORM**: SQLAlchemy 2.x + Flask-Migrate (Alembic)
- **Monetary Precision**: `DECIMAL(10, 2)` with backend-only price calculation and purchase-time snapshots (`order_items.unit_price_snapshot`).
- **Empty Database Support**: Schema is created exclusively via Alembic migrations (`flask db upgrade`). Zero demo records or seed data are inserted.

## Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o| customer_profiles : "has"
    users ||--o| vendor_users : "links"
    vendors ||--o{ vendor_users : "owned by"
    vendors ||--o{ kitchen_staff : "employs"
    users ||--o| kitchen_staff : "assigned to"
    vendors ||--o{ menu_items : "offers"
    categories ||--o{ menu_items : "classifies"
    users ||--o| carts : "owns"
    carts ||--o{ cart_items : "contains"
    menu_items ||--o{ cart_items : "selected in"
    users ||--o{ orders : "places"
    orders ||--o{ vendor_orders : "splits into"
    vendors ||--o{ vendor_orders : "fulfills"
    kitchen_staff ||--o{ vendor_orders : "assigned"
    vendor_orders ||--o{ order_items : "contains"
    orders ||--o{ payments : "paid by"
    orders ||--o{ order_status_history : "logs"
    users ||--o{ notifications : "receives"
    users ||--o{ audit_logs : "performs"
```

## Tables (18 Core & Security Tables)

1. **`users`**: Central identity store (`id`, `email` UNIQUE, `password_hash`, `full_name`, `phone`, `role`, `is_active`, `last_login_at`, timestamps). Indexed on `(role, is_active)`.
2. **`customer_profiles`**: Customer preferences (`user_id` FK UNIQUE, `preferred_pickup_note`, `loyalty_points`).
3. **`vendors`**: Food stalls (`id`, `stall_name` UNIQUE, `slug` UNIQUE, `stall_number`, `cuisine_type`, `description`, `contact_email`, `logo_key`, `logo_url`, `approval_status`, `is_open`, `approved_by` FK, `approved_at`, `rejection_reason`). Indexed on `(approval_status, is_open)`.
4. **`vendor_users`**: Links `VENDOR` users to their stall (`user_id` FK UNIQUE, `vendor_id` FK, `is_owner`).
5. **`kitchen_staff`**: Scopes `KITCHEN_STAFF` users to one vendor (`user_id` FK UNIQUE, `vendor_id` FK, `station_name`, `employee_code` UNIQUE, `is_on_duty`, `assigned_by` FK).
6. **`categories`**: Admin-managed food categories (`name` UNIQUE, `slug` UNIQUE, `display_order`, `is_active`).
7. **`menu_items`**: Vendor-owned items (`vendor_id` FK, `category_id` FK, `name`, `price` DECIMAL(10,2) CHECK > 0, `image_key`, `image_url`, `preparation_time_mins`, `is_available`, `is_vegetarian`, `is_deleted`).
8. **`carts`** & **`cart_items`**: Persistent customer cart (`uq_cart_items_cart_menu`, `quantity > 0`).
9. **`orders`**: Parent customer order (`order_number` UNIQUE, `customer_id` FK, `idempotency_key` UNIQUE, `overall_status`, `total_amount` DECIMAL(10,2), `payment_status`, `pickup_notes`).
10. **`vendor_orders`**: Per-vendor sub-order (`order_id` FK, `vendor_id` FK, `vendor_order_number` UNIQUE, `assigned_kitchen_staff_id` FK, `status`, `subtotal` DECIMAL(10,2), lifecycle timestamps).
11. **`order_items`**: Immutable purchase snapshots (`item_name_snapshot`, `unit_price_snapshot`, `quantity`, `line_total`, `prep_status`).
12. **`payments`**: Decoupled payment ledger (`payment_method`: `CASH_ON_PICKUP` | `SIMULATED_ONLINE`, `amount`, `status`, `transaction_reference` UNIQUE, `paid_at`). Never stores card/CVV fields.
13. **`order_status_history`**: Full transition audit trail (`order_id`, `vendor_order_id`, `previous_status`, `new_status`, `changed_by_user_id`, `changed_by_role`).
14. **`notifications`**: User-scoped real-time order & approval alerts (`user_id`, `title`, `message`, `is_read`).
15. **`audit_logs`**: Immutable security & operations log (`actor_user_id`, `actor_role`, `action`, `resource_type`, `resource_id`, `details` JSON, `ip_address`).
16. **`token_blocklist`**: Revoked JWT `jti` registry for immediate server-side logout & refresh rotation.
17. **`platform_settings`**: Key-value platform configuration managed by Admin.
