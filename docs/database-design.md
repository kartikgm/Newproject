# Database Design

See [schema_documentation.md](../database/schema_documentation.md) for the full ERD and table specifications.

## Key Design Decisions
1. **Multi-Vendor Order Splitting**: Every customer checkout produces 1 parent `orders` record and $N$ `vendor_orders` records (one per vendor in the cart). `orders.overall_status` is deterministically recomputed whenever any `vendor_order` transitions.
2. **Price Snapshot Integrity**: `order_items` snapshots `item_name_snapshot`, `unit_price_snapshot`, and `line_total` calculated exclusively on the backend from `menu_items.price` inside the checkout transaction.
3. **Idempotency**: `orders.idempotency_key` (`UNIQUE`) prevents accidental duplicate order creation if the customer submits checkout twice.
4. **No Default Data**: Tables start completely empty after `flask db upgrade`.
