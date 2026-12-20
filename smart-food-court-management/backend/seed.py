from app import create_app
from app.extensions import db
from app.models import (
    Cart,
    Category,
    CustomerProfile,
    KitchenStaff,
    MenuItem,
    Order,
    OrderItem,
    OrderStatusHistory,
    Payment,
    User,
    Vendor,
    VendorOrder,
    VendorUser,
)
from app.services.audit_service import create_notification, log_audit


def seed_database():
    app = create_app()
    with app.app_context():
        db.create_all()

        if User.query.filter_by(email="admin@smartfoodcourt.in").first():
            print("Database already seeded.")
            return

        # 1. Users
        admin = User(
            email="admin@smartfoodcourt.in",
            full_name="Aarav Mehta",
            phone="+91-9820000001",
            role="ADMIN",
        )
        admin.set_password("Admin@123")

        customer1 = User(
            email="customer@smartfoodcourt.in",
            full_name="Priya Sharma",
            phone="+91-9820000010",
            role="CUSTOMER",
        )
        customer1.set_password("Customer@123")

        customer2 = User(
            email="rohan@smartfoodcourt.in",
            full_name="Rohan Verma",
            phone="+91-9820000011",
            role="CUSTOMER",
        )
        customer2.set_password("Customer@123")

        v_pizza_owner = User(
            email="pizza@smartfoodcourt.in",
            full_name="Vikram Kapoor",
            phone="+91-9820000021",
            role="VENDOR",
        )
        v_pizza_owner.set_password("Vendor@123")

        v_burger_owner = User(
            email="burger@smartfoodcourt.in",
            full_name="Neha Nair",
            phone="+91-9820000022",
            role="VENDOR",
        )
        v_burger_owner.set_password("Vendor@123")

        v_juice_owner = User(
            email="juice@smartfoodcourt.in",
            full_name="Kabir Patel",
            phone="+91-9820000023",
            role="VENDOR",
        )
        v_juice_owner.set_password("Vendor@123")

        v_biryani_owner = User(
            email="biryani@smartfoodcourt.in",
            full_name="Imran Khan",
            phone="+91-9820000024",
            role="VENDOR",
        )
        v_biryani_owner.set_password("Vendor@123")

        kitchen1_user = User(
            email="kitchen@smartfoodcourt.in",
            full_name="Chef Arjun Rao",
            phone="+91-9820000031",
            role="KITCHEN_STAFF",
        )
        kitchen1_user.set_password("Kitchen@123")

        kitchen2_user = User(
            email="kitchen.pizza@smartfoodcourt.in",
            full_name="Chef Meera Joshi",
            phone="+91-9820000032",
            role="KITCHEN_STAFF",
        )
        kitchen2_user.set_password("Kitchen@123")

        db.session.add_all([
            admin,
            customer1,
            customer2,
            v_pizza_owner,
            v_burger_owner,
            v_juice_owner,
            v_biryani_owner,
            kitchen1_user,
            kitchen2_user,
        ])
        db.session.flush()

        # Customer profiles & carts
        db.session.add_all([
            CustomerProfile(
                user_id=customer1.id,
                default_pickup_note="Extra tissues and chili flakes",
                loyalty_points=120,
                city="Mumbai",
            ),
            CustomerProfile(
                user_id=customer2.id,
                default_pickup_note="Call on pickup ready",
                loyalty_points=45,
                city="Mumbai",
            ),
            Cart(user_id=customer1.id),
            Cart(user_id=customer2.id),
        ])

        # 2. Vendors
        pizza = Vendor(
            name="Pizza Corner",
            slug="pizza-corner",
            stall_number="FC-01",
            description="Wood-fired artisan pizzas, garlic bread, and cheesy pastas made fresh.",
            cuisine_type="Italian & Pizza",
            logo_url="https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=600&q=80",
            banner_url="https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=1200&q=80",
            approval_status="APPROVED",
            is_open=True,
            prep_time_mins=15,
            rating=4.8,
        )
        burger = Vendor(
            name="Burger House",
            slug="burger-house",
            stall_number="FC-02",
            description="Smash burgers, loaded fries, and crispy wraps grilled to order.",
            cuisine_type="American & Fast Food",
            logo_url="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80",
            banner_url="https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=1200&q=80",
            approval_status="APPROVED",
            is_open=True,
            prep_time_mins=12,
            rating=4.6,
        )
        juice = Vendor(
            name="Juice World",
            slug="juice-world",
            stall_number="FC-03",
            description="Cold-pressed juices, thick shakes, iced coffees, and smoothies.",
            cuisine_type="Beverages & Shakes",
            logo_url="https://images.unsplash.com/photo-1546173159-315724a31696?auto=format&fit=crop&w=600&q=80",
            banner_url="https://images.unsplash.com/photo-1622597467836-f3285f2131b8?auto=format&fit=crop&w=1200&q=80",
            approval_status="APPROVED",
            is_open=True,
            prep_time_mins=6,
            rating=4.7,
        )
        biryani = Vendor(
            name="Spice Route Biryani",
            slug="spice-route-biryani",
            stall_number="FC-04",
            description="Authentic Hyderabadi dum biryani, kebabs, and North Indian bowls.",
            cuisine_type="Indian & Biryani",
            logo_url="https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80",
            banner_url="https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=1200&q=80",
            approval_status="PENDING",
            is_open=True,
            prep_time_mins=18,
            rating=4.5,
        )
        db.session.add_all([pizza, burger, juice, biryani])
        db.session.flush()

        db.session.add_all([
            VendorUser(vendor_id=pizza.id, user_id=v_pizza_owner.id, designation="OWNER"),
            VendorUser(vendor_id=burger.id, user_id=v_burger_owner.id, designation="OWNER"),
            VendorUser(vendor_id=juice.id, user_id=v_juice_owner.id, designation="OWNER"),
            VendorUser(vendor_id=biryani.id, user_id=v_biryani_owner.id, designation="OWNER"),
            KitchenStaff(user_id=kitchen1_user.id, vendor_id=None, station_name="Central Expedite Line", shift="DAY"),
            KitchenStaff(user_id=kitchen2_user.id, vendor_id=pizza.id, station_name="Wood-Fire Oven Station", shift="DAY"),
        ])

        # 3. Categories
        cat_pizza = Category(name="Pizza & Pasta", slug="pizza-pasta", description="Freshly baked pizzas and pastas", icon="pizza", display_order=1)
        cat_burgers = Category(name="Burgers & Wraps", slug="burgers-wraps", description="Grilled burgers, sandwiches & sides", icon="burger", display_order=2)
        cat_beverages = Category(name="Juices & Beverages", slug="juices-beverages", description="Cold-pressed juices, shakes & coolers", icon="cup", display_order=3)
        cat_indian = Category(name="Indian & Biryani", slug="indian-biryani", description="Aromatic rice bowls and curries", icon="flame", display_order=4)
        cat_desserts = Category(name="Desserts", slug="desserts", description="Sweet treats and ice creams", icon="cake", display_order=5)
        db.session.add_all([cat_pizza, cat_burgers, cat_beverages, cat_indian, cat_desserts])
        db.session.flush()

        # 4. Menu Items
        items = [
            MenuItem(
                vendor_id=pizza.id, category_id=cat_pizza.id,
                name="Margherita Classic Pizza",
                description="San Marzano tomato sauce, fresh mozzarella, and sweet basil.",
                price=150.00, is_veg=True, prep_time_mins=14,
                image_url="https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=600&q=80",
            ),
            MenuItem(
                vendor_id=pizza.id, category_id=cat_pizza.id,
                name="Peri-Peri Paneer Pizza",
                description="Spiced paneer cubes, bell peppers, red onions & mozzarella.",
                price=240.00, is_veg=True, prep_time_mins=16,
                image_url="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=600&q=80",
            ),
            MenuItem(
                vendor_id=pizza.id, category_id=cat_pizza.id,
                name="Creamy Alfredo Penne",
                description="Rich parmesan garlic cream pasta served with herb toast.",
                price=190.00, is_veg=True, prep_time_mins=12,
                image_url="https://images.unsplash.com/photo-1645112411341-6c4fd023714a?auto=format&fit=crop&w=600&q=80",
            ),
            MenuItem(
                vendor_id=burger.id, category_id=cat_burgers.id,
                name="Crispy Herb Burger",
                description="Golden herb patty, cheddar slice, lettuce & house burger sauce.",
                price=100.00, is_veg=True, prep_time_mins=10,
                image_url="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80",
            ),
            MenuItem(
                vendor_id=burger.id, category_id=cat_burgers.id,
                name="Double Smash Chicken Burger",
                description="Double seared chicken patties, smoky BBQ glaze & pickles.",
                price=180.00, is_veg=False, prep_time_mins=13,
                image_url="https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=600&q=80",
            ),
            MenuItem(
                vendor_id=burger.id, category_id=cat_burgers.id,
                name="Peri-Peri Loaded Fries",
                description="Crispy skin-on fries tossed in peri-peri spice & cheese dip.",
                price=110.00, is_veg=True, prep_time_mins=8,
                image_url="https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=600&q=80",
            ),
            MenuItem(
                vendor_id=juice.id, category_id=cat_beverages.id,
                name="Fresh Valencia Orange Juice",
                description="100% cold-pressed seasonal oranges with zero added sugar.",
                price=50.00, is_veg=True, prep_time_mins=5,
                image_url="https://images.unsplash.com/photo-1613478223719-2ab802602423?auto=format&fit=crop&w=600&q=80",
            ),
            MenuItem(
                vendor_id=juice.id, category_id=cat_beverages.id,
                name="Belgian Dark Chocolate Shake",
                description="Thick chilled milkshake blended with dark cocoa & vanilla bean.",
                price=130.00, is_veg=True, prep_time_mins=6,
                image_url="https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80",
            ),
            MenuItem(
                vendor_id=juice.id, category_id=cat_beverages.id,
                name="Mint Watermelon Cooler",
                description="Refreshing crushed watermelon with garden mint and lime.",
                price=80.00, is_veg=True, prep_time_mins=5,
                image_url="https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80",
            ),
            MenuItem(
                vendor_id=biryani.id, category_id=cat_indian.id,
                name="Hyderabadi Dum Biryani",
                description="Slow-cooked fragrant basmati rice with saffron and raita.",
                price=220.00, is_veg=False, prep_time_mins=18,
                image_url="https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80",
            ),
        ]
        db.session.add_all(items)
        db.session.flush()

        # 5. Sample Multi-Vendor Order (₹150 + ₹100 + ₹50 = ₹300 + ₹15 tax = ₹315)
        sample_order = Order(
            order_number="SFC-20261212-DEMO01",
            customer_id=customer1.id,
            total_amount=300.00,
            tax_amount=15.00,
            grand_total=315.00,
            overall_status="PREPARING",
            payment_method="DEMO_ONLINE",
            payment_status="SUCCESS",
            idempotency_key="seed-demo-order-01",
            pickup_token="4821",
            customer_notes="Please pack napkins separately",
        )
        db.session.add(sample_order)
        db.session.flush()

        db.session.add(
            Payment(
                order_id=sample_order.id,
                transaction_ref="TXN-DEMO-20261212-001",
                payment_method="DEMO_ONLINE",
                amount=315.00,
                status="SUCCESS",
                simulation_note="Seeded demo online transaction",
            )
        )

        vo1 = VendorOrder(
            parent_order_id=sample_order.id,
            vendor_id=pizza.id,
            vendor_order_number="SFC-20261212-DEMO01-V1",
            subtotal_amount=150.00,
            status="PREPARING",
        )
        vo2 = VendorOrder(
            parent_order_id=sample_order.id,
            vendor_id=burger.id,
            vendor_order_number="SFC-20261212-DEMO01-V2",
            subtotal_amount=100.00,
            status="ACCEPTED",
        )
        vo3 = VendorOrder(
            parent_order_id=sample_order.id,
            vendor_id=juice.id,
            vendor_order_number="SFC-20261212-DEMO01-V3",
            subtotal_amount=50.00,
            status="READY",
        )
        db.session.add_all([vo1, vo2, vo3])
        db.session.flush()

        db.session.add_all([
            OrderItem(
                vendor_order_id=vo1.id,
                menu_item_id=items[0].id,
                item_name_snapshot=items[0].name,
                unit_price_snapshot=150.00,
                quantity=1,
                line_total=150.00,
            ),
            OrderItem(
                vendor_order_id=vo2.id,
                menu_item_id=items[3].id,
                item_name_snapshot=items[3].name,
                unit_price_snapshot=100.00,
                quantity=1,
                line_total=100.00,
            ),
            OrderItem(
                vendor_order_id=vo3.id,
                menu_item_id=items[6].id,
                item_name_snapshot=items[6].name,
                unit_price_snapshot=50.00,
                quantity=1,
                line_total=50.00,
            ),
            OrderStatusHistory(vendor_order_id=vo1.id, from_status=None, to_status="CONFIRMED", changed_by_user_id=customer1.id, changed_by_role="CUSTOMER", note="Order placed"),
            OrderStatusHistory(vendor_order_id=vo1.id, from_status="CONFIRMED", to_status="PREPARING", changed_by_user_id=v_pizza_owner.id, changed_by_role="VENDOR", note="In wood-fired oven"),
            OrderStatusHistory(vendor_order_id=vo2.id, from_status=None, to_status="CONFIRMED", changed_by_user_id=customer1.id, changed_by_role="CUSTOMER", note="Order placed"),
            OrderStatusHistory(vendor_order_id=vo2.id, from_status="CONFIRMED", to_status="ACCEPTED", changed_by_user_id=v_burger_owner.id, changed_by_role="VENDOR", note="Queued on grill"),
            OrderStatusHistory(vendor_order_id=vo3.id, from_status=None, to_status="CONFIRMED", changed_by_user_id=customer1.id, changed_by_role="CUSTOMER", note="Order placed"),
            OrderStatusHistory(vendor_order_id=vo3.id, from_status="CONFIRMED", to_status="READY", changed_by_user_id=v_juice_owner.id, changed_by_role="VENDOR", note="Chilled & ready at FC-03"),
        ])

        create_notification(
            customer1.id,
            "Juice World Order Ready",
            "Order SFC-20261212-DEMO01-V3 is READY for pickup at stall FC-03 (Token: 4821).",
            "ORDER_STATUS",
            sample_order.id,
        )
        log_audit(admin, "SYSTEM_SEED_COMPLETED", "system", "smart_food_court_db", {"vendors": 4, "menu_items": len(items)})
        db.session.commit()
        print("Database seeded successfully.")


if __name__ == "__main__":
    seed_database()
