-- =============================================================================
-- Smart Food Court Management System - Sample Seed Data
-- Database: smart_food_court_db
-- Demo Credentials:
--   Admin:         admin@smartfoodcourt.in / Admin@123
--   Customer:      customer@smartfoodcourt.in / Customer@123
--   Pizza Vendor:  pizza@smartfoodcourt.in / Vendor@123
--   Burger Vendor: burger@smartfoodcourt.in / Vendor@123
--   Juice Vendor:  juice@smartfoodcourt.in / Vendor@123
--   Kitchen Staff: kitchen@smartfoodcourt.in / Kitchen@123
-- =============================================================================

USE smart_food_court_db;

INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active, token_version) VALUES
(1, 'admin@smartfoodcourt.in', 'scrypt:32768:8:1$qzDm1WUvxTSPx8fw$1564c6d60abbe957a00d45bd0b371507f630732b6b788416b291bee5e9a184dd0384c288acaba67f889510ab79abc0a44939f889731114e15ecf7f5fd9884c4f', 'Aarav Mehta', '+91-9820000001', 'ADMIN', 1, 1),
(2, 'customer@smartfoodcourt.in', 'scrypt:32768:8:1$09HWBU1MCiyReac8$ba666323ac9755e67021db72f27cfc44bc0c470fb5f21ca9bd9e2e351d7e5fd61aee5d2c335487bb7410df6e9fa2c48d4134efe661364a9c71b817bbd3255de1', 'Priya Sharma', '+91-9820000010', 'CUSTOMER', 1, 1),
(3, 'rohan@smartfoodcourt.in', 'scrypt:32768:8:1$09HWBU1MCiyReac8$ba666323ac9755e67021db72f27cfc44bc0c470fb5f21ca9bd9e2e351d7e5fd61aee5d2c335487bb7410df6e9fa2c48d4134efe661364a9c71b817bbd3255de1', 'Rohan Verma', '+91-9820000011', 'CUSTOMER', 1, 1),
(4, 'pizza@smartfoodcourt.in', 'scrypt:32768:8:1$LmQPWb8ZhB3Mk9Mt$46e1cce39f33a8e772a25f62101f852f4f080d54101c4213472fe402c76a4f1411690249b8722e2dfd40725189550f9d08ac3d12c555e29fdfb0afbbfca3d5e7', 'Vikram Kapoor', '+91-9820000021', 'VENDOR', 1, 1),
(5, 'burger@smartfoodcourt.in', 'scrypt:32768:8:1$LmQPWb8ZhB3Mk9Mt$46e1cce39f33a8e772a25f62101f852f4f080d54101c4213472fe402c76a4f1411690249b8722e2dfd40725189550f9d08ac3d12c555e29fdfb0afbbfca3d5e7', 'Neha Nair', '+91-9820000022', 'VENDOR', 1, 1),
(6, 'juice@smartfoodcourt.in', 'scrypt:32768:8:1$LmQPWb8ZhB3Mk9Mt$46e1cce39f33a8e772a25f62101f852f4f080d54101c4213472fe402c76a4f1411690249b8722e2dfd40725189550f9d08ac3d12c555e29fdfb0afbbfca3d5e7', 'Kabir Patel', '+91-9820000023', 'VENDOR', 1, 1),
(7, 'biryani@smartfoodcourt.in', 'scrypt:32768:8:1$LmQPWb8ZhB3Mk9Mt$46e1cce39f33a8e772a25f62101f852f4f080d54101c4213472fe402c76a4f1411690249b8722e2dfd40725189550f9d08ac3d12c555e29fdfb0afbbfca3d5e7', 'Imran Khan', '+91-9820000024', 'VENDOR', 1, 1),
(8, 'kitchen@smartfoodcourt.in', 'scrypt:32768:8:1$5PnhCV6Osu2BTVGA$890dbe1f92a3d7067c37ee992ed27f3c7e06e275451adc00f59e41c14276e63b40cfbdfd224c66ae779e0f416b98c98c0918216fbf0f446fefd9f75af4ec153e', 'Chef Arjun Rao', '+91-9820000031', 'KITCHEN_STAFF', 1, 1),
(9, 'kitchen.pizza@smartfoodcourt.in', 'scrypt:32768:8:1$5PnhCV6Osu2BTVGA$890dbe1f92a3d7067c37ee992ed27f3c7e06e275451adc00f59e41c14276e63b40cfbdfd224c66ae779e0f416b98c98c0918216fbf0f446fefd9f75af4ec153e', 'Chef Meera Joshi', '+91-9820000032', 'KITCHEN_STAFF', 1, 1);

INSERT INTO customer_profiles (user_id, default_pickup_note, loyalty_points, city, preferred_payment_method) VALUES
(2, 'Extra tissues and chili flakes', 120, 'Mumbai', 'DEMO_ONLINE'),
(3, 'Call on pickup ready', 45, 'Mumbai', 'CASH_ON_PICKUP');

INSERT INTO carts (user_id) VALUES (2), (3);

INSERT INTO vendors (id, name, slug, stall_number, description, cuisine_type, approval_status, is_open, prep_time_mins, rating) VALUES
(1, 'Pizza Corner', 'pizza-corner', 'FC-01', 'Wood-fired artisan pizzas, garlic bread, and cheesy pastas made fresh.', 'Italian & Pizza', 'APPROVED', 1, 15, 4.80),
(2, 'Burger House', 'burger-house', 'FC-02', 'Smash burgers, loaded fries, and crispy wraps grilled to order.', 'American & Fast Food', 'APPROVED', 1, 12, 4.60),
(3, 'Juice World', 'juice-world', 'FC-03', 'Cold-pressed juices, thick shakes, iced coffees, and smoothies.', 'Beverages & Shakes', 'APPROVED', 1, 6, 4.70),
(4, 'Spice Route Biryani', 'spice-route-biryani', 'FC-04', 'Authentic Hyderabadi dum biryani, kebabs, and North Indian bowls.', 'Indian & Biryani', 'PENDING', 1, 18, 4.50);

INSERT INTO vendor_users (vendor_id, user_id, designation) VALUES
(1, 4, 'OWNER'),
(2, 5, 'OWNER'),
(3, 6, 'OWNER'),
(4, 7, 'OWNER');

INSERT INTO kitchen_staff (user_id, vendor_id, station_name, shift, is_available) VALUES
(8, NULL, 'Central Expedite Line', 'DAY', 1),
(9, 1, 'Wood-Fire Oven Station', 'DAY', 1);

INSERT INTO categories (id, name, slug, description, icon, display_order, is_active) VALUES
(1, 'Pizza & Pasta', 'pizza-pasta', 'Freshly baked pizzas and pastas', 'pizza', 1, 1),
(2, 'Burgers & Wraps', 'burgers-wraps', 'Grilled burgers, sandwiches & sides', 'burger', 2, 1),
(3, 'Juices & Beverages', 'juices-beverages', 'Cold-pressed juices, shakes & coolers', 'cup', 3, 1),
(4, 'Indian & Biryani', 'indian-biryani', 'Aromatic rice bowls and curries', 'flame', 4, 1),
(5, 'Desserts', 'desserts', 'Sweet treats and ice creams', 'cake', 5, 1);

INSERT INTO menu_items (id, vendor_id, category_id, name, description, price, is_available, is_veg, prep_time_mins) VALUES
(1, 1, 1, 'Margherita Classic Pizza', 'San Marzano tomato sauce, fresh mozzarella, and sweet basil.', 150.00, 1, 1, 14),
(2, 1, 1, 'Peri-Peri Paneer Pizza', 'Spiced paneer cubes, bell peppers, red onions & mozzarella.', 240.00, 1, 1, 16),
(3, 1, 1, 'Creamy Alfredo Penne', 'Rich parmesan garlic cream pasta served with herb toast.', 190.00, 1, 1, 12),
(4, 2, 2, 'Crispy Herb Burger', 'Golden herb patty, cheddar slice, lettuce & house burger sauce.', 100.00, 1, 1, 10),
(5, 2, 2, 'Double Smash Chicken Burger', 'Double seared chicken patties, smoky BBQ glaze & pickles.', 180.00, 1, 0, 13),
(6, 2, 2, 'Peri-Peri Loaded Fries', 'Crispy skin-on fries tossed in peri-peri spice & cheese dip.', 110.00, 1, 1, 8),
(7, 3, 3, 'Fresh Valencia Orange Juice', '100% cold-pressed seasonal oranges with zero added sugar.', 50.00, 1, 1, 5),
(8, 3, 3, 'Belgian Dark Chocolate Shake', 'Thick chilled milkshake blended with dark cocoa & vanilla bean.', 130.00, 1, 1, 6),
(9, 3, 3, 'Mint Watermelon Cooler', 'Refreshing crushed watermelon with garden mint and lime.', 80.00, 1, 1, 5),
(10, 4, 4, 'Hyderabadi Dum Biryani', 'Slow-cooked fragrant basmati rice with saffron and raita.', 220.00, 1, 0, 18);

INSERT INTO orders (id, order_number, customer_id, total_amount, tax_amount, grand_total, overall_status, payment_method, payment_status, idempotency_key, pickup_token, customer_notes) VALUES
(1, 'SFC-20261212-DEMO01', 2, 300.00, 15.00, 315.00, 'PREPARING', 'DEMO_ONLINE', 'SUCCESS', 'seed-demo-order-01', '4821', 'Please pack napkins separately');

INSERT INTO payments (order_id, transaction_ref, payment_method, amount, status, simulation_note) VALUES
(1, 'TXN-DEMO-20261212-001', 'DEMO_ONLINE', 315.00, 'SUCCESS', 'Seeded demo online transaction');

INSERT INTO vendor_orders (id, parent_order_id, vendor_id, vendor_order_number, subtotal_amount, status) VALUES
(1, 1, 1, 'SFC-20261212-DEMO01-V1', 150.00, 'PREPARING'),
(2, 1, 2, 'SFC-20261212-DEMO01-V2', 100.00, 'ACCEPTED'),
(3, 1, 3, 'SFC-20261212-DEMO01-V3', 50.00, 'READY');

INSERT INTO order_items (vendor_order_id, menu_item_id, item_name_snapshot, unit_price_snapshot, quantity, line_total) VALUES
(1, 1, 'Margherita Classic Pizza', 150.00, 1, 150.00),
(2, 4, 'Crispy Herb Burger', 100.00, 1, 100.00),
(3, 7, 'Fresh Valencia Orange Juice', 50.00, 1, 50.00);

INSERT INTO order_status_history (vendor_order_id, from_status, to_status, changed_by_user_id, changed_by_role, note) VALUES
(1, NULL, 'CONFIRMED', 2, 'CUSTOMER', 'Order placed'),
(1, 'CONFIRMED', 'PREPARING', 4, 'VENDOR', 'In wood-fired oven'),
(2, NULL, 'CONFIRMED', 2, 'CUSTOMER', 'Order placed'),
(2, 'CONFIRMED', 'ACCEPTED', 5, 'VENDOR', 'Queued on grill'),
(3, NULL, 'CONFIRMED', 2, 'CUSTOMER', 'Order placed'),
(3, 'CONFIRMED', 'READY', 6, 'VENDOR', 'Chilled & ready at FC-03');

INSERT INTO notifications (user_id, title, message, type, related_order_id, is_read) VALUES
(2, 'Juice World Order Ready', 'Order SFC-20261212-DEMO01-V3 is READY for pickup at stall FC-03 (Token: 4821).', 'ORDER_STATUS', 1, 0);

INSERT INTO audit_logs (actor_user_id, actor_role, action, target_type, target_id, details_json) VALUES
(1, 'ADMIN', 'SYSTEM_SEED_COMPLETED', 'system', 'smart_food_court_db', '{"vendors": 4, "menu_items": 10}');
