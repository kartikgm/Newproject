from decimal import Decimal

from app.extensions import db
from app.models import Category, MenuItem, Role
from tests.conftest import (
    auth_headers,
    create_approved_vendor,
    create_kitchen_staff_record,
    create_user_record,
    login_portal,
)


def test_customer_cannot_access_another_customers_orders(app, client):
    with app.app_context():
        create_user_record("c1@example.com", "Pass12345", "Cust One", Role.CUSTOMER)
        create_user_record("c2@example.com", "Pass12345", "Cust Two", Role.CUSTOMER)
        vendor, _ = create_approved_vendor("Noodle Box", "v1@example.com")
        cat = Category(name="Noodles", slug="noodles", is_active=True)
        db.session.add(cat)
        db.session.flush()
        item = MenuItem(
            vendor_id=vendor.id,
            category_id=cat.id,
            name="Hakka Noodles",
            price=Decimal("180.00"),
            is_available=True,
        )
        db.session.add(item)
        db.session.commit()
        item_id = item.id

    t1 = login_portal(client, "customer", "c1@example.com", "Pass12345").get_json()["data"]["tokens"]["access_token"]
    t2 = login_portal(client, "customer", "c2@example.com", "Pass12345").get_json()["data"]["tokens"]["access_token"]

    assert client.post(
        "/api/customer/cart/items",
        headers=auth_headers(t1),
        json={"menu_item_id": item_id, "quantity": 1},
    ).status_code == 201

    order_resp = client.post(
        "/api/customer/orders",
        headers=auth_headers(t1),
        json={"payment_method": "CASH_ON_PICKUP"},
    )
    assert order_resp.status_code == 201
    order_id = order_resp.get_json()["data"]["id"]

    # Customer 2 cannot view Customer 1's order
    assert client.get(f"/api/customer/orders/{order_id}", headers=auth_headers(t2)).status_code == 404


def test_vendor_cannot_access_or_modify_another_vendors_menu_or_orders(app, client):
    with app.app_context():
        create_user_record("cust_iso@example.com", "Pass12345", "Cust Iso", Role.CUSTOMER)
        v1, _ = create_approved_vendor("Taco Town", "v_taco@example.com")
        v2, _ = create_approved_vendor("Burger Barn", "v_burger@example.com")
        cat = Category(name="Mains", slug="mains", is_active=True)
        db.session.add(cat)
        db.session.flush()
        item1 = MenuItem(
            vendor_id=v1.id, category_id=cat.id, name="Chicken Taco", price=Decimal("150.00"), is_available=True
        )
        db.session.add(item1)
        db.session.commit()
        item1_id = item1.id

    t_v1 = login_portal(client, "vendor", "v_taco@example.com", "VendorPass123").get_json()["data"]["tokens"]["access_token"]
    t_v2 = login_portal(client, "vendor", "v_burger@example.com", "VendorPass123").get_json()["data"]["tokens"]["access_token"]
    t_cust = login_portal(client, "customer", "cust_iso@example.com", "Pass12345").get_json()["data"]["tokens"]["access_token"]

    # Vendor 2 cannot edit or delete Vendor 1's menu item
    assert client.put(
        f"/api/vendor/menu/{item1_id}",
        headers=auth_headers(t_v2),
        json={"name": "Hijacked Taco"},
    ).status_code == 404
    assert client.delete(f"/api/vendor/menu/{item1_id}", headers=auth_headers(t_v2)).status_code == 404

    # Customer places order for Vendor 1
    client.post("/api/customer/cart/items", headers=auth_headers(t_cust), json={"menu_item_id": item1_id, "quantity": 1})
    order_data = client.post(
        "/api/customer/orders", headers=auth_headers(t_cust), json={"payment_method": "CASH_ON_PICKUP"}
    ).get_json()["data"]
    vo1_id = order_data["vendor_orders"][0]["id"]

    # Vendor 1 sees it; Vendor 2 cannot see or update it
    assert client.get(f"/api/vendor/orders/{vo1_id}", headers=auth_headers(t_v1)).status_code == 200
    assert client.get(f"/api/vendor/orders/{vo1_id}", headers=auth_headers(t_v2)).status_code == 404
    assert client.patch(
        f"/api/vendor/orders/{vo1_id}/status",
        headers=auth_headers(t_v2),
        json={"status": "ACCEPTED"},
    ).status_code == 404


def test_kitchen_staff_scope_and_admin_only_approvals(app, client):
    with app.app_context():
        create_user_record("admin_ops@example.com", "AdminPass123", "Admin Ops", Role.ADMIN)
        create_user_record("cust_k@example.com", "Pass12345", "Cust K", Role.CUSTOMER)
        v1, _ = create_approved_vendor("Grill Station", "v_grill@example.com")
        v2, _ = create_approved_vendor("Sushi Bar", "v_sushi@example.com")
        create_kitchen_staff_record(v1, "ks_grill@example.com", "EMP-G1")
        create_kitchen_staff_record(v2, "ks_sushi@example.com", "EMP-S1")
        cat = Category(name="Grill", slug="grill", is_active=True)
        db.session.add(cat)
        db.session.flush()
        item1 = MenuItem(vendor_id=v1.id, category_id=cat.id, name="Paneer Tikka", price=Decimal("220.00"))
        db.session.add(item1)
        db.session.commit()
        item1_id = item1.id

    t_cust = login_portal(client, "customer", "cust_k@example.com", "Pass12345").get_json()["data"]["tokens"]["access_token"]
    t_ks_sushi = login_portal(client, "kitchen", "ks_sushi@example.com", "KitchenPass123").get_json()["data"]["tokens"]["access_token"]
    t_admin = login_portal(client, "admin", "admin_ops@example.com", "AdminPass123").get_json()["data"]["tokens"]["access_token"]

    # Vendor application stays inactive until Admin approves
    apply_resp = client.post(
        "/api/auth/vendor/apply",
        json={
            "email": "pending_v@example.com",
            "password": "Password123",
            "full_name": "Pending Owner",
            "stall_name": "Pending Dosa",
        },
    )
    assert apply_resp.status_code == 201
    pending_vendor_id = apply_resp.get_json()["data"]["vendor"]["id"]

    # Pending vendor cannot login yet
    assert login_portal(client, "vendor", "pending_v@example.com", "Password123").status_code == 403

    # Customer cannot approve vendor or create kitchen staff
    assert client.post(f"/api/admin/vendors/{pending_vendor_id}/approve", headers=auth_headers(t_cust)).status_code == 403
    assert client.post(
        "/api/admin/kitchen-staff",
        headers=auth_headers(t_cust),
        json={"email": "newks@example.com", "password": "Password123", "full_name": "New KS", "vendor_id": pending_vendor_id, "employee_code": "E-1"},
    ).status_code == 403

    # Admin approves pending vendor -> now login succeeds
    assert client.post(f"/api/admin/vendors/{pending_vendor_id}/approve", headers=auth_headers(t_admin)).status_code == 200
    assert login_portal(client, "vendor", "pending_v@example.com", "Password123").status_code == 200

    # Kitchen staff from Sushi Bar cannot access Grill Station's order
    client.post("/api/customer/cart/items", headers=auth_headers(t_cust), json={"menu_item_id": item1_id, "quantity": 1})
    vo_id = client.post(
        "/api/customer/orders", headers=auth_headers(t_cust), json={"payment_method": "CASH_ON_PICKUP"}
    ).get_json()["data"]["vendor_orders"][0]["id"]

    assert client.get(f"/api/kitchen/orders/{vo_id}", headers=auth_headers(t_ks_sushi)).status_code == 404
