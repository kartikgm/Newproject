from app.extensions import db
from app.models import Role, User, Vendor, VendorUser
from scripts.seed_initial_accounts import seed_accounts_in_context
from tests.conftest import auth_headers, create_user_record, login_portal


def test_seed_initial_accounts_is_idempotent_and_preserves_customers(app, client):
    with app.app_context():
        cust = create_user_record("existing.customer@example.com", "CustomerPass123", "Existing Customer", Role.CUSTOMER)
        db.session.commit()
        existing_cust_id = cust.id

        admin_spec = {"email": "admin.seed@example.com", "password": "TestAdminPass1", "full_name": "Admin"}
        vendor_spec = {"email": "vendor.seed@example.com", "password": "TestVendorPass1", "full_name": "Vendor"}

        first = seed_accounts_in_context(admin_spec=admin_spec, vendor_spec=vendor_spec)
        assert first["admin"]["status"] == "created"
        assert first["vendor"]["status"] == "created"

        assert User.query.count() == 3
        assert Vendor.query.count() == 1
        assert VendorUser.query.count() == 1
        assert db.session.get(User, existing_cust_id).role == Role.CUSTOMER

        for email, raw in (
            ("admin.seed@example.com", "TestAdminPass1"),
            ("vendor.seed@example.com", "TestVendorPass1"),
        ):
            user = User.query.filter_by(email=email).first()
            assert user.password_hash != raw
            assert user.password_hash.startswith(("$2a$", "$2b$", "$2y$"))

        second = seed_accounts_in_context(admin_spec=admin_spec, vendor_spec=vendor_spec)
        assert second["admin"]["status"] == "exists"
        assert second["vendor"]["status"] == "exists"
        assert User.query.count() == 3
        assert Vendor.query.count() == 1
        assert VendorUser.query.count() == 1

    a_resp = login_portal(client, "admin", "admin.seed@example.com", "TestAdminPass1")
    v_resp = login_portal(client, "vendor", "vendor.seed@example.com", "TestVendorPass1")
    assert a_resp.status_code == 200
    assert v_resp.status_code == 200

    assert login_portal(client, "admin", "vendor.seed@example.com", "TestVendorPass1").status_code == 403
    assert login_portal(client, "vendor", "admin.seed@example.com", "TestAdminPass1").status_code == 403

    a_tok = a_resp.get_json()["data"]["tokens"]["access_token"]
    v_tok = v_resp.get_json()["data"]["tokens"]["access_token"]
    assert client.get("/api/admin/dashboard", headers=auth_headers(a_tok)).status_code == 200
    assert client.get("/api/admin/dashboard", headers=auth_headers(v_tok)).status_code == 403
    assert client.get("/api/vendor/dashboard", headers=auth_headers(v_tok)).status_code == 200
    assert client.get("/api/vendor/dashboard", headers=auth_headers(a_tok)).status_code == 403


def test_seed_skips_role_conflict_without_overwriting(app):
    with app.app_context():
        create_user_record("clash@example.com", "CustomerPass123", "Customer Clash", Role.CUSTOMER)
        db.session.commit()

        result = seed_accounts_in_context(
            admin_spec={"email": "clash@example.com", "password": "TestAdminPass1", "full_name": "Attempted Admin"}
        )
        assert result["admin"]["status"] == "role_conflict"
        user = User.query.filter_by(email="clash@example.com").first()
        assert user.role == Role.CUSTOMER
        assert user.check_password("CustomerPass123") is True
