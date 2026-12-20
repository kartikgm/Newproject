from flask import Blueprint, g, request
from app.middleware.auth import login_required, require_roles
from app.models.order import Order, VendorOrder
from app.services.order_service import (
    OrderServiceError,
    place_multi_vendor_order,
    transition_vendor_order_status,
)
from app.utils.responses import error_response, success_response

order_bp = Blueprint("orders", __name__, url_prefix="/api/orders")


@order_bp.post("")
@require_roles("CUSTOMER")
def create_order():
    data = request.get_json(silent=True) or {}
    idempotency_key = (
        request.headers.get("Idempotency-Key") or data.get("idempotency_key") or ""
    ).strip() or None

    payment_method = (data.get("payment_method") or "DEMO_ONLINE").strip().upper()
    customer_notes = (data.get("customer_notes") or "").strip() or None
    explicit_items = data.get("items")
    simulate_outcome = (data.get("simulate_payment_outcome") or "SUCCESS").strip().upper()

    try:
        order, is_replay = place_multi_vendor_order(
            customer_user=g.current_user,
            payment_method=payment_method,
            customer_notes=customer_notes,
            idempotency_key=idempotency_key,
            explicit_items=explicit_items,
            simulate_payment_outcome=simulate_outcome,
        )
    except OrderServiceError as exc:
        return error_response(exc.message, exc.status_code, exc.data)

    payload = order.to_dict(include_children=True)
    payload["idempotent_replay"] = is_replay
    status_code = 200 if is_replay else 201
    msg = (
        "Duplicate checkout prevented (idempotent replay)"
        if is_replay
        else "Multi-vendor order placed successfully"
    )
    return success_response(payload, msg, status_code)


@order_bp.get("")
@login_required
def list_orders():
    user = g.current_user
    status_filter = (request.args.get("status") or "").strip().upper()

    if user.role == "CUSTOMER":
        query = Order.query.filter_by(customer_id=user.id)
        if status_filter:
            query = query.filter(Order.overall_status == status_filter)
        orders = query.order_by(Order.created_at.desc()).all()
        return success_response([o.to_dict(include_children=True) for o in orders], "Orders retrieved")

    if user.role == "ADMIN":
        query = Order.query
        if status_filter:
            query = query.filter(Order.overall_status == status_filter)
        orders = query.order_by(Order.created_at.desc()).all()
        return success_response([o.to_dict(include_children=True) for o in orders], "All orders retrieved")

    if user.role == "VENDOR":
        if not user.vendor_link:
            return error_response("Vendor profile not linked", 403)
        query = VendorOrder.query.filter_by(vendor_id=user.vendor_link.vendor_id)
        if status_filter:
            query = query.filter(VendorOrder.status == status_filter)
        vos = query.order_by(VendorOrder.created_at.desc()).all()
        return success_response([vo.to_dict() for vo in vos], "Vendor orders retrieved")

    if user.role == "KITCHEN_STAFF":
        staff = user.kitchen_profile
        query = VendorOrder.query
        if staff and staff.vendor_id is not None:
            query = query.filter_by(vendor_id=staff.vendor_id)
        if status_filter:
            query = query.filter(VendorOrder.status == status_filter)
        vos = query.order_by(VendorOrder.created_at.desc()).all()
        return success_response([vo.to_dict() for vo in vos], "Kitchen orders retrieved")

    return error_response("Forbidden", 403)


@order_bp.get("/<int:order_id>")
@login_required
def get_order_detail(order_id: int):
    user = g.current_user
    order = Order.query.get(order_id)
    if not order:
        return error_response("Order not found", 404)

    if user.role == "CUSTOMER" and order.customer_id != user.id:
        return error_response("Forbidden: you do not own this order", 403)
    if user.role == "VENDOR":
        vid = user.vendor_link.vendor_id if user.vendor_link else None
        if not any(vo.vendor_id == vid for vo in order.vendor_orders):
            return error_response("Forbidden: order does not belong to your vendor", 403)
        data = order.to_dict(include_children=False)
        data["vendor_orders"] = [vo.to_dict() for vo in order.vendor_orders if vo.vendor_id == vid]
        return success_response(data, "Order details retrieved")
    if user.role not in ("CUSTOMER", "ADMIN"):
        return error_response("Forbidden", 403)

    return success_response(order.to_dict(include_children=True), "Order details retrieved")


@order_bp.get("/<int:order_id>/invoice")
@login_required
def get_order_invoice(order_id: int):
    user = g.current_user
    order = Order.query.get(order_id)
    if not order:
        return error_response("Order not found", 404)

    if user.role == "CUSTOMER" and order.customer_id != user.id:
        return error_response("Forbidden: you do not own this order", 403)
    if user.role not in ("CUSTOMER", "ADMIN"):
        return error_response("Forbidden", 403)

    invoice = {
        "invoice_number": f"INV-{order.order_number}",
        "order_number": order.order_number,
        "issued_at": order.created_at.isoformat() if order.created_at else None,
        "customer": {
            "name": order.customer.full_name if order.customer else None,
            "email": order.customer.email if order.customer else None,
            "phone": order.customer.phone if order.customer else None,
        },
        "pickup_token": order.pickup_token,
        "payment_method": order.payment_method,
        "payment_status": order.payment_status,
        "payments": [p.to_dict() for p in order.payments],
        "vendor_breakdowns": [
            {
                "vendor_order_number": vo.vendor_order_number,
                "vendor_name": vo.vendor.name if vo.vendor else None,
                "stall_number": vo.vendor.stall_number if vo.vendor else None,
                "status": vo.status,
                "subtotal_amount": float(vo.subtotal_amount),
                "items": [item.to_dict() for item in vo.items],
            }
            for vo in order.vendor_orders
        ],
        "subtotal": float(order.total_amount),
        "tax_amount": float(order.tax_amount),
        "grand_total": float(order.grand_total),
        "disclaimer": "Demo payment simulation - no real card or banking data stored.",
    }
    return success_response(invoice, "Invoice generated")


@order_bp.put("/<int:target_id>/status")
@login_required
def update_order_status(target_id: int):
    """
    Updates status of a VendorOrder (`target_id` = vendor_order.id).
    If `scope == 'parent'` or `vendor_order_id` is omitted and customer is cancelling
    a parent Order, cancels all eligible child vendor orders under that parent Order.
    """
    user = g.current_user
    data = request.get_json(silent=True) or {}
    new_status = (data.get("status") or "").strip().upper()
    if not new_status:
        return error_response("status is required", 400)

    note = data.get("note")
    rejection_reason = data.get("rejection_reason")
    scope = (data.get("scope") or "").lower()

    if scope == "parent":
        parent = Order.query.get(target_id)
        if not parent:
            return error_response("Parent order not found", 404)
        updated_children = []
        try:
            for vo in parent.vendor_orders:
                updated_children.append(
                    transition_vendor_order_status(vo, new_status, user, note, rejection_reason).to_dict()
                )
        except OrderServiceError as exc:
            return error_response(exc.message, exc.status_code)
        return success_response(
            {"order": parent.to_dict(include_children=True), "updated_vendor_orders": updated_children},
            f"Order updated to {new_status}",
        )

    vendor_order = VendorOrder.query.get(target_id)
    if not vendor_order:
        return error_response("Vendor order not found", 404)

    try:
        updated = transition_vendor_order_status(
            vendor_order, new_status, user, note=note, rejection_reason=rejection_reason
        )
    except OrderServiceError as exc:
        return error_response(exc.message, exc.status_code)

    return success_response(updated.to_dict(), f"Order status updated to {updated.status}")
