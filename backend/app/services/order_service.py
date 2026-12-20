import uuid
from collections import defaultdict
from decimal import Decimal

from flask import current_app, has_app_context
from sqlalchemy.orm import joinedload

from app.extensions import db
from app.models import (
    Cart,
    CartItem,
    Order,
    OrderItem,
    OrderStatusHistory,
    OverallOrderStatus,
    PaymentStatus,
    Role,
    Vendor,
    VendorApprovalStatus,
    VendorOrder,
    VendorOrderStatus,
    VendorUser,
    utcnow,
)
from app.services.audit_service import create_notification, record_audit
from app.services.payment_service import recompute_overall_payment_status


class OrderError(Exception):
    def __init__(self, message: str, status_code: int = 400, code: str = "ORDER_ERROR"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


def recompute_overall_order_status(order: Order) -> str:
    statuses = [vo.status for vo in order.vendor_orders]
    if not statuses:
        return order.overall_status

    unique = set(statuses)
    if unique == {VendorOrderStatus.PENDING}:
        new_status = OverallOrderStatus.PENDING
    elif unique == {VendorOrderStatus.REJECTED}:
        new_status = OverallOrderStatus.REJECTED
    elif unique == {VendorOrderStatus.CANCELLED}:
        new_status = OverallOrderStatus.CANCELLED
    elif unique.issubset({VendorOrderStatus.REJECTED, VendorOrderStatus.CANCELLED}):
        new_status = OverallOrderStatus.CANCELLED
    elif all(
        s in {VendorOrderStatus.COMPLETED, VendorOrderStatus.REJECTED, VendorOrderStatus.CANCELLED}
        for s in statuses
    ) and VendorOrderStatus.COMPLETED in unique:
        new_status = OverallOrderStatus.COMPLETED
    else:
        active = [
            s
            for s in statuses
            if s not in {VendorOrderStatus.REJECTED, VendorOrderStatus.CANCELLED}
        ]
        if active and all(s in {VendorOrderStatus.READY, VendorOrderStatus.COMPLETED} for s in active):
            new_status = OverallOrderStatus.READY_FOR_PICKUP
        elif any(s in {VendorOrderStatus.READY, VendorOrderStatus.COMPLETED} for s in active):
            new_status = OverallOrderStatus.PARTIALLY_READY
        elif any(s == VendorOrderStatus.PREPARING for s in active):
            new_status = OverallOrderStatus.PREPARING
        elif any(s == VendorOrderStatus.ACCEPTED for s in active):
            new_status = OverallOrderStatus.CONFIRMED
        else:
            new_status = OverallOrderStatus.PENDING

    order.overall_status = new_status
    return new_status


def create_order_from_cart(
    customer_id: int,
    payment_method: str | None = None,
    payment_payload: dict | None = None,
    pickup_notes: str | None = None,
    idempotency_key: str | None = None,
) -> tuple[Order, bool]:
    # Prevent duplicate checkout on accidental double-submit
    if idempotency_key:
        existing = Order.query.filter_by(
            customer_id=customer_id, idempotency_key=idempotency_key
        ).first()
        if existing is not None:
            return existing, True

    cart = Cart.query.filter_by(customer_id=customer_id).first()
    if cart is None:
        raise OrderError("Your cart is empty.", 400, "CART_EMPTY")

    cart_items = (
        CartItem.query.options(joinedload(CartItem.menu_item), joinedload(CartItem.vendor))
        .filter_by(cart_id=cart.id)
        .all()
    )
    if not cart_items:
        raise OrderError("Your cart is empty.", 400, "CART_EMPTY")

    grouped_by_vendor = defaultdict(list)
    total_amount = Decimal("0.00")

    for ci in cart_items:
        item = ci.menu_item
        vendor = ci.vendor
        if item is None or item.is_deleted or not item.is_available:
            raise OrderError(
                f"Menu item '{item.name if item else ci.menu_item_id}' is no longer available.",
                409,
                "ITEM_UNAVAILABLE",
            )
        if vendor is None or vendor.approval_status != VendorApprovalStatus.APPROVED or not vendor.is_open:
            raise OrderError(
                f"Vendor '{vendor.stall_name if vendor else ci.vendor_id}' is currently closed or unavailable.",
                409,
                "VENDOR_UNAVAILABLE",
            )
        unit_price = Decimal(item.price).quantize(Decimal("0.01"))
        line_total = (unit_price * ci.quantity).quantize(Decimal("0.01"))
        total_amount += line_total
        grouped_by_vendor[vendor.id].append((ci, item, unit_price, line_total))

    order_number = f"ORD-{uuid.uuid4().hex[:10].upper()}"
    try:
        # Order ALWAYS starts PENDING / NOT_PAID — customer pays only after Vendor accepts!
        order = Order(
            order_number=order_number,
            customer_id=customer_id,
            idempotency_key=idempotency_key,
            overall_status=OverallOrderStatus.PENDING,
            payment_status=PaymentStatus.NOT_PAID,
            total_amount=total_amount,
            pickup_notes=pickup_notes,
        )
        db.session.add(order)
        db.session.flush()

        for idx, (vendor_id, entries) in enumerate(grouped_by_vendor.items(), start=1):
            vendor_subtotal = sum((entry[3] for entry in entries), Decimal("0.00")).quantize(Decimal("0.01"))
            vo = VendorOrder(
                order_id=order.id,
                vendor_id=vendor_id,
                vendor_order_number=f"{order_number}-V{idx}",
                status=VendorOrderStatus.PENDING,
                payment_status=PaymentStatus.NOT_PAID,
                subtotal=vendor_subtotal,
            )
            db.session.add(vo)
            db.session.flush()

            for ci, item, unit_price, line_total in entries:
                oi = OrderItem(
                    vendor_order_id=vo.id,
                    menu_item_id=item.id,
                    item_name_snapshot=item.name,
                    unit_price_snapshot=unit_price,
                    quantity=ci.quantity,
                    line_total=line_total,
                    special_instructions=ci.special_instructions,
                )
                db.session.add(oi)

            db.session.add(
                OrderStatusHistory(
                    order_id=order.id,
                    vendor_order_id=vo.id,
                    previous_status=None,
                    new_status=VendorOrderStatus.PENDING,
                    changed_by_user_id=customer_id,
                    changed_by_role=Role.CUSTOMER,
                    notes="Order placed by customer (awaiting vendor acceptance before payment).",
                )
            )

            # Notify vendor owners
            owner_links = VendorUser.query.filter_by(vendor_id=vendor_id).all()
            for link in owner_links:
                create_notification(
                    user_id=link.user_id,
                    title="New Order Received",
                    message=f"Vendor order {vo.vendor_order_number} received for INR {vendor_subtotal:.2f}. Please accept or reject.",
                    notification_type="ORDER_UPDATE",
                    related_order_id=order.id,
                )

        # Clear cart after order creation succeeds (no payment charged yet)
        CartItem.query.filter_by(cart_id=cart.id).delete()

        create_notification(
            user_id=customer_id,
            title="Order Placed — Awaiting Vendor Acceptance",
            message=f"Order {order.order_number} sent to {len(grouped_by_vendor)} vendor(s). You will be prompted to pay after vendor acceptance.",
            notification_type="ORDER_UPDATE",
            related_order_id=order.id,
        )
        record_audit(
            action="ORDER_CREATED",
            resource_type="order",
            resource_id=order.id,
            actor_user_id=customer_id,
            actor_role=Role.CUSTOMER,
            details={
                "order_number": order.order_number,
                "total_amount": str(total_amount),
                "vendor_count": len(grouped_by_vendor),
                "payment_status": PaymentStatus.NOT_PAID,
            },
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise

    return order, False


def transition_vendor_order_status(
    vendor_order: VendorOrder,
    new_status: str,
    actor_user_id: int,
    actor_role: str,
    notes: str | None = None,
    rejection_reason: str | None = None,
) -> VendorOrder:
    current = vendor_order.status
    target = str(new_status or "").strip().upper()
    if not target:
        raise OrderError("Target status is required.", 400, "STATUS_REQUIRED")

    if target not in VendorOrderStatus.VALID_TRANSITIONS.get(current, set()):
        raise OrderError(
            f"Invalid status transition from {current} to {target}.",
            409,
            "INVALID_STATUS_TRANSITION",
        )

    # Role-specific transition rules
    if actor_role == Role.CUSTOMER:
        if target not in {VendorOrderStatus.CANCELLED, VendorOrderStatus.COMPLETED}:
            raise OrderError("Customers can only cancel pending orders or confirm pickup.", 403, "FORBIDDEN_TRANSITION")
        if target == VendorOrderStatus.CANCELLED and current != VendorOrderStatus.PENDING:
            raise OrderError("Only pending orders can be cancelled.", 409, "CANNOT_CANCEL_ORDER")
        if target == VendorOrderStatus.COMPLETED and current != VendorOrderStatus.READY:
            raise OrderError("Order must be ready before completing pickup.", 409, "ORDER_NOT_READY")

    elif actor_role == Role.VENDOR:
        if target == VendorOrderStatus.REJECTED:
            clean_reason = (rejection_reason or "").strip()
            if not clean_reason:
                raise OrderError("Please provide a reason when rejecting an order.", 400, "REJECTION_REASON_REQUIRED")
            rejection_reason = clean_reason

    # Payment gate: block preparation until payment is verified (unless explicitly disabled by policy)
    if target == VendorOrderStatus.PREPARING:
        require_payment = True
        if has_app_context():
            require_payment = bool(current_app.config.get("REQUIRE_PAYMENT_BEFORE_PREP", True))
        if require_payment and (vendor_order.payment_status or PaymentStatus.NOT_PAID) != PaymentStatus.SUCCESS:
            raise OrderError(
                "Payment must be completed and verified before starting food preparation.",
                402,
                "PAYMENT_REQUIRED",
            )

    now = utcnow()
    vendor_order.status = target
    if target == VendorOrderStatus.ACCEPTED:
        vendor_order.accepted_at = now
    elif target == VendorOrderStatus.REJECTED:
        vendor_order.rejection_reason = rejection_reason
        if (vendor_order.payment_status or PaymentStatus.NOT_PAID) != PaymentStatus.SUCCESS:
            vendor_order.payment_status = PaymentStatus.NOT_PAID
    elif target == VendorOrderStatus.PREPARING:
        vendor_order.started_prep_at = now
        for item in vendor_order.items:
            if item.prep_status == "PENDING":
                item.prep_status = "PREPARING"
    elif target == VendorOrderStatus.READY:
        vendor_order.ready_at = now
        for item in vendor_order.items:
            item.prep_status = "READY"
    elif target == VendorOrderStatus.COMPLETED:
        vendor_order.completed_at = now

    db.session.flush()
    order = vendor_order.order
    recompute_overall_order_status(order)
    recompute_overall_payment_status(order)

    db.session.add(
        OrderStatusHistory(
            order_id=order.id,
            vendor_order_id=vendor_order.id,
            previous_status=current,
            new_status=target,
            changed_by_user_id=actor_user_id,
            changed_by_role=actor_role,
            notes=notes or rejection_reason,
        )
    )

    stall_name = vendor_order.vendor.stall_name if vendor_order.vendor else "Vendor"
    if target == VendorOrderStatus.ACCEPTED:
        notif_title = f"Order Accepted by {stall_name}"
        notif_msg = (
            f"Sub-order {vendor_order.vendor_order_number} (INR {Decimal(vendor_order.subtotal):.2f}) "
            f"was accepted! Click Pay Now in My Orders to complete payment."
        )
    elif target == VendorOrderStatus.REJECTED:
        notif_title = f"Order Rejected by {stall_name}"
        notif_msg = f"Sub-order {vendor_order.vendor_order_number} was rejected: {rejection_reason}. No payment is required."
    else:
        notif_title = f"Order Update from {stall_name}"
        notif_msg = f"Sub-order {vendor_order.vendor_order_number} is now {target}."

    create_notification(
        user_id=order.customer_id,
        title=notif_title,
        message=notif_msg,
        notification_type="ORDER_UPDATE",
        related_order_id=order.id,
    )

    record_audit(
        action="VENDOR_ORDER_STATUS_UPDATED",
        resource_type="vendor_order",
        resource_id=vendor_order.id,
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        details={
            "vendor_order_number": vendor_order.vendor_order_number,
            "previous_status": current,
            "new_status": target,
        },
    )
    db.session.commit()
    return vendor_order
