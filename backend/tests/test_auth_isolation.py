from datetime import timedelta
import jwt

from app.extensions import db
from app.models import Portal, Role
from tests.conftest import (
    auth_headers,
    create_approved_vendor,
    create_kitchen_staff_record,
    create_user_record,
    login_portal,
)


def test_customer_register_always_creates_customer_and_blocks_privileged_role(client):
    # Attempt to pass ADMIN role during public registration
    resp = client.post(
        "/api/auth/customer/register",
        json={
            "email": "attacker@example.com",
            "password": "Password123",
            "full_name": "Attacker",
            "role": "ADMIN",
        },
    )
    assert resp.status_code == 403

    # Valid customer registration
    resp_ok = client.post(
        "/api/auth/customer/register",
        json={
            "email": "cust1@example.com",
            "password": "Password123",
            "full_name": "Customer One",
        },
    )
    assert resp_ok.status_code == 201
    data = resp_ok.get_json()["data"]
    assert data["user"]["role"] == Role.CUSTOMER
    assert data["tokens"]["portal"] == Portal.CUSTOMER
    assert "password_hash" not in data["user"]


def test_strict_portal_login_isolation(app, client):
    with app.app_context():
        create_user_record("cust@example.com", "Pass12345", "Cust User", Role.CUSTOMER)
        create_user_record("admin@example.com", "AdminPass123", "Admin User", Role.ADMIN)
        vendor, _ = create_approved_vendor("Spice Hub", "vendor@example.com", "VendorPass123")
        create_kitchen_staff_record(vendor, "kitchen@example.com", "KS-101", "KitchenPass123")
        db.session.commit()

    # Valid portal logins succeed
    assert login_portal(client, "customer", "cust@example.com", "Pass12345").status_code == 200
    assert login_portal(client, "vendor", "vendor@example.com", "VendorPass123").status_code == 200
    assert login_portal(client, "kitchen", "kitchen@example.com", "KitchenPass123").status_code == 200
    assert login_portal(client, "admin", "admin@example.com", "AdminPass123").status_code == 200

    # Cross-portal logins MUST fail with 403 even with valid credentials
    assert login_portal(client, "admin", "cust@example.com", "Pass12345").status_code == 403
    assert login_portal(client, "vendor", "cust@example.com", "Pass12345").status_code == 403
    assert login_portal(client, "kitchen", "cust@example.com", "Pass12345").status_code == 403

    assert login_portal(client, "customer", "vendor@example.com", "VendorPass123").status_code == 403
    assert login_portal(client, "admin", "vendor@example.com", "VendorPass123").status_code == 403
    assert login_portal(client, "kitchen", "vendor@example.com", "VendorPass123").status_code == 403

    assert login_portal(client, "vendor", "kitchen@example.com", "KitchenPass123").status_code == 403
    assert login_portal(client, "customer", "kitchen@example.com", "KitchenPass123").status_code == 403
    assert login_portal(client, "admin", "kitchen@example.com", "KitchenPass123").status_code == 403

    assert login_portal(client, "customer", "admin@example.com", "AdminPass123").status_code == 403
    assert login_portal(client, "vendor", "admin@example.com", "AdminPass123").status_code == 403
    assert login_portal(client, "kitchen", "admin@example.com", "AdminPass123").status_code == 403


def test_invalid_credentials_and_unauthenticated_and_wrong_role_endpoints(app, client):
    with app.app_context():
        create_user_record("cust2@example.com", "Pass12345", "Cust Two", Role.CUSTOMER)
        db.session.commit()

    # Invalid password
    bad = login_portal(client, "customer", "cust2@example.com", "WrongPass999")
    assert bad.status_code == 401

    # Unauthenticated requests return 401
    assert client.get("/api/customer/dashboard").status_code == 401
    assert client.get("/api/vendor/dashboard").status_code == 401
    assert client.get("/api/kitchen/dashboard").status_code == 401
    assert client.get("/api/admin/dashboard").status_code == 401

    # Customer token rejected on vendor, kitchen, admin routes with 403
    cust_login = login_portal(client, "customer", "cust2@example.com", "Pass12345")
    token = cust_login.get_json()["data"]["tokens"]["access_token"]

    assert client.get("/api/customer/dashboard", headers=auth_headers(token)).status_code == 200
    assert client.get("/api/vendor/dashboard", headers=auth_headers(token)).status_code == 403
    assert client.get("/api/kitchen/dashboard", headers=auth_headers(token)).status_code == 403
    assert client.get("/api/admin/dashboard", headers=auth_headers(token)).status_code == 403


def test_expired_and_logged_out_tokens_are_rejected(app, client):
    with app.app_context():
        user = create_user_record("cust3@example.com", "Pass12345", "Cust Three", Role.CUSTOMER)
        db.session.commit()
        user_id = user.id

    # Expired token
    expired_token = jwt.encode(
        {
            "sub": str(user_id),
            "role": Role.CUSTOMER,
            "portal": Portal.CUSTOMER,
            "token_type": "access",
            "jti": "expiredjti123",
            "exp": 1,
        },
        app.config["JWT_SECRET_KEY"],
        algorithm="HS256",
    )
    assert client.get("/api/customer/dashboard", headers=auth_headers(expired_token)).status_code == 401

    # Tampered role in JWT payload even with valid signature must fail
    tampered = jwt.encode(
        {
            "sub": str(user_id),
            "role": Role.ADMIN,
            "portal": Portal.ADMIN,
            "token_type": "access",
            "jti": "tamperedjti123",
            "exp": 9999999999,
        },
        app.config["JWT_SECRET_KEY"],
        algorithm="HS256",
    )
    assert client.get("/api/admin/dashboard", headers=auth_headers(tampered)).status_code == 403

    # Logout revokes access token
    login_resp = login_portal(client, "customer", "cust3@example.com", "Pass12345")
    tokens = login_resp.get_json()["data"]["tokens"]
    access = tokens["access_token"]
    refresh = tokens["refresh_token"]

    assert client.post(
        "/api/auth/logout",
        headers=auth_headers(access),
        json={"refresh_token": refresh},
    ).status_code == 200

    assert client.get("/api/customer/dashboard", headers=auth_headers(access)).status_code == 401
    assert client.post("/api/auth/refresh", json={"refresh_token": refresh}).status_code == 401


def test_create_admin_cli_and_auth_rate_limiting(app, client):
    runner = app.test_cli_runner()

    # Weak password rejected
    weak_res = runner.invoke(
        args=["create-admin", "--email", "rootadmin@example.com", "--full-name", "Root Admin", "--password", "weak"],
    )
    assert weak_res.exit_code != 0

    # Valid admin creation succeeds and can log in ONLY via /api/auth/admin/login
    ok_res = runner.invoke(
        args=["create-admin", "--email", "rootadmin@example.com", "--full-name", "Root Admin", "--password", "StrongAdmin123"],
    )
    assert ok_res.exit_code == 0
    assert login_portal(client, "admin", "rootadmin@example.com", "StrongAdmin123").status_code == 200
    assert login_portal(client, "customer", "rootadmin@example.com", "StrongAdmin123").status_code == 403

    # Rate limiter blocks excessive login attempts with HTTP 429
    app.config["AUTH_RATE_LIMIT_MAX_ATTEMPTS"] = 3
    for _ in range(3):
        login_portal(client, "admin", "rootadmin@example.com", "WrongPass999")
    throttled = login_portal(client, "admin", "rootadmin@example.com", "WrongPass999")
    assert throttled.status_code == 429

