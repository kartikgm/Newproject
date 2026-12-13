from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
import secrets
import string
from flask import current_app
from app.extensions import db
from app.models.cart import Cart, CartItem
from app.models.menu import MenuItem
from app.models.order import (
    ORDER_STATUSES,
    Order,
    OrderItem,
    OrderStatusHistory,
    Payment,
    VendorOrder,
)
from app.models.vendor import KitchenStaff, Vendor, VendorUser
from app.services.audit_service import create_notification, log_audit


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _money(val) -> Decimal:
    return Decimal(str(val)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _gen_code(prefix: str, length: int = 6) -> str:
    alphabet = string.ascii_uppercase + string.digits
    suffix = "".join(secrets.choice(alphabet) for _ in range(length))
    date_part = _utcnow().strftime("%Y%m%d")
    return f"{prefix}-{date_part}-{suffix}"


def _gen_pickup_token() -> str:
    return "".join(secrets.choice(string.digits) for _ in range(4))


class OrderServiceError(Exception):
    def __init__(self, message: str, status_code: int = 400, data: dict | None = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.data = data


VENDOR_TRANSITIONS = {
    "PENDING": {"CONFIRMED", "ACCEPTED", "REJECTED"},
    "CONFIRMED": {"ACCEPTED", "REJECTED"},
    "ACCEPTED": {"PREPARING", "REJECTED"},
    "PREPARING": {"READY"},
    "READY": {"COMPLETED"},
}

KITCHEN_TRANSITIONS = {
    "CONFIRMED": {"ACCEPTED", "PREPARING"},
    "ACCEPTED": {"PREPARING"},
    "PREPARING": {"READY"},
    "READY": {"COMPLETED"},
}

CUSTOMER_TRANSITIONS = {
    "PENDING": {"CANCELLED"},
    "CONFIRMED": {"CANCELLED"},
}

TERMINAL_STATUSES = {"COMPLETED", "CANCELLED", "REJECTED"}


def recompute_parent_order_status(parent_order: Order, actor_user=None):
    statuses = [vo.status for vo in parent_order.vendor_orders]
    if not statuses:
        return

    if all(s == "COMPLETED" for s in statuses):
        parent_order.overall_status = "COMPLETED"
        # Cash on pickup collected upon completion
        if (
            parent_order.payment_method == "CASH_ON_PICKUP"
            and parent_order.payment_status == "PENDING"
        ):
            parent_order.payment_status = "SUCCESS"
            for pay in parent_order.payments:
                if pay.status == "PENDING":
                    pay.status = "SUCCESS"
                    pay.paid_at = _utcnow()
                    pay.simulation_note = "Cash collected upon pickup completion"
    elif all(s == "CANCELLED" for s in statuses):
        parent_order.overall_status = "CANCELLED"
        _refund_if_paid(parent_order, "Order cancelled")
    elif all(s == "REJECTED" for s in statuses):
        parent_order.overall_status = "REJECTED"
        _refund_if_paid(parent_order, "All vendor orders rejected")
    elif all(s in TERMINAL_STATUSES for s in statuses):
        # Mix of completed/cancelled/rejected
        if any(s == "COMPLETED" for s in statuses):
            parent_order.overall_status = "COMPLETED"
        else:
            parent_order.overall_status = "CANCELLED"
    else:
        priority = ["PREPARING", "READY", "ACCEPTED", "CONFIRMED", "PENDING"]
        for candidate in priority:
            if candidate in statuses:
                parent_order.overall_status = candidate
                break


def _refund_if_paid(parent_order: Order, reason: str):
    if parent_order.payment_status == "SUCCESS":
        parent_order.payment_status = "REFUNDED"
        for pay in parent_order.payments:
            if pay.status == "SUCCESS":
                pay.status = "REFUNDED"
                pay.simulation_note = f"Simulated refund: {reason}"


def place_multi_vendor_order(
    customer_user,
    payment_method: str = "DEMO_ONLINE",
    customer_notes: str | None = None,
    idempotency_key: str | None = None,
    explicit_items: list[dict] | None = None,
    simulate_payment_outcome: str = "SUCCESS",
) -> tuple[Order, bool]:
    """
    Atomically converts the customer's cart (or explicit items) into:
    - 1 parent Order
    - N VendorOrders (one per vendor)
    - M OrderItems (with immutable unit_price_snapshot)
    - 1 Payment simulation record
    - OrderStatusHistory & Notifications
    Returns (order, is_idempotent_replay).
    """
    if payment_method not in ("CASH_ON_PICKUP", "DEMO_ONLINE"):
        raise OrderServiceError("Invalid payment_method. Use CASH_ON_PICKUP or DEMO_ONLINE.", 400)

    if idempotency_key:
        existing = Order.query.filter_by(idempotency_key=idempotency_key).first()
        if existing:
            if existing.customer_id != customer_user.id:
                raise OrderServiceError("Idempotency key conflict", 409)
            return existing, True

    cart = Cart.query.filter_by(user_id=customer_user.id).first()
    requested_entries: list[tuple[MenuItem, int, str | None]] = []

    if explicit_items is not None and len(explicit_items) > 0:
        for entry in explicit_items:
            menu_item_id = entry.get("menu_item_id")
            qty = entry.get("quantity", 1)
            notes = entry.get("notes") or entry.get("special_instructions")
            try:
                qty = int(qty)
            except (TypeError, ValueError):
                raise OrderServiceError("Item quantity must be a positive integer", 400)
            if qty <= 0:
                raise OrderServiceError("Item quantity must be greater than 0", 400)
            menu_item = MenuItem.query.get(menu_item_id)
            if not menu_item:
                raise OrderServiceError(f"Menu item {menu_item_id} not found", 404)
            requested_entries.append((menu_item, qty, notes))
    else:
        if not cart or not cart.items:
            raise OrderServiceError("Your cart is empty", 400)
        for ci in cart.items:
            requested_entries.append((ci.menu_item, ci.quantity, ci.notes))

    # Validate availability & vendor approval before writing
    grouped_by_vendor: dict[int, list[tuple[MenuItem, int, str | None]]] = defaultdict(list)
    for menu_item, qty, notes in requested_entries:
        if not menu_item or not menu_item.is_available:
            item_label = menu_item.name if menu_item else "Selected item"
            raise OrderServiceError(f"'{item_label}' is currently unavailable", 400)
        vendor = menu_item.vendor
        if not vendor or vendor.approval_status != "APPROVED":
            raise OrderServiceError(
                f"Vendor '{vendor.name if vendor else 'Unknown'}' is not approved for orders", 400
            )
        if not vendor.is_open:
            raise OrderServiceError(f"Vendor '{vendor.name}' is currently closed", 400)
        grouped_by_vendor[vendor.id].append((menu_item, qty, notes))

    tax_rate = Decimal(str(current_app.config.get("TAX_RATE", 0.05)))
    total_amount = Decimal("0.00")
    vendor_subtotals: dict[int, Decimal] = {}

    for vendor_id, entries in grouped_by_vendor.items():
        subtotal = Decimal("0.00")
        for menu_item, qty, _ in entries:
            unit_price = _money(menu_item.price)
            subtotal += _money(unit_price * qty)
        vendor_subtotals[vendor_id] = subtotal
        total_amount += subtotal

    tax_amount = _money(total_amount * tax_rate)
    grand_total = _money(total_amount + tax_amount)

    # Determine simulated payment outcome
    outcome = (simulate_payment_outcome or "SUCCESS").upper()
    if payment_method == "DEMO_ONLINE":
        if outcome == "FAILED":
            pay_status = "FAILED"
            initial_order_status = "CANCELLED"
            initial_vo_status = "CANCELLED"
            paid_at = None
            sim_note = "Demo online payment failed (simulated)"
        else:
            pay_status = "SUCCESS"
            initial_order_status = "CONFIRMED"
            initial_vo_status = "CONFIRMED"
            paid_at = _utcnow()
            sim_note = "Demo online payment approved (simulated - no real card charged)"
    else:
        pay_status = "PENDING"
        initial_order_status = "PENDING"
        initial_vo_status = "PENDING"
        paid_at = None
        sim_note = "Cash on pickup selected - pay at stall counter"

    try:
        parent_order = Order(
            order_number=_gen_code("SFC"),
            customer_id=customer_user.id,
            total_amount=total_amount,
            tax_amount=tax_amount,
            grand_total=grand_total,
            overall_status=initial_order_status,
            payment_method=payment_method,
            payment_status=pay_status,
            idempotency_key=idempotency_key,
            pickup_token=_gen_pickup_token(),
            customer_notes=customer_notes,
        )
        db.session.add(parent_order)
        db.session.flush()  # Assign parent_order.id within transaction

        payment = Payment(
            order_id=parent_order.id,
            transaction_ref=_gen_code("TXN", 8),
            payment_method=payment_method,
            amount=grand_total,
            status=pay_status,
            simulation_note=sim_note,
            paid_at=paid_at,
        )
        db.session.add(payment)

        for idx, (vendor_id, entries) in enumerate(grouped_by_vendor.items(), start=1):
            max_prep = max(item.prep_time_mins for item, _, _ in entries)
            vendor_order = VendorOrder(
                parent_order_id=parent_order.id,
                vendor_id=vendor_id,
                vendor_order_number=f"{parent_order.order_number}-V{idx}",
                subtotal_amount=vendor_subtotals[vendor_id],
                status=initial_vo_status,
                estimated_ready_at=_utcnow() + timedelta(minutes=max_prep),
            )
            db.session.add(vendor_order)
            db.session.flush()

            for menu_item, qty, notes in entries:
                unit_price = _money(menu_item.price)
                line_total = _money(unit_price * qty)
                order_item = OrderItem(
                    vendor_order_id=vendor_order.id,
                    menu_item_id=menu_item.id,
                    item_name_snapshot=menu_item.name,
                    unit_price_snapshot=unit_price,
                    quantity=qty,
                    line_total=line_total,
                    special_instructions=notes,
                )
                db.session.add(order_item)

            # Record status history
            db.session.add(
                OrderStatusHistory(
                    vendor_order_id=vendor_order.id,
                    from_status=None,
                    to_status="PENDING",
                    changed_by_user_id=customer_user.id,
                    changed_by_role=customer_user.role,
                    note="Order placed by customer",
                )
            )
            if initial_vo_status != "PENDING":
                db.session.add(
                    OrderStatusHistory(
                        vendor_order_id=vendor_order.id,
                        from_status="PENDING",
                        to_status=initial_vo_status,
                        changed_by_user_id=customer_user.id,
                        changed_by_role="SYSTEM",
                        note=sim_note,
                    )
                )

            # Notify vendor owners if payment didn't fail
            if pay_status != "FAILED":
                vendor_users = VendorUser.query.filter_by(vendor_id=vendor_id).all()
                for vu in vendor_users:
                    create_notification(
                        user_id=vu.user_id,
                        title="New Vendor Order Received",
                        message=f"Order {vendor_order.vendor_order_number} (₹{vendor_subtotals[vendor_id]}) arrived.",
                        notif_type="NEW_ORDER",
                        related_order_id=parent_order.id,
                    )

        # Notify customer
        create_notification(
            user_id=customer_user.id,
            title="Order Placed" if pay_status != "FAILED" else "Payment Failed",
            message=(
                f"Order {parent_order.order_number} across {len(grouped_by_vendor)} vendor(s) "
                f"for ₹{grand_total} is {initial_order_status}."
            ),
            notif_type="ORDER_PLACED" if pay_status != "FAILED" else "PAYMENT_FAILED",
            related_order_id=parent_order.id,
        )

        # Clear cart if checkout was successful and used cart
        if pay_status != "FAILED" and explicit_items is None and cart:
            CartItem.query.filter_by(cart_id=cart.id).delete()

        db.session.commit()
    except Exception:
        db.session.rollback()
        raise

    if pay_status == "FAILED":
        raise OrderServiceError(
            "Simulated payment failed. No funds were charged.",
            402,
            data={"order": parent_order.to_dict()},
        )

    return parent_order, False


def transition_vendor_order_status(
    vendor_order: VendorOrder,
    new_status: str,
    actor_user,
    note: str | None = None,
    rejection_reason: str | None = None,
) -> VendorOrder:
    new_status = (new_status or "").strip().upper()
    if new_status not in ORDER_STATUSES:
        raise OrderServiceError(f"Invalid order status '{new_status}'", 400)

    current_status = vendor_order.status
    if current_status == new_status:
        return vendor_order

    role = actor_user.role

    if role == "CUSTOMER":
        if vendor_order.parent_order.customer_id != actor_user.id:
            raise OrderServiceError("Forbidden: you do not own this order", 403)
        allowed = CUSTOMER_TRANSITIONS.get(current_status, set())
        if new_status not in allowed:
            raise OrderServiceError(
                f"Customers cannot change status from {current_status} to {new_status}", 403
            )
    elif role == "VENDOR":
        vendor_link = actor_user.vendor_link
        if not vendor_link or vendor_link.vendor_id != vendor_order.vendor_id:
            raise OrderServiceError("Forbidden: order belongs to another vendor", 403)
        allowed = VENDOR_TRANSITIONS.get(current_status, set())
        if new_status not in allowed:
            raise OrderServiceError(
                f"Invalid vendor transition from {current_status} to {new_status}", 400
            )
    elif role == "KITCHEN_STAFF":
        staff = actor_user.kitchen_profile
        if not staff:
            raise OrderServiceError("Kitchen staff profile not found", 403)
        if staff.vendor_id is not None and staff.vendor_id != vendor_order.vendor_id:
            raise OrderServiceError("Forbidden: order belongs to another vendor's kitchen", 403)
        allowed = KITCHEN_TRANSITIONS.get(current_status, set())
        if new_status not in allowed:
            raise OrderServiceError(
                f"Kitchen staff cannot transition from {current_status} to {new_status}", 400
            )
        if not vendor_order.assigned_kitchen_staff_id:
            vendor_order.assigned_kitchen_staff_id = staff.id
    elif role == "ADMIN":
        if current_status in TERMINAL_STATUSES:
            raise OrderServiceError(f"Cannot modify terminal order in {current_status} status", 400)
    else:
        raise OrderServiceError("Forbidden role", 403)

    if new_status == "REJECTED" and rejection_reason:
        vendor_order.rejection_reason = rejection_reason

    vendor_order.status = new_status
    db.session.add(
        OrderStatusHistory(
            vendor_order_id=vendor_order.id,
            from_status=current_status,
            to_status=new_status,
            changed_by_user_id=actor_user.id,
            changed_by_role=role,
            note=note or rejection_reason or f"Status updated to {new_status}",
        )
    )

    recompute_parent_order_status(vendor_order.parent_order, actor_user)

    create_notification(
        user_id=vendor_order.parent_order.customer_id,
        title=f"Order {new_status}",
        message=(
            f"{vendor_order.vendor.name if vendor_order.vendor else 'Vendor'} updated "
            f"{vendor_order.vendor_order_number} to {new_status}."
        ),
        notif_type="ORDER_STATUS",
        related_order_id=vendor_order.parent_order_id,
    )

    if role == "ADMIN":
        log_audit(
            actor_user,
            "ADMIN_ORDER_STATUS_OVERRIDE",
            "vendor_order",
            vendor_order.id,
            {"from": current_status, "to": new_status, "note": note},
        )

    db.session.commit()
    return vendor_order
