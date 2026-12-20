import pytest

from app import create_app
from app.extensions import db
from app.models import (
    Category,
    CustomerProfile,
    MenuItem,
    Role,
    User,
    Vendor,
    VendorApprovalStatus,
    VendorUser,
)
from app.utils.rate_limiter import rate_limiter


@pytest.fixture
def app(tmp_path):
    rate_limiter.reset()
    application = create_app("testing")
    application.config["LOCAL_UPLOAD_DIR"] = str(tmp_path / "uploads")
    with application.app_context():
        db.create_all()
        yield application
        db.session.remove()
        db.drop_all()


@pytest.fixture
def client(app):
    return app.test_client()


def create_user_record(email: str, password: str, full_name: str, role: str, is_active: bool = True) -> User:
    user = User(email=email, full_name=full_name, role=role, is_active=is_active)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()
    if role == Role.CUSTOMER:
        db.session.add(CustomerProfile(user_id=user.id))
    return user


def create_approved_vendor(
    stall_name: str,
    owner_email: str,
    password: str = "VendorPass123",
    is_open: bool = True,
) -> tuple[Vendor, User]:
    owner = create_user_record(owner_email, password, f"{stall_name} Owner", Role.VENDOR, is_active=True)
    slug = stall_name.lower().replace(" ", "-")
    vendor = Vendor(
        stall_name=stall_name,
        slug=slug,
        stall_number="A-01",
        cuisine_type="Multi",
        contact_email=owner_email,
        approval_status=VendorApprovalStatus.APPROVED,
        is_open=is_open,
    )
    db.session.add(vendor)
    db.session.flush()
    db.session.add(VendorUser(user_id=owner.id, vendor_id=vendor.id, is_owner=True))
    db.session.commit()
    return vendor, owner


def login_portal(client, portal: str, email: str, password: str):
    return client.post(
        f"/api/auth/{portal}/login",
        json={"email": email, "password": password},
    )


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}
