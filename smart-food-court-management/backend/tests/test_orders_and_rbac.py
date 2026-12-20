from tests.conftest import auth_headers


def test_cart_and_multi_vendor_checkout_with_idempotency_and_immutable_price(client):
    cust_hdrs = auth_headers(client, "cust1@test.com", "Cust@123")
    menu_items = client.get("/api/menu").get_json()["data"]
    by_name = {m["name"]: m for m in menu_items}

    # Add items from 3 different vendors: 150 + 100 + 50 = 300
    r1 = client.post("/api/cart", headers=cust_hdrs, json={"menu_item_id": by_name["Pizza"]["id"], "quantity": 1})
    assert r1.status_code == 201
    r2 = client.post("/api/cart", headers=cust_hdrs, json={"menu_item_id": by_name["Burger"]["id"], "quantity": 1})
    assert r2.status_code == 201
    r3 = client.post("/api/cart", headers=cust_hdrs, json={"menu_item_id": by_name["Juice"]["id"], "quantity": 1})
    assert r3.status_code == 201

    cart = client.get("/api/cart", headers=cust_hdrs).get_json()["data"]
    assert cart["vendor_count"] == 3
    assert cart["subtotal"] == 300.0
    assert cart["tax_amount"] == 15.0
    assert cart["grand_total"] == 315.0

    # Update quantity & remove test
    burger_ci = next(i for i in cart["items"] if i["item_name"] == "Burger")
    upd = client.put(f"/api/cart/{burger_ci['id']}", headers=cust_hdrs, json={"quantity": 2})
    assert upd.get_json()["data"]["subtotal"] == 400.0
    # Revert back to 1
    client.put(f"/api/cart/{burger_ci['id']}", headers=cust_hdrs, json={"quantity": 1})

    # Checkout with idempotency key
    idem_headers = {**cust_hdrs, "Idempotency-Key": "checkout-key-001"}
    order_resp = client.post("/api/orders", headers=idem_headers, json={"payment_method": "DEMO_ONLINE"})
    assert order_resp.status_code == 201
    order = order_resp.get_json()["data"]
    assert order["total_amount"] == 300.0
    assert order["grand_total"] == 315.0
    assert order["payment_status"] == "SUCCESS"
    assert len(order["vendor_orders"]) == 3

    # Duplicate request with same Idempotency-Key returns same order without duplicating
    replay_resp = client.post("/api/orders", headers=idem_headers, json={"payment_method": "DEMO_ONLINE"})
    assert replay_resp.status_code == 200
    assert replay_resp.get_json()["data"]["id"] == order["id"]
    assert replay_resp.get_json()["data"]["idempotent_replay"] is True

    # Cart was cleared
    assert client.get("/api/cart", headers=cust_hdrs).get_json()["data"]["total_items"] == 0

    # Mutate menu price after purchase -> order item snapshot remains ₹150.00!
    pizza_hdrs = auth_headers(client, "pizza@test.com", "Vend@123")
    client.put(f"/api/menu/{by_name['Pizza']['id']}", headers=pizza_hdrs, json={"price": 999.00})
    fetched_order = client.get(f"/api/orders/{order['id']}", headers=cust_hdrs).get_json()["data"]
    pizza_vo = next(vo for vo in fetched_order["vendor_orders"] if vo["vendor_name"] == "Pizza Corner")
    assert pizza_vo["items"][0]["unit_price"] == 150.0


def test_payment_simulation_cash_and_failed(client):
    cust_hdrs = auth_headers(client, "cust1@test.com", "Cust@123")
    pizza_item = next(m for m in client.get("/api/menu").get_json()["data"] if m["name"] == "Pizza")

    # Failed demo online payment simulation
    fail_resp = client.post(
        "/api/orders",
        headers={**cust_hdrs, "Idempotency-Key": "fail-key-1"},
        json={
            "payment_method": "DEMO_ONLINE",
            "simulate_payment_outcome": "FAILED",
            "items": [{"menu_item_id": pizza_item["id"], "quantity": 1}],
        },
    )
    assert fail_resp.status_code == 402
    assert fail_resp.get_json()["errors"]["order"]["payment_status"] == "FAILED"

    # Cash on pickup -> PENDING -> becomes SUCCESS when vendor completes
    cash_resp = client.post(
        "/api/orders",
        headers={**cust_hdrs, "Idempotency-Key": "cash-key-1"},
        json={
            "payment_method": "CASH_ON_PICKUP",
            "items": [{"menu_item_id": pizza_item["id"], "quantity": 1}],
        },
    )
    assert cash_resp.status_code == 201
    cash_order = cash_resp.get_json()["data"]
    assert cash_order["payment_status"] == "PENDING"
    vo_id = cash_order["vendor_orders"][0]["id"]

    pizza_hdrs = auth_headers(client, "pizza@test.com", "Vend@123")
    for status in ("ACCEPTED", "PREPARING", "READY", "COMPLETED"):
        st_resp = client.put(f"/api/orders/{vo_id}/status", headers=pizza_hdrs, json={"status": status})
        assert st_resp.status_code == 200

    updated = client.get(f"/api/orders/{cash_order['id']}", headers=cust_hdrs).get_json()["data"]
    assert updated["overall_status"] == "COMPLETED"
    assert updated["payment_status"] == "SUCCESS"


def test_order_status_history_and_kitchen_workflow(client):
    cust_hdrs = auth_headers(client, "cust1@test.com", "Cust@123")
    pizza_item = next(m for m in client.get("/api/menu").get_json()["data"] if m["name"] == "Pizza")

    order = client.post(
        "/api/orders",
        headers=cust_hdrs,
        json={"payment_method": "DEMO_ONLINE", "items": [{"menu_item_id": pizza_item["id"], "quantity": 1}]},
    ).get_json()["data"]
    vo_id = order["vendor_orders"][0]["id"]

    # Kitchen staff claims and transitions PREPARING -> READY
    kitchen_hdrs = auth_headers(client, "kitchen@test.com", "Kitch@123")
    claim = client.put(f"/api/kitchen/orders/{vo_id}/claim", headers=kitchen_hdrs)
    assert claim.status_code == 200
    assert claim.get_json()["data"]["status"] == "ACCEPTED"

    prep = client.put(f"/api/kitchen/orders/{vo_id}/status", headers=kitchen_hdrs, json={"status": "PREPARING"})
    assert prep.status_code == 200
    ready = client.put(f"/api/kitchen/orders/{vo_id}/status", headers=kitchen_hdrs, json={"status": "READY"})
    assert ready.status_code == 200
    assert len(ready.get_json()["data"]["status_history"]) >= 4


def test_vendor_isolation_and_unauthorized_access_and_api_errors(client):
    pizza_hdrs = auth_headers(client, "pizza@test.com", "Vend@123")
    burger_hdrs = auth_headers(client, "burger@test.com", "Vend@123")
    cust1_hdrs = auth_headers(client, "cust1@test.com", "Cust@123")
    cust2_hdrs = auth_headers(client, "cust2@test.com", "Cust@123")

    menu = client.get("/api/menu").get_json()["data"]
    burger_item = next(m for m in menu if m["name"] == "Burger")

    # Vendor A (Pizza) cannot modify or delete Vendor B's (Burger) menu item
    assert client.put(f"/api/menu/{burger_item['id']}", headers=pizza_hdrs, json={"price": 1}).status_code == 403
    assert client.delete(f"/api/menu/{burger_item['id']}", headers=pizza_hdrs).status_code == 403

    # Cust1 places order for Burger
    order = client.post(
        "/api/orders",
        headers=cust1_hdrs,
        json={"payment_method": "DEMO_ONLINE", "items": [{"menu_item_id": burger_item["id"], "quantity": 1}]},
    ).get_json()["data"]
    vo_id = order["vendor_orders"][0]["id"]

    # Pizza vendor cannot change Burger's order status, nor see it in vendor/orders
    assert client.put(f"/api/orders/{vo_id}/status", headers=pizza_hdrs, json={"status": "ACCEPTED"}).status_code == 403
    pizza_orders = client.get("/api/vendor/orders", headers=pizza_hdrs).get_json()["data"]
    assert all(vo["id"] != vo_id for vo in pizza_orders)

    # Burger vendor sees it
    burger_orders = client.get("/api/vendor/orders", headers=burger_hdrs).get_json()["data"]
    assert any(vo["id"] == vo_id for vo in burger_orders)

    # Cust2 cannot view Cust1's order or invoice
    assert client.get(f"/api/orders/{order['id']}", headers=cust2_hdrs).status_code == 403
    assert client.get(f"/api/orders/{order['id']}/invoice", headers=cust2_hdrs).status_code == 403

    # Unauthenticated & role-forbidden checks
    assert client.get("/api/admin/dashboard").status_code == 401
    assert client.get("/api/admin/dashboard", headers=cust1_hdrs).status_code == 403
    assert client.get("/api/kitchen/orders", headers=cust1_hdrs).status_code == 403
    assert client.get("/api/vendor/dashboard", headers=cust1_hdrs).status_code == 403

    # API error handling (400 & 404)
    assert client.post("/api/auth/login", json={"email": "onlyemail@test.com"}).status_code == 400
    assert client.get("/api/vendors/99999").status_code == 404
    assert client.get("/api/menu/99999").status_code == 404
