import os
import sys
import pytest

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app import create_app
from app.extensions import db
from app.models import (
    Cart,
    Category,
    CustomerProfile,
    KitchenStaff,
    MenuItem,
    User,
    Vendor,
    VendorUser,
)


@pytest.fixture()
def app():
    application = create_app("testing")
    with application.app_context():
        db.create_all()
        _seed_test_fixtures()
        yield application
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def _seed_test_fixtures():
    admin = User(email="admin@test.com", full_name="Admin User", role="ADMIN")
    admin.set_password("Admin@123")

    cust1 = User(email="cust1@test.com", full_name="Customer One", role="CUSTOMER")
    cust1.set_password("Cust@123")

    cust2 = User(email="cust2@test.com", full_name="Customer Two", role="CUSTOMER")
    cust2.set_password("Cust@123")

    v1_user = User(email="pizza@test.com", full_name="Pizza Owner", role="VENDOR")
    v1_user.set_password("Vend@123")

    v2_user = User(email="burger@test.com", full_name="Burger Owner", role="VENDOR")
    v2_user.set_password("Vend@123")

    v3_user = User(email="juice@test.com", full_name="Juice Owner", role="VENDOR")
    v3_user.set_password("Vend@123")

    kitchen_user = User(email="kitchen@test.com", full_name="Kitchen Chef", role="KITCHEN_STAFF")
    kitchen_user.set_password("Kitch@123")

    db.session.add_all([admin, cust1, cust2, v1_user, v2_user, v3_user, kitchen_user])
    db.session.flush()

    db.session.add_all([
        CustomerProfile(user_id=cust1.id),
        CustomerProfile(user_id=cust2.id),
        Cart(user_id=cust1.id),
        Cart(user_id=cust2.id),
    ])

    v1 = Vendor(name="Pizza Corner", slug="pizza-corner", stall_number="S1", approval_status="APPROVED", is_open=True)
    v2 = Vendor(name="Burger House", slug="burger-house", stall_number="S2", approval_status="APPROVED", is_open=True)
    v3 = Vendor(name="Juice World", slug="juice-world", stall_number="S3", approval_status="APPROVED", is_open=True)
    db.session.add_all([v1, v2, v3])
    db.session.flush()

    db.session.add_all([
        VendorUser(vendor_id=v1.id, user_id=v1_user.id),
        VendorUser(vendor_id=v2.id, user_id=v2_user.id),
        VendorUser(vendor_id=v3.id, user_id=v3_user.id),
        KitchenStaff(user_id=kitchen_user.id, vendor_id=None, station_name="Central Line"),
    ])

    cat1 = Category(name="Pizza", slug="pizza")
    cat2 = Category(name="Burgers", slug="burgers")
    cat3 = Category(name="Juices", slug="juices")
    db.session.add_all([cat1, cat2, cat3])
    db.session.flush()

    m1 = MenuItem(vendor_id=v1.id, category_id=cat1.id, name="Pizza", price=150.00, is_available=True)
    m2 = MenuItem(vendor_id=v2.id, category_id=cat2.id, name="Burger", price=100.00, is_available=True)
    m3 = MenuItem(vendor_id=v3.id, category_id=cat3.id, name="Juice", price=50.00, is_available=True)
    db.session.add_all([m1, m2, m3])
    db.session.commit()


def auth_headers(client, email, password):
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    token = resp.get_json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}
