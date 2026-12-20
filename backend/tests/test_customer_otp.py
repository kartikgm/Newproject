from datetime import timedelta
from unittest.mock import patch

from app.extensions import db
from app.models import CustomerOTP, Portal, Role, utcnow
from tests.conftest import (
    auth_headers,
    create_approved_vendor,
    create_kitchen_staff_record,
    create_user_record,
)


def test_customer_email_otp_login_success_and_single_use(app, client):
    with app.app_context():
        create_user_record("otp_cust@example.com", "Pass12345", "OTP Customer", Role.CUSTOMER)
        db.session.commit()

    captured = {}

    def fake_send(recipient, otp_code, expiry_minutes=5):
        captured["recipient"] = recipient
        captured["otp"] = otp_code

    with patch("app.services.otp_service.send_otp_email", side_effect=fake_send):
        req_resp = client.post("/api/auth/customer/otp/request", json={"email": "otp_cust@example.com"})

    assert req_resp.status_code == 200
    body = req_resp.get_json()
    assert "otp" not in str(body).lower() or "verification code" in body["message"].lower()
    assert len(captured["otp"]) == 6
    assert captured["otp"].isdigit()

    # Verify DB stored hash, NOT plaintext OTP
    with app.app_context():
        otp_row = CustomerOTP.query.filter_by(email="otp_cust@example.com").first()
        assert otp_row is not None
        assert otp_row.otp_hash != captured["otp"]

    # Verify OTP succeeds and issues CUSTOMER token
    ver_resp = client.post(
        "/api/auth/customer/otp/verify",
        json={"email": "otp_cust@example.com", "otp": captured["otp"]},
    )
    assert ver_resp.status_code == 200
    ver_data = ver_resp.get_json()["data"]
    assert ver_data["user"]["role"] == Role.CUSTOMER
    assert ver_data["tokens"]["portal"] == Portal.CUSTOMER

    token = ver_data["tokens"]["access_token"]
    assert client.get("/api/customer/dashboard", headers=auth_headers(token)).status_code == 200
    assert client.get("/api/vendor/dashboard", headers=auth_headers(token)).status_code == 403
    assert client.get("/api/kitchen/dashboard", headers=auth_headers(token)).status_code == 403
    assert client.get("/api/admin/dashboard", headers=auth_headers(token)).status_code == 403

    # Used OTP cannot be reused
    reuse_resp = client.post(
        "/api/auth/customer/otp/verify",
        json={"email": "otp_cust@example.com", "otp": captured["otp"]},
    )
    assert reuse_resp.status_code == 401


def test_otp_expired_incorrect_cooldown_and_max_attempts(app, client):
    with app.app_context():
        user = create_user_record("otp_sec@example.com", "Pass12345", "OTP Sec", Role.CUSTOMER)
        db.session.commit()
        uid = user.id

    sent_codes = []

    def fake_send(recipient, otp_code, expiry_minutes=5):
        sent_codes.append(otp_code)

    with patch("app.services.otp_service.send_otp_email", side_effect=fake_send):
        r1 = client.post("/api/auth/customer/otp/request", json={"email": "otp_sec@example.com"})
        assert r1.status_code == 200

        # Resend within 60s cooldown must be blocked with 429
        r2 = client.post("/api/auth/customer/otp/request", json={"email": "otp_sec@example.com"})
        assert r2.status_code == 429
        assert r2.get_json()["error"]["code"] == "OTP_COOLDOWN"

    # Wrong OTP fails
    wrong = client.post(
        "/api/auth/customer/otp/verify",
        json={"email": "otp_sec@example.com", "otp": "000000" if sent_codes[0] != "000000" else "999999"},
    )
    assert wrong.status_code == 401

    # Exceed max attempts (default 5: 1 above + 4 more)
    for _ in range(4):
        resp = client.post(
            "/api/auth/customer/otp/verify",
            json={"email": "otp_sec@example.com", "otp": "123456" if sent_codes[0] != "123456" else "654321"},
        )
    assert resp.status_code == 429

    # Even the real OTP is now invalidated after max attempts
    assert (
        client.post(
            "/api/auth/customer/otp/verify",
            json={"email": "otp_sec@example.com", "otp": sent_codes[0]},
        ).status_code
        == 401
    )

    # Bypass cooldown timestamp in DB, issue new OTP, then expire it
    with app.app_context():
        CustomerOTP.query.filter_by(user_id=uid).update({"created_at": utcnow() - timedelta(minutes=2)})
        db.session.commit()

    with patch("app.services.otp_service.send_otp_email", side_effect=fake_send):
        r3 = client.post("/api/auth/customer/otp/request", json={"email": "otp_sec@example.com"})
        assert r3.status_code == 200

    with app.app_context():
        latest = CustomerOTP.query.filter_by(user_id=uid, invalidated_at=None, consumed_at=None).first()
        latest.expires_at = utcnow() - timedelta(seconds=10)
        db.session.commit()

    exp_resp = client.post(
        "/api/auth/customer/otp/verify",
        json={"email": "otp_sec@example.com", "otp": sent_codes[-1]},
    )
    assert exp_resp.status_code == 401
    assert exp_resp.get_json()["error"]["code"] == "OTP_EXPIRED"


def test_customer_otp_never_authenticates_non_customers_and_prevents_enumeration(app, client):
    with app.app_context():
        create_user_record("admin_no_otp@example.com", "AdminPass123", "Admin", Role.ADMIN)
        v, _ = create_approved_vendor("No OTP Stall", "vendor_no_otp@example.com")
        create_kitchen_staff_record(v, "kitchen_no_otp@example.com", "KS-99")
        db.session.commit()

    called = {"count": 0}

    def should_not_send(*args, **kwargs):
        called["count"] += 1

    with patch("app.services.otp_service.send_otp_email", side_effect=should_not_send):
        # Unknown email, Admin, Vendor, Kitchen all return generic 200 without sending OTP
        for em in [
            "unknown_person@example.com",
            "admin_no_otp@example.com",
            "vendor_no_otp@example.com",
            "kitchen_no_otp@example.com",
        ]:
            resp = client.post("/api/auth/customer/otp/request", json={"email": em})
            assert resp.status_code == 200

    assert called["count"] == 0

    # Attempting OTP verify for Admin/Vendor/Kitchen fails with 403
    for em in ["admin_no_otp@example.com", "vendor_no_otp@example.com", "kitchen_no_otp@example.com"]:
        v_resp = client.post("/api/auth/customer/otp/verify", json={"email": em, "otp": "123456"})
        assert v_resp.status_code == 403
