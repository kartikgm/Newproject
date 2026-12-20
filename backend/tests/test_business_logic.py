import io
from decimal import Decimal
from PIL import Image

from app.extensions import db
from app.models import Category, MenuItem, Role
from tests.conftest import (
    auth_headers,
    create_approved_vendor,
    create_kitchen_staff_record,
    create_user_record,
    login_portal,
)


def test_health_and_empty_database_states(app, client):
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.get_json()["data"]["database"] == "connected"

    # Public catalog on genuinely empty DB returns empty lists and zero totals
    assert client.get("/api/vendors").get_json()["data"] == []
    assert client.get("/api/categories").get_json()["data"] == []
    assert client.get("/api/menu-items").get_json()["data"] == []

    with app.app_context():
        create_user_record("admin_empty@example.com", "AdminPass123", "Admin Empty", Role.ADMIN)
        db.session.commit()

    t_admin = login_portal(client, "admin", "admin_empty@example.com", "AdminPass123").get_json()["data"]["tokens"]["access_token"]
    dash = client.get("/api/admin/dashboard", headers=auth_headers(t_admin)).get_json()["data"]
    assert dash["stats"]["total_vendors"] == 0
    assert dash["stats"]["total_orders"] == 0
    assert dash["stats"]["paid_revenue"] == 0.0


def test_multi_vendor_checkout_idempotency_and_status_transitions(app, client):
    with app.app_context():
        create_user_record("buyer@example.com", "Pass12345", "Buyer One", Role.CUSTOMER)
        v1, _ = create_approved_vendor("Pizza Point", "v_pizza@example.com")
        v2, _ = create_approved_vendor("Chai Corner", "v_chai@example.com")
        create_kitchen_staff_record(v1, "ks_pizza@example.com", "KS-P1")
        cat = Category(name="Combos", slug="combos", is_active=True)
        db.session.add(cat)
        db.session.flush()
        pizza = MenuItem(vendor_id=v1.id, category_id=cat.id, name="Margherita", price=Decimal("250.00"))
        chai = MenuItem(vendor_id=v2.id, category_id=cat.id, name="Masala Chai", price=Decimal("40.00"))
        db.session.add_all([pizza, chai])
        db.session.commit()
        pizza_id, chai_id = pizza.id, chai.id

    t_cust = login_portal(client, "customer", "buyer@example.com", "Pass12345").get_json()["data"]["tokens"]["access_token"]
    t_v1 = login_portal(client, "vendor", "v_pizza@example.com", "VendorPass123").get_json()["data"]["tokens"]["access_token"]
    t_v2 = login_portal(client, "vendor", "v_chai@example.com", "VendorPass123").get_json()["data"]["tokens"]["access_token"]
    t_ks1 = login_portal(client, "kitchen", "ks_pizza@example.com", "KitchenPass123").get_json()["data"]["tokens"]["access_token"]

    # Add items from two different vendors
    assert client.post("/api/customer/cart/items", headers=auth_headers(t_cust), json={"menu_item_id": pizza_id, "quantity": 2}).status_code == 201
    assert client.post("/api/customer/cart/items", headers=auth_headers(t_cust), json={"menu_item_id": chai_id, "quantity": 3}).status_code == 201

    # Reject raw card fields on simulated payment
    bad_pay = client.post(
        "/api/customer/orders",
        headers=auth_headers(t_cust),
        json={"payment_method": "SIMULATED_ONLINE", "payment_confirmed": True, "card_number": "4111"},
    )
    assert bad_pay.status_code == 400

    # Place multi-vendor order with idempotency key; backend computes 2*250 + 3*40 = 620.00
    checkout_payload = {
        "payment_method": "SIMULATED_ONLINE",
        "payment_confirmed": True,
        "idempotency_key": "idem-key-001",
        "pickup_notes": "Table 4",
        "total_amount": 1.00,  # Ignored by backend
    }
    order_resp = client.post("/api/customer/orders", headers=auth_headers(t_cust), json=checkout_payload)
    assert order_resp.status_code == 201
    order_data = order_resp.get_json()["data"]
    assert order_data["total_amount"] == 620.0
    assert order_data["payment_status"] == "SUCCESS"
    assert len(order_data["vendor_orders"]) == 2

    # Idempotent retry returns same order without duplicating
    retry_resp = client.post("/api/customer/orders", headers=auth_headers(t_cust), json=checkout_payload)
    assert retry_resp.status_code == 200
    assert retry_resp.get_json()["data"]["id"] == order_data["id"]

    # Each vendor sees only its own vendor order
    v1_orders = client.get("/api/vendor/orders", headers=auth_headers(t_v1)).get_json()["data"]
    v2_orders = client.get("/api/vendor/orders", headers=auth_headers(t_v2)).get_json()["data"]
    assert len(v1_orders) == 1
    assert len(v2_orders) == 1
    vo1_id = v1_orders[0]["id"]
    vo2_id = v2_orders[0]["id"]

    # Invalid transition PENDING -> READY must fail (409)
    assert client.patch(
        f"/api/vendor/orders/{vo1_id}/status",
        headers=auth_headers(t_v1),
        json={"status": "READY"},
    ).status_code == 409

    # Valid workflow: Vendor accepts -> Kitchen prepares -> Kitchen marks READY -> Customer completes pickup
    assert client.patch(
        f"/api/vendor/orders/{vo1_id}/status",
        headers=auth_headers(t_v1),
        json={"status": "ACCEPTED"},
    ).status_code == 200
    assert client.patch(
        f"/api/kitchen/orders/{vo1_id}/status",
        headers=auth_headers(t_ks1),
        json={"status": "PREPARING"},
    ).status_code == 200
    assert client.patch(
        f"/api/kitchen/orders/{vo1_id}/status",
        headers=auth_headers(t_ks1),
        json={"status": "READY"},
    ).status_code == 200

    # Overall status should be PARTIALLY_READY because v2 is still PENDING
    parent_order = client.get(f"/api/customer/orders/{order_data['id']}", headers=auth_headers(t_cust)).get_json()["data"]
    assert parent_order["overall_status"] == "PARTIALLY_READY"

    # Complete v1 pickup and v2 lifecycle -> COMPLETED
    assert client.post(
        f"/api/customer/orders/{order_data['id']}/vendor-orders/{vo1_id}/complete-pickup",
        headers=auth_headers(t_cust),
    ).status_code == 200
    client.patch(f"/api/vendor/orders/{vo2_id}/status", headers=auth_headers(t_v2), json={"status": "ACCEPTED"})
    client.patch(f"/api/vendor/orders/{vo2_id}/status", headers=auth_headers(t_v2), json={"status": "PREPARING"})
    client.patch(f"/api/vendor/orders/{vo2_id}/status", headers=auth_headers(t_v2), json={"status": "READY"})
    done_resp = client.post(
        f"/api/customer/orders/{order_data['id']}/vendor-orders/{vo2_id}/complete-pickup",
        headers=auth_headers(t_cust),
    )
    assert done_resp.get_json()["data"]["overall_status"] == "COMPLETED"


def test_vendor_image_upload_validation(app, client):
    with app.app_context():
        v1, _ = create_approved_vendor("Image Cafe", "v_img@example.com")
        cat = Category(name="Beverages", slug="beverages", is_active=True)
        db.session.add(cat)
        db.session.flush()
        item = MenuItem(vendor_id=v1.id, category_id=cat.id, name="Cold Coffee", price=Decimal("110.00"))
        db.session.add(item)
        db.session.commit()
        item_id = item.id

    t_v1 = login_portal(client, "vendor", "v_img@example.com", "VendorPass123").get_json()["data"]["tokens"]["access_token"]

    # Fake non-image file must fail
    bad_upload = client.post(
        f"/api/vendor/menu/{item_id}/image",
        headers=auth_headers(t_v1),
        data={"image": (io.BytesIO(b"not a real png"), "evil.png")},
        content_type="multipart/form-data",
    )
    assert bad_upload.status_code == 400

    # Valid PNG upload succeeds and can be fetched via /api/media/
    buf = io.BytesIO()
    Image.new("RGB", (32, 32), color=(240, 120, 40)).save(buf, format="PNG")
    buf.seek(0)
    ok_upload = client.post(
        f"/api/vendor/menu/{item_id}/image",
        headers=auth_headers(t_v1),
        data={"image": (buf, "coffee.png")},
        content_type="multipart/form-data",
    )
    assert ok_upload.status_code == 200
    image_url = ok_upload.get_json()["data"]["image_url"]
    assert image_url.startswith("/api/media/")
    media_resp = client.get(image_url)
    assert media_resp.status_code == 200


def test_menu_item_detail_returns_related_category_and_vendor_items(app, client):
    with app.app_context():
        v1, _ = create_approved_vendor("Stall Alpha", "alpha@example.com")
        v2, _ = create_approved_vendor("Stall Beta", "beta@example.com")
        c1 = Category(name="Pizzas", slug="pizzas", is_active=True)
        c2 = Category(name="Sides", slug="sides", is_active=True)
        db.session.add_all([c1, c2])
        db.session.flush()
        p1 = MenuItem(vendor_id=v1.id, category_id=c1.id, name="Margherita", main_ingredients="Mozzarella, Basil", price=Decimal("250.00"))
        p2 = MenuItem(vendor_id=v2.id, category_id=c1.id, name="Pepperoni", main_ingredients="Pepperoni, Cheese", price=Decimal("350.00"), is_vegetarian=False)
        s1 = MenuItem(vendor_id=v1.id, category_id=c2.id, name="Garlic Bread", main_ingredients="Garlic Butter", price=Decimal("120.00"))
        db.session.add_all([p1, p2, s1])
        db.session.commit()
        p1_id = p1.id

    detail = client.get(f"/api/menu-items/{p1_id}").get_json()["data"]
    assert detail["main_ingredients"] == "Mozzarella, Basil"
    assert [r["name"] for r in detail["related_by_category"]] == ["Pepperoni"]
    assert [r["name"] for r in detail["related_by_vendor"]] == ["Garlic Bread"]

