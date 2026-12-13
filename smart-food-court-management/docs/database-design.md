# Database Design — `smart_food_court_db`

## 1. Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    users ||--o| customer_profiles : has
    users ||--o| vendor_users : maps_to
    users ||--o| kitchen_staff : maps_to
    users ||--o| carts : owns
    users ||--o{ orders : places
    users ||--o{ notifications : receives
    users ||--o{ audit_logs : triggers

    vendors ||--o{ vendor_users : employs
    vendors ||--o{ kitchen_staff : assigns
    vendors ||--o{ menu_items : offers
    vendors ||--o{ vendor_orders : fulfills

    categories ||--o{ menu_items : classifies
    carts ||--o{ cart_items : contains
    menu_items ||--o{ cart_items : referenced_in

    orders ||--o{ vendor_orders : splits_into
    orders ||--o{ payments : paid_by

    vendor_orders ||--o{ order_items : contains
    vendor_orders ||--o{ order_status_history : logs
    kitchen_staff ||--o{ vendor_orders : prepares
```

## 2. All 16 Normalized Tables

1. `users`: Authentication identities, `role`, `scrypt` `password_hash`, `token_version`, `is_active`.
2. `customer_profiles`: Pickup notes, loyalty points, address, city, preferred payment method.
3. `vendors`: Stall metadata, `stall_number` (unique), `approval_status`, `is_open`, `prep_time_mins`.
4. `vendor_users`: Maps vendor owner/manager accounts (`user_id` unique) to `vendor_id`.
5. `kitchen_staff`: Maps kitchen staff accounts to optional `vendor_id`, `station_name`, and `shift`.
6. `categories`: Food categories (`name`, `slug` unique) with `display_order` and `is_active`.
7. `menu_items`: Dishes per vendor (`price`, `is_available`, `is_veg`, `image_url`, `prep_time_mins`).
8. `carts`: One persistent cart per customer (`user_id` unique).
9. `cart_items`: Cart entries with `uq_cart_menu_item` (`cart_id`, `menu_item_id`) and `vendor_id`.
10. `orders`: Parent customer order with `order_number`, `total_amount`, `tax_amount`, `grand_total`, `idempotency_key` (unique), `pickup_token`.
11. `vendor_orders`: Per-vendor sub-order (`parent_order_id`, `vendor_id`, `subtotal_amount`, `status`, `assigned_kitchen_staff_id`).
12. `order_items`: Immutable purchase snapshots (`item_name_snapshot`, `unit_price_snapshot`, `quantity`, `line_total`).
13. `payments`: Simulated payment ledger (`transaction_ref`, `payment_method`, `amount`, `status`, `simulation_note`). Stores **no** card/CVV/banking secrets.
14. `order_status_history`: Timestamped audit trail of every status change (`from_status`, `to_status`, `changed_by_user_id`, `changed_by_role`).
15. `notifications`: User notification inbox (`is_read`, `related_order_id`).
16. `audit_logs`: Governance audit log (`actor_user_id`, `action`, `target_type`, `target_id`, `details_json`, `ip_address`).

## 3. Schema & Migration Files
- Raw DDL: `database/schema.sql`
- Seed SQL: `database/seed.sql`
- ORM Seed Script: `backend/seed.py`
- Flask-Migrate: `backend/migrations/`
