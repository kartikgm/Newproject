from werkzeug.security import generate_password_hash

from app.extensions import db
from app.models import AccountStatus, Role, User
from tests.conftest import auth_headers, create_user_record, login_portal


def test_bcrypt_password_hashing_and_werkzeug_compat(app):
    with app.app_context():
        u = User(email="bcrypt@example.com", full_name="Bcrypt User", role=Role.ADMIN, status=AccountStatus.ACTIVE, is_active=True)
        u.set_password("StrongPass123")
        assert u.password_hash != "StrongPass123"
        assert u.password_hash.startswith(("$2a$", "$2b$", "$2y$"))
        assert u.check_password("StrongPass123") is True
        assert u.check_password("WrongPass123") is False

        legacy = User(
            email="legacy@example.com",
            full_name="Legacy User",
            role=Role.ADMIN,
            status=AccountStatus.ACTIVE,
            is_active=True,
            password_hash=generate_password_hash("LegacyPass123"),
        )
        assert legacy.check_password("LegacyPass123") is True
        assert legacy.check_password("Nope12345") is False


def test_full_role_registration_approval_kitchen_and_user_management_flow(app, client):
    with app.app_context():
        admin = create_user_record("rootadmin@example.com", "AdminPass123", "Root Admin", Role.ADMIN)
        db.session.commit()
        admin_id = admin.id

    # 1. Admin logs in
    admin_login = login_portal(client, "admin", "rootadmin@example.com", "AdminPass123")
    assert admin_login.status_code == 200
    admin_token = admin_login.get_json()["data"]["tokens"]["access_token"]
    admin_hdr = auth_headers(admin_token)

    # 2. Vendor registration validation: confirm password mismatch rejected
    bad_reg = client.post(
        "/api/auth/vendor/apply",
        json={
            "full_name": "Ravi Owner",
            "stall_name": "Masala Corner",
            "email": "ravi@masala.com",
            "phone": "+91 9876543210",
            "password": "VendorPass123",
            "confirm_password": "DifferentPass123",
        },
    )
    assert bad_reg.status_code == 400

    # Privileged role injection rejected
    bad_role = client.post(
        "/api/auth/vendor/apply",
        json={
            "full_name": "Attacker",
            "stall_name": "Fake Stall",
            "email": "atk@masala.com",
            "phone": "+91 9876543210",
            "password": "VendorPass123",
            "confirm_password": "VendorPass123",
            "role": "ADMIN",
        },
    )
    assert bad_role.status_code == 403

    # 3. Valid Vendor registration -> PENDING status
    v_reg = client.post(
        "/api/auth/vendor/apply",
        json={
            "full_name": "Ravi Owner",
            "stall_name": "Masala Corner",
            "email": "ravi@masala.com",
            "phone": "+91 9876543210",
            "password": "VendorPass123",
            "confirm_password": "VendorPass123",
        },
    )
    assert v_reg.status_code == 201
    vendor_data = v_reg.get_json()["data"]
    vendor_id = vendor_data["vendor"]["id"]
    vendor_user_id = vendor_data["owner"]["id"]
    assert vendor_data["owner"]["status"] == "pending"
    assert vendor_data["owner"]["is_active"] is False
    assert "password_hash" not in vendor_data["owner"]

    # Vendor cannot log in while PENDING
    v_login_pending = login_portal(client, "vendor", "ravi@masala.com", "VendorPass123")
    assert v_login_pending.status_code == 403
    assert v_login_pending.get_json()["error"]["code"] == "ACCOUNT_PENDING"

    # 4. Admin checks User Management summary BEFORE approving
    sum_before = client.get("/api/admin/users/summary", headers=admin_hdr)
    assert sum_before.status_code == 200
    s = sum_before.get_json()["data"]
    assert s["total_admins"] == 1
    assert s["total_vendor_accounts"] == 1
    assert s["pending_vendors"] == 1
    assert s["total_kitchen_accounts"] == 0

    # Admin cannot block self
    self_block = client.patch(
        f"/api/admin/users/{admin_id}/status",
        headers=admin_hdr,
        json={"status": "blocked"},
    )
    assert self_block.status_code == 400

    # 5. Admin approves vendor
    approve = client.post(f"/api/admin/vendors/{vendor_id}/approve", headers=admin_hdr)
    assert approve.status_code == 200

    # Vendor logs in after approval and accesses Vendor dashboard, blocked from Admin
    v_login = login_portal(client, "vendor", "ravi@masala.com", "VendorPass123")
    assert v_login.status_code == 200
    v_token = v_login.get_json()["data"]["tokens"]["access_token"]
    v_hdr = auth_headers(v_token)
    assert client.get("/api/vendor/dashboard", headers=v_hdr).status_code == 200
    assert client.get("/api/admin/dashboard", headers=v_hdr).status_code == 403
    assert client.get("/api/admin/users", headers=v_hdr).status_code == 403
    assert client.get("/api/kitchen/dashboard", headers=v_hdr).status_code == 403

    # 6. Unauthorized Kitchen creation blocked
    k_payload = {
        "vendor_id": vendor_id,
        "full_name": "Masala Main Kitchen",
        "email": "kitchen@masala.com",
        "password": "KitchenPass123",
    }
    assert client.post("/api/admin/kitchen-staff", json=k_payload).status_code == 401
    assert client.post("/api/admin/kitchen-staff", headers=v_hdr, json=k_payload).status_code == 403

    # Admin creates Kitchen account (auto-generated employee_code!)
    k_create = client.post("/api/admin/kitchen-staff", headers=admin_hdr, json=k_payload)
    assert k_create.status_code == 201
    k_data = k_create.get_json()["data"]
    assert k_data["employee_code"].startswith("KS-")
    assert k_data["user"]["status"] == "active"

    # Kitchen logs in, accesses Kitchen dashboard, blocked from Admin & Vendor
    k_login = login_portal(client, "kitchen", "kitchen@masala.com", "KitchenPass123")
    assert k_login.status_code == 200
    k_token = k_login.get_json()["data"]["tokens"]["access_token"]
    k_hdr = auth_headers(k_token)
    assert client.get("/api/kitchen/dashboard", headers=k_hdr).status_code == 200
    assert client.get("/api/admin/dashboard", headers=k_hdr).status_code == 403
    assert client.get("/api/admin/users", headers=k_hdr).status_code == 403
    assert client.get("/api/vendor/dashboard", headers=k_hdr).status_code == 403

    # 7. Admin User Management lists all 3 users with correct filters
    all_users = client.get("/api/admin/users", headers=admin_hdr)
    assert all_users.status_code == 200
    assert len(all_users.get_json()["data"]) == 3

    only_kitchen = client.get("/api/admin/users?role=KITCHEN", headers=admin_hdr)
    assert only_kitchen.status_code == 200
    assert len(only_kitchen.get_json()["data"]) == 1
    assert only_kitchen.get_json()["data"][0]["email"] == "kitchen@masala.com"

    # 8. Admin blocks Vendor via User Management -> login and active token both blocked
    block_v = client.patch(
        f"/api/admin/users/{vendor_user_id}/status",
        headers=admin_hdr,
        json={"status": "blocked"},
    )
    assert block_v.status_code == 200
    assert block_v.get_json()["data"]["status"] == "blocked"
    assert client.get("/api/vendor/dashboard", headers=v_hdr).status_code == 403
    assert login_portal(client, "vendor", "ravi@masala.com", "VendorPass123").status_code == 403

    # 9. Admin rejects a second vendor application -> rejected login blocked -> reactivate succeeds
    v2_reg = client.post(
        "/api/auth/vendor/apply",
        json={
            "full_name": "Priya Owner",
            "stall_name": "Dosa Hub",
            "email": "priya@dosa.com",
            "phone": "+91 9876543211",
            "password": "VendorPass123",
            "confirm_password": "VendorPass123",
        },
    )
    assert v2_reg.status_code == 201
    v2_id = v2_reg.get_json()["data"]["vendor"]["id"]
    assert client.post(f"/api/admin/vendors/{v2_id}/reject", headers=admin_hdr, json={}).status_code == 200
    v2_login_rej = login_portal(client, "vendor", "priya@dosa.com", "VendorPass123")
    assert v2_login_rej.status_code == 403
    assert v2_login_rej.get_json()["error"]["code"] == "ACCOUNT_REJECTED"

    assert client.post(f"/api/admin/vendors/{v2_id}/approve", headers=admin_hdr).status_code == 200
    assert login_portal(client, "vendor", "priya@dosa.com", "VendorPass123").status_code == 200

    # 10. Logout revokes token
    assert client.post("/api/auth/logout", headers=admin_hdr, json={}).status_code == 200
    assert client.get("/api/admin/dashboard", headers=admin_hdr).status_code == 401
