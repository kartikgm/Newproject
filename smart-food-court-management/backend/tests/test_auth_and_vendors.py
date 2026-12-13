import io
from tests.conftest import auth_headers


def test_health_and_database_connection(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.get_json()
    assert body["success"] is True
    assert body["data"]["database"] == "connected"


def test_customer_registration_login_and_logout(client):
    # Register new customer
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "newcust@test.com",
            "password": "Password123",
            "full_name": "New Customer",
            "phone": "9999999999",
        },
    )
    assert reg.status_code == 201
    token = reg.get_json()["data"]["access_token"]
    assert reg.get_json()["data"]["role"] == "CUSTOMER"

    # Duplicate email fails
    dup = client.post(
        "/api/auth/register",
        json={
            "email": "newcust@test.com",
            "password": "Password123",
            "full_name": "Duplicate",
        },
    )
    assert dup.status_code == 409

    # Self-registration as ADMIN forbidden
    admin_reg = client.post(
        "/api/auth/register",
        json={
            "email": "hacker@test.com",
            "password": "Password123",
            "full_name": "Hacker",
            "role": "ADMIN",
        },
    )
    assert admin_reg.status_code == 403

    # Profile fetch works with token
    headers = {"Authorization": f"Bearer {token}"}
    prof = client.get("/api/auth/profile", headers=headers)
    assert prof.status_code == 200

    # Logout revokes existing token via token_version
    out = client.post("/api/auth/logout", headers=headers)
    assert out.status_code == 200

    prof_after = client.get("/api/auth/profile", headers=headers)
    assert prof_after.status_code == 401


def test_vendor_registration_and_admin_approval(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "chaat@test.com",
            "password": "Vendor@123",
            "full_name": "Chaat Owner",
            "role": "VENDOR",
            "vendor_name": "Bombay Chaat",
            "stall_number": "S99",
            "cuisine_type": "Street Food",
        },
    )
    assert reg.status_code == 201
    vendor_id = reg.get_json()["data"]["vendor"]["id"]
    assert reg.get_json()["data"]["vendor"]["approval_status"] == "PENDING"

    # Pending vendor is not listed publicly
    pub_list = client.get("/api/vendors").get_json()["data"]
    assert all(v["id"] != vendor_id for v in pub_list)

    # Admin approves vendor
    admin_hdrs = auth_headers(client, "admin@test.com", "Admin@123")
    approve = client.put(
        f"/api/admin/vendors/{vendor_id}/approve",
        headers=admin_hdrs,
        json={"approval_status": "APPROVED"},
    )
    assert approve.status_code == 200
    assert approve.get_json()["data"]["approval_status"] == "APPROVED"

    # Now listed publicly & audit log created
    pub_list_after = client.get("/api/vendors").get_json()["data"]
    assert any(v["id"] == vendor_id for v in pub_list_after)
    logs = client.get("/api/admin/audit-logs", headers=admin_hdrs).get_json()["data"]
    assert any(l["action"] == "VENDOR_APPROVED" for l in logs)


def test_food_creation_image_upload_and_availability(client):
    pizza_hdrs = auth_headers(client, "pizza@test.com", "Vend@123")
    cats = client.get("/api/categories").get_json()["data"]
    cat_id = cats[0]["id"]

    # Upload image simulation
    img_resp = client.post(
        "/api/menu/upload-image",
        headers=pizza_hdrs,
        data={"image": (io.BytesIO(b"fake-png-bytes"), "pizza.png")},
        content_type="multipart/form-data",
    )
    assert img_resp.status_code == 201
    img_url = img_resp.get_json()["data"]["image_url"]

    # Create menu item
    create_resp = client.post(
        "/api/menu",
        headers=pizza_hdrs,
        json={
            "name": "Truffle Mushroom Pizza",
            "category_id": cat_id,
            "price": 320,
            "image_url": img_url,
            "is_veg": True,
            "is_available": True,
        },
    )
    assert create_resp.status_code == 201
    item_id = create_resp.get_json()["data"]["id"]

    # Toggle availability to False
    toggle = client.put(f"/api/menu/{item_id}", headers=pizza_hdrs, json={"is_available": False})
    assert toggle.status_code == 200
    assert toggle.get_json()["data"]["is_available"] is False

    # Customer cannot add unavailable item to cart
    cust_hdrs = auth_headers(client, "cust1@test.com", "Cust@123")
    add_cart = client.post("/api/cart", headers=cust_hdrs, json={"menu_item_id": item_id, "quantity": 1})
    assert add_cart.status_code == 400
    assert "unavailable" in add_cart.get_json()["message"].lower()
