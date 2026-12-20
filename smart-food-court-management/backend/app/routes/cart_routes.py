from collections import defaultdict
from flask import Blueprint, current_app, g, request
from app.extensions import db
from app.middleware.auth import require_roles
from app.models.cart import Cart, CartItem
from app.models.menu import MenuItem
from app.utils.responses import error_response, success_response
from app.utils.validators import parse_positive_int

cart_bp = Blueprint("cart", __name__, url_prefix="/api/cart")


def _get_or_create_cart(user_id: int) -> Cart:
    cart = Cart.query.filter_by(user_id=user_id).first()
    if not cart:
        cart = Cart(user_id=user_id)
        db.session.add(cart)
        db.session.commit()
    return cart


def _serialize_cart(cart: Cart) -> dict:
    items = [ci.to_dict() for ci in cart.items]
    vendor_groups_map = defaultdict(lambda: {"vendor_id": None, "vendor_name": "", "vendor_stall": "", "subtotal": 0.0, "items": []})

    subtotal = 0.0
    total_items = 0
    for item in items:
        vid = item["vendor_id"]
        grp = vendor_groups_map[vid]
        grp["vendor_id"] = vid
        grp["vendor_name"] = item["vendor_name"]
        grp["vendor_stall"] = item["vendor_stall"]
        grp["items"].append(item)
        grp["subtotal"] = round(grp["subtotal"] + item["line_total"], 2)
        subtotal = round(subtotal + item["line_total"], 2)
        total_items += item["quantity"]

    tax_rate = float(current_app.config.get("TAX_RATE", 0.05))
    tax_amount = round(subtotal * tax_rate, 2)
    grand_total = round(subtotal + tax_amount, 2)

    return {
        "cart_id": cart.id,
        "items": items,
        "vendor_groups": list(vendor_groups_map.values()),
        "vendor_count": len(vendor_groups_map),
        "total_items": total_items,
        "subtotal": subtotal,
        "tax_rate": tax_rate,
        "tax_amount": tax_amount,
        "grand_total": grand_total,
    }


@cart_bp.get("")
@require_roles("CUSTOMER")
def get_cart():
    cart = _get_or_create_cart(g.current_user.id)
    return success_response(_serialize_cart(cart), "Cart retrieved")


@cart_bp.post("")
@require_roles("CUSTOMER")
def add_to_cart():
    data = request.get_json(silent=True) or {}
    menu_item_id = data.get("menu_item_id")
    if not menu_item_id:
        return error_response("menu_item_id is required", 400)

    qty, err = parse_positive_int(data.get("quantity", 1), "quantity")
    if err:
        return error_response(err, 400)

    menu_item = MenuItem.query.get(menu_item_id)
    if not menu_item:
        return error_response("Menu item not found", 404)
    if not menu_item.is_available:
        return error_response(f"'{menu_item.name}' is currently unavailable", 400)
    if not menu_item.vendor or menu_item.vendor.approval_status != "APPROVED":
        return error_response("Vendor is not approved for ordering", 400)
    if not menu_item.vendor.is_open:
        return error_response(f"'{menu_item.vendor.name}' is currently closed", 400)

    cart = _get_or_create_cart(g.current_user.id)
    existing = CartItem.query.filter_by(cart_id=cart.id, menu_item_id=menu_item.id).first()
    if existing:
        existing.quantity += qty
        if data.get("notes") is not None:
            existing.notes = data.get("notes")
    else:
        existing = CartItem(
            cart_id=cart.id,
            menu_item_id=menu_item.id,
            vendor_id=menu_item.vendor_id,
            quantity=qty,
            notes=(data.get("notes") or "").strip() or None,
        )
        db.session.add(existing)

    db.session.commit()
    return success_response(_serialize_cart(cart), "Item added to cart", 201)


@cart_bp.put("/<int:cart_item_id>")
@require_roles("CUSTOMER")
def update_cart_item(cart_item_id: int):
    cart = _get_or_create_cart(g.current_user.id)
    cart_item = CartItem.query.filter_by(id=cart_item_id, cart_id=cart.id).first()
    if not cart_item:
        return error_response("Cart item not found", 404)

    data = request.get_json(silent=True) or {}
    if "quantity" in data:
        try:
            qty = int(data["quantity"])
        except (TypeError, ValueError):
            return error_response("quantity must be an integer", 400)
        if qty <= 0:
            db.session.delete(cart_item)
            db.session.commit()
            return success_response(_serialize_cart(cart), "Item removed from cart")
        cart_item.quantity = qty

    if "notes" in data:
        cart_item.notes = (data.get("notes") or "").strip() or None

    db.session.commit()
    return success_response(_serialize_cart(cart), "Cart updated")


@cart_bp.delete("/<int:cart_item_id>")
@require_roles("CUSTOMER")
def remove_cart_item(cart_item_id: int):
    cart = _get_or_create_cart(g.current_user.id)
    cart_item = CartItem.query.filter_by(id=cart_item_id, cart_id=cart.id).first()
    if not cart_item:
        return error_response("Cart item not found", 404)
    db.session.delete(cart_item)
    db.session.commit()
    return success_response(_serialize_cart(cart), "Item removed from cart")


@cart_bp.delete("")
@require_roles("CUSTOMER")
def clear_cart():
    cart = _get_or_create_cart(g.current_user.id)
    CartItem.query.filter_by(cart_id=cart.id).delete()
    db.session.commit()
    return success_response(_serialize_cart(cart), "Cart cleared")
