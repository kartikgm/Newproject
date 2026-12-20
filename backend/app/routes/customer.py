from decimal import Decimal

from flask import Blueprint, g, request
from sqlalchemy import func
from sqlalchemy.orm import joinedload

from app.extensions import db
from app.middleware.auth import require_customer
from app.models import (
    Cart,
    CartItem,
    CustomerProfile,
    MenuItem,
    Notification,
    Order,
    OrderItem,
    OverallOrderStatus,
    Payment,
    PaymentMethod,
    PaymentStatus,
    Role,
    VendorApprovalStatus,
    VendorOrder,
    VendorOrderStatus,
)
from app.services.audit_service import record_audit
from app.services.order_service import (
    OrderError,
    create_order_from_cart,
    transition_vendor_order_status,
)
from app.services.payment_service import PaymentError, process_demo_payment
from app.utils.responses import error_response, paginated_response, success_response
from app.validators.common import (
    ValidationError,
    parse_pagination_args,
    require_json_body,
    validate_non_empty_string,
    validate_optional_phone,
    validate_optional_string,
    validate_positive_int,
)

customer_bp = Blueprint("customer", __name__, url_prefix="/api/customer")


def _get_or_create_cart(customer_id: int) -> Cart:
    cart = Cart.query.filter_by(customer_id=customer_id).first()
    if cart is None:
        cart = Cart(customer_id=customer_id)
        db.session.add(cart)
        db.session.flush()
    return cart


def _serialize_cart(cart: Cart) -> dict:
    items = (
        CartItem.query.options(joinedload(CartItem.menu_item), joinedload(CartItem.vendor))
        .filter_by(cart_id=cart.id)
        .order_by(CartItem.created_at.asc())
        .all()
    )
    serialized_items = [ci.to_dict() for ci in items]
    subtotal = sum(
        (Decimal(str(ci.menu_item.price)) * ci.quantity for ci in items if ci.menu_item),
        Decimal("0.00"),
    ).quantize(Decimal("0.01"))
    vendor_ids = {ci.vendor_id for ci in items}
    return {
        "cart_id": cart.id,
        "items": serialized_items,
        "item_count": sum(ci.quantity for ci in items),
        "vendor_count": len(vendor_ids),
        "subtotal": float(subtotal),
    }


@customer_bp.get("/dashboard")
@require_customer
def customer_dashboard():
    cid = g.current_user.id
    total_orders = Order.query.filter_by(customer_id=cid).count()
    active_orders = Order.query.filter(
        Order.customer_id == cid,
        Order.overall_status.notin_(
            [OverallOrderStatus.COMPLETED, OverallOrderStatus.CANCELLED, OverallOrderStatus.REJECTED]
        ),
    ).count()
    completed_orders = Order.query.filter_by(
        customer_id=cid, overall_status=OverallOrderStatus.COMPLETED
    ).count()
    total_spent = (
        db.session.query(func.coalesce(func.sum(Payment.amount), 0))
        .filter(Payment.customer_id == cid, Payment.status == PaymentStatus.SUCCESS)
        .scalar()
    )
    unread_notifications = Notification.query.filter_by(user_id=cid, is_read=False).count()

    recent_orders = (
        Order.query.options(joinedload(Order.vendor_orders).joinedload(VendorOrder.vendor))
        .filter_by(customer_id=cid)
        .order_by(Order.created_at.desc())
        .limit(5)
        .all()
    )

    return success_response(
        data={
            "stats": {
                "total_orders": total_orders,
                "active_orders": active_orders,
                "completed_orders": completed_orders,
                "total_spent": float(total_spent or 0),
                "unread_notifications": unread_notifications,
            },
            "recent_orders": [o.to_dict(include_details=True) for o in recent_orders],
        }
    )


@customer_bp.get("/profile")
@require_customer
def get_profile():
    user = g.current_user
    profile = user.customer_profile
    if profile is None:
        profile = CustomerProfile(user_id=user.id)
        db.session.add(profile)
        db.session.commit()
    return success_response(data={"user": user.to_safe_dict(), "profile": profile.to_dict()})


@customer_bp.put("/profile")
@require_customer
def update_profile():
    try:
        data = require_json_body(request)
        user = g.current_user
        if "full_name" in data:
            user.full_name = validate_non_empty_string(data.get("full_name"), "full_name", max_len=150)
        if "phone" in data:
            user.phone = validate_optional_phone(data.get("phone"))

        profile = user.customer_profile
        if profile is None:
            profile = CustomerProfile(user_id=user.id)
            db.session.add(profile)

        if "preferred_pickup_note" in data:
            profile.preferred_pickup_note = validate_optional_string(
                data.get("preferred_pickup_note"), "preferred_pickup_note", max_len=255
            )

        record_audit(
            action="CUSTOMER_PROFILE_UPDATED",
            resource_type="user",
            resource_id=user.id,
            actor_user_id=user.id,
            actor_role=Role.CUSTOMER,
        )
        db.session.commit()
        return success_response(
            data={"user": user.to_safe_dict(), "profile": profile.to_dict()},
            message="Profile updated.",
        )
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@customer_bp.get("/cart")
@require_customer
def get_cart():
    cart = _get_or_create_cart(g.current_user.id)
    db.session.commit()
    return success_response(data=_serialize_cart(cart))


@customer_bp.post("/cart/items")
@require_customer
def add_to_cart():
    try:
        data = require_json_body(request)
        menu_item_id = validate_positive_int(data.get("menu_item_id"), "menu_item_id", max_val=10_000_000)
        quantity = validate_positive_int(data.get("quantity", 1), "quantity", max_val=50)
        special_instructions = validate_optional_string(
            data.get("special_instructions"), "special_instructions", max_len=300
        )

        item = (
            MenuItem.query.options(joinedload(MenuItem.vendor))
            .filter_by(id=menu_item_id, is_deleted=False)
            .first()
        )
        if item is None or not item.is_available:
            return error_response("Menu item is unavailable.", 404, "ITEM_UNAVAILABLE")
        if item.vendor is None or item.vendor.approval_status != VendorApprovalStatus.APPROVED or not item.vendor.is_open:
            return error_response("This vendor stall is currently closed.", 409, "VENDOR_CLOSED")

        cart = _get_or_create_cart(g.current_user.id)
        existing = CartItem.query.filter_by(cart_id=cart.id, menu_item_id=item.id).first()
        if existing:
            new_qty = existing.quantity + quantity
            if new_qty > 50:
                return error_response("Maximum 50 units per menu item allowed in cart.", 400, "MAX_QTY_EXCEEDED")
            existing.quantity = new_qty
            if special_instructions is not None:
                existing.special_instructions = special_instructions
        else:
            ci = CartItem(
                cart_id=cart.id,
                menu_item_id=item.id,
                vendor_id=item.vendor_id,
                quantity=quantity,
                special_instructions=special_instructions,
            )
            db.session.add(ci)

        db.session.commit()
        return success_response(data=_serialize_cart(cart), message="Item added to cart.", status_code=201)
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@customer_bp.patch("/cart/items/<int:cart_item_id>")
@require_customer
def update_cart_item(cart_item_id: int):
    try:
        data = require_json_body(request)
        cart = _get_or_create_cart(g.current_user.id)
        ci = CartItem.query.filter_by(id=cart_item_id, cart_id=cart.id).first()
        if ci is None:
            return error_response("Cart item not found.", 404, "CART_ITEM_NOT_FOUND")

        if "quantity" in data:
            ci.quantity = validate_positive_int(data.get("quantity"), "quantity", max_val=50)
        if "special_instructions" in data:
            ci.special_instructions = validate_optional_string(
                data.get("special_instructions"), "special_instructions", max_len=300
            )
        db.session.commit()
        return success_response(data=_serialize_cart(cart), message="Cart updated.")
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@customer_bp.delete("/cart/items/<int:cart_item_id>")
@require_customer
def remove_cart_item(cart_item_id: int):
    cart = _get_or_create_cart(g.current_user.id)
    ci = CartItem.query.filter_by(id=cart_item_id, cart_id=cart.id).first()
    if ci is None:
        return error_response("Cart item not found.", 404, "CART_ITEM_NOT_FOUND")
    db.session.delete(ci)
    db.session.commit()
    return success_response(data=_serialize_cart(cart), message="Item removed from cart.")


@customer_bp.delete("/cart")
@require_customer
def clear_cart():
    cart = _get_or_create_cart(g.current_user.id)
    CartItem.query.filter_by(cart_id=cart.id).delete()
    db.session.commit()
    return success_response(data=_serialize_cart(cart), message="Cart cleared.")


@customer_bp.post("/orders")
@require_customer
def place_order():
    try:
        data = require_json_body(request)
        pickup_notes = validate_optional_string(data.get("pickup_notes"), "pickup_notes", max_len=500)
        idempotency_key = validate_optional_string(
            data.get("idempotency_key") or request.headers.get("Idempotency-Key"),
            "idempotency_key",
            max_len=100,
        )

        order, deduplicated = create_order_from_cart(
            customer_id=g.current_user.id,
            pickup_notes=pickup_notes,
            idempotency_key=idempotency_key,
        )
        msg = (
            "Existing order returned (idempotent submission)."
            if deduplicated
            else "Order placed! Pay via Demo Payment after the vendor accepts your order."
        )
        return success_response(
            data=order.to_dict(include_details=True),
            message=msg,
            status_code=200 if deduplicated else 201,
        )
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except (OrderError, PaymentError) as exc:
        return error_response(exc.message, exc.status_code, exc.code)


@customer_bp.post("/orders/<int:order_id>/vendor-orders/<int:vo_id>/demo-payment")
@require_customer
def customer_submit_demo_payment(order_id: int, vo_id: int):
    vo = (
        VendorOrder.query.join(Order, VendorOrder.order_id == Order.id)
        .options(
            joinedload(VendorOrder.order).joinedload(Order.payments),
            joinedload(VendorOrder.vendor),
        )
        .filter(
            VendorOrder.id == vo_id,
            VendorOrder.order_id == order_id,
            Order.customer_id == g.current_user.id,
        )
        .first()
    )
    if vo is None:
        return error_response("Vendor sub-order not found.", 404, "ORDER_NOT_FOUND")
    try:
        data = require_json_body(request)
        payment_method = str(data.get("payment_method", "")).strip().upper()
        simulate_outcome = str(data.get("simulate_outcome", "SUCCESS")).strip().upper()
        payment = process_demo_payment(
            vendor_order=vo,
            payment_method=payment_method,
            simulate_outcome=simulate_outcome,
            payload=data,
        )
        msg = (
            "Cash on Pickup selected (Demo). Vendor will mark paid on collection."
            if payment.payment_method == PaymentMethod.CASH_ON_PICKUP
            else "Demo payment successful! No real money was deducted."
        )
        return success_response(
            data={
                "payment": payment.to_dict(),
                "order": vo.order.to_dict(include_details=True),
            },
            message=msg,
        )
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except PaymentError as exc:
        db.session.rollback()
        return error_response(exc.message, exc.status_code, exc.code, exc.data)


@customer_bp.get("/orders")
@require_customer
def list_customer_orders():
    page, per_page = parse_pagination_args(request.args, default_per_page=10, max_per_page=50)
    status_filter = (request.args.get("status") or "").strip().upper()

    query = Order.query.options(
        joinedload(Order.vendor_orders).joinedload(VendorOrder.vendor),
        joinedload(Order.vendor_orders).joinedload(VendorOrder.items),
        joinedload(Order.payments),
    ).filter_by(customer_id=g.current_user.id)

    if status_filter:
        query = query.filter(Order.overall_status == status_filter)

    pagination = query.order_by(Order.created_at.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    return paginated_response(pagination.items, pagination, lambda o: o.to_dict(include_details=True))


@customer_bp.get("/orders/<int:order_id>")
@require_customer
def get_customer_order_detail(order_id: int):
    order = (
        Order.query.options(
            joinedload(Order.vendor_orders).joinedload(VendorOrder.vendor),
            joinedload(Order.vendor_orders).joinedload(VendorOrder.items),
            joinedload(Order.payments),
            joinedload(Order.status_history),
        )
        .filter_by(id=order_id, customer_id=g.current_user.id)
        .first()
    )
    if order is None:
        return error_response("Order not found.", 404, "ORDER_NOT_FOUND")
    return success_response(data=order.to_dict(include_details=True))


@customer_bp.post("/orders/<int:order_id>/vendor-orders/<int:vo_id>/cancel")
@require_customer
def cancel_customer_vendor_order(order_id: int, vo_id: int):
    vo = (
        VendorOrder.query.join(Order, VendorOrder.order_id == Order.id)
        .filter(VendorOrder.id == vo_id, VendorOrder.order_id == order_id, Order.customer_id == g.current_user.id)
        .first()
    )
    if vo is None:
        return error_response("Order item group not found.", 404, "ORDER_NOT_FOUND")
    try:
        transition_vendor_order_status(
            vendor_order=vo,
            new_status=VendorOrderStatus.CANCELLED,
            actor_user_id=g.current_user.id,
            actor_role=Role.CUSTOMER,
            notes="Cancelled by customer.",
        )
        return success_response(data=vo.order.to_dict(include_details=True), message="Sub-order cancelled.")
    except OrderError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


@customer_bp.post("/orders/<int:order_id>/vendor-orders/<int:vo_id>/complete-pickup")
@require_customer
def confirm_customer_pickup(order_id: int, vo_id: int):
    vo = (
        VendorOrder.query.join(Order, VendorOrder.order_id == Order.id)
        .filter(VendorOrder.id == vo_id, VendorOrder.order_id == order_id, Order.customer_id == g.current_user.id)
        .first()
    )
    if vo is None:
        return error_response("Order item group not found.", 404, "ORDER_NOT_FOUND")
    try:
        transition_vendor_order_status(
            vendor_order=vo,
            new_status=VendorOrderStatus.COMPLETED,
            actor_user_id=g.current_user.id,
            actor_role=Role.CUSTOMER,
            notes="Pickup confirmed by customer.",
        )
        return success_response(data=vo.order.to_dict(include_details=True), message="Pickup completed.")
    except OrderError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


@customer_bp.get("/payments")
@require_customer
def list_customer_payments():
    page, per_page = parse_pagination_args(request.args, default_per_page=15, max_per_page=50)
    pagination = (
        Payment.query.options(joinedload(Payment.order))
        .filter_by(customer_id=g.current_user.id)
        .order_by(Payment.created_at.desc())
        .paginate(page=page, per_page=per_page, error_out=False)
    )
    return paginated_response(pagination.items, pagination, lambda p: p.to_dict())
