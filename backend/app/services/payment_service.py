import uuid
from decimal import Decimal

from app.extensions import db
from app.models import (
    Order,
    Payment,
    PaymentMethod,
    PaymentStatus,
    Role,
    VendorOrder,
    VendorOrderStatus,
    VendorUser,
    utcnow,
)
from app.services.audit_service import create_notification, record_audit


class PaymentError(Exception):
    def __init__(self, message: str, status_code: int = 400, code: str = "PAYMENT_ERROR", data: dict | None = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.data = data


METHOD_PREFIX = {
    PaymentMethod.UPI_DEMO: "DEMO-UPI",
    PaymentMethod.DEBIT_CARD_DEMO: "DEMO-DBT",
    PaymentMethod.CREDIT_CARD_DEMO: "DEMO-CRD",
    PaymentMethod.CASH_ON_PICKUP: "DEMO-COP",
}

METHOD_LABEL = {
    PaymentMethod.UPI_DEMO: "UPI Demo",
    PaymentMethod.DEBIT_CARD_DEMO: "Debit Card Demo",
    PaymentMethod.CREDIT_CARD_DEMO: "Credit Card Demo",
    PaymentMethod.CASH_ON_PICKUP: "Cash on Pickup (Demo)",
}


def recompute_overall_payment_status(order: Order) -> str:
    """Recompute parent Order.payment_status ignoring rejected/cancelled sub-orders."""
    active_vos = [
        vo for vo in order.vendor_orders
        if vo.status not in {VendorOrderStatus.REJECTED, VendorOrderStatus.CANCELLED}
    ]
    if not active_vos:
        order.payment_status = PaymentStatus.NOT_PAID
        return order.payment_status

    statuses = [vo.payment_status or PaymentStatus.NOT_PAID for vo in active_vos]
    if all(s == PaymentStatus.SUCCESS for s in statuses):
        order.payment_status = PaymentStatus.SUCCESS
    elif any(s == PaymentStatus.SUCCESS for s in statuses):
        order.payment_status = PaymentStatus.PARTIALLY_PAID
    elif any(s == PaymentStatus.FAILED for s in statuses):
        order.payment_status = PaymentStatus.FAILED
    elif any(s == PaymentStatus.PENDING for s in statuses):
        order.payment_status = PaymentStatus.PENDING
    else:
        order.payment_status = PaymentStatus.NOT_PAID
    return order.payment_status


def _generate_demo_reference(payment_method: str) -> str:
    prefix = METHOD_PREFIX.get(payment_method, "DEMO-PAY")
    return f"{prefix}-{uuid.uuid4().hex[:10].upper()}"


def process_demo_payment(
    vendor_order: VendorOrder,
    payment_method: str,
    simulate_outcome: str = "SUCCESS",
    payload: dict | None = None,
) -> Payment:
    """Process a simulated demo payment (NO real money, NO external gateway)."""
    client_payload = payload or {}

    # Never accept real card details, CVV, expiry, or UPI PIN
    forbidden_fields = {"card_number", "cvv", "cvc", "expiry", "pin", "upi_pin"}
    if any(field in client_payload for field in forbidden_fields):
        raise PaymentError(
            "Real card numbers, CVV, expiry, or UPI PIN must never be submitted. Use Demo Payment buttons only.",
            400,
            "FORBIDDEN_PAYMENT_FIELDS",
        )

    method = str(payment_method or "").strip().upper()
    if method not in PaymentMethod.DEMO_METHODS:
        allowed = ", ".join(sorted(PaymentMethod.DEMO_METHODS))
        raise PaymentError(
            f"Unsupported demo payment method. Choose from: {allowed}.",
            400,
            "UNSUPPORTED_PAYMENT_METHOD",
        )

    if vendor_order.status == VendorOrderStatus.PENDING:
        raise PaymentError(
            "Waiting for vendor acceptance. Demo payment is allowed only after the vendor accepts this order.",
            409,
            "VENDOR_ACCEPTANCE_REQUIRED",
        )
    if vendor_order.status in {VendorOrderStatus.REJECTED, VendorOrderStatus.CANCELLED}:
        raise PaymentError(
            "Rejected or cancelled vendor sub-orders cannot be paid.",
            409,
            "ORDER_NOT_PAYABLE",
        )

    # Prevent duplicate successful payments
    if vendor_order.payment_status == PaymentStatus.SUCCESS or Payment.query.filter_by(
        vendor_order_id=vendor_order.id, status=PaymentStatus.SUCCESS
    ).first() is not None:
        raise PaymentError("This vendor sub-order has already been paid.", 409, "ALREADY_PAID")

    amount = Decimal(vendor_order.subtotal).quantize(Decimal("0.01"))
    if amount <= Decimal("0.00"):
        raise PaymentError("Payable amount must be greater than zero.", 400, "INVALID_AMOUNT")

    outcome = str(simulate_outcome or "SUCCESS").strip().upper()
    if outcome not in {"SUCCESS", "FAIL"}:
        raise PaymentError("Invalid simulated outcome. Use SUCCESS or FAIL.", 400, "VALIDATION_ERROR")

    order = vendor_order.order
    ref = _generate_demo_reference(method)
    now = utcnow()
    method_label = METHOD_LABEL.get(method, method)

    if outcome == "FAIL":
        payment = Payment(
            order_id=order.id,
            vendor_order_id=vendor_order.id,
            customer_id=order.customer_id,
            payment_method=method,
            amount=amount,
            currency="INR",
            status=PaymentStatus.FAILED,
            transaction_reference=ref,
            gateway_response_note=f"Simulated {method_label} failure (DEMO PAYMENT - no real money deducted).",
        )
        db.session.add(payment)
        db.session.flush()
        vendor_order.payment_status = PaymentStatus.FAILED
        recompute_overall_payment_status(order)

        record_audit(
            action="DEMO_PAYMENT_FAILED",
            resource_type="payment",
            resource_id=payment.id,
            actor_user_id=order.customer_id,
            actor_role=Role.CUSTOMER,
            details={
                "vendor_order_number": vendor_order.vendor_order_number,
                "payment_method": method,
                "transaction_reference": ref,
                "amount": str(amount),
                "demo": True,
            },
        )
        db.session.commit()
        raise PaymentError(
            "Demo payment failed (simulated). No real money was deducted. You can retry with Pay Now.",
            402,
            "PAYMENT_DECLINED",
            data=payment.to_dict(),
        )

    if method == PaymentMethod.CASH_ON_PICKUP:
        payment = Payment(
            order_id=order.id,
            vendor_order_id=vendor_order.id,
            customer_id=order.customer_id,
            payment_method=method,
            amount=amount,
            currency="INR",
            status=PaymentStatus.PENDING,
            transaction_reference=ref,
            gateway_response_note="DEMO Cash on Pickup selected; awaiting confirmation at stall.",
        )
        db.session.add(payment)
        db.session.flush()
        vendor_order.payment_status = PaymentStatus.PENDING
        recompute_overall_payment_status(order)

        owner_links = VendorUser.query.filter_by(vendor_id=vendor_order.vendor_id).all()
        for link in owner_links:
            create_notification(
                user_id=link.user_id,
                title="Cash on Pickup Selected (Demo)",
                message=f"Customer chose Cash on Pickup for {vendor_order.vendor_order_number} (INR {amount:.2f}). Mark cash received before starting prep.",
                notification_type="ORDER_UPDATE",
                related_order_id=order.id,
            )

        record_audit(
            action="DEMO_PAYMENT_CASH_SELECTED",
            resource_type="payment",
            resource_id=payment.id,
            actor_user_id=order.customer_id,
            actor_role=Role.CUSTOMER,
            details={
                "vendor_order_number": vendor_order.vendor_order_number,
                "payment_method": method,
                "transaction_reference": ref,
                "amount": str(amount),
                "demo": True,
            },
        )
        db.session.commit()
        return payment

    # Instant simulated success for UPI Demo / Debit Card Demo / Credit Card Demo
    payment = Payment(
        order_id=order.id,
        vendor_order_id=vendor_order.id,
        customer_id=order.customer_id,
        payment_method=method,
        amount=amount,
        currency="INR",
        status=PaymentStatus.SUCCESS,
        transaction_reference=ref,
        gateway_response_note=f"Simulated {method_label} approved (DEMO PAYMENT - no real money deducted).",
        paid_at=now,
    )
    db.session.add(payment)
    db.session.flush()
    vendor_order.payment_status = PaymentStatus.SUCCESS
    recompute_overall_payment_status(order)

    owner_links = VendorUser.query.filter_by(vendor_id=vendor_order.vendor_id).all()
    for link in owner_links:
        create_notification(
            user_id=link.user_id,
            title="Demo Payment Confirmed — Ready to Prepare",
            message=f"Demo payment ({method_label}) of INR {amount:.2f} confirmed for {vendor_order.vendor_order_number}. Ref: {ref}.",
            notification_type="ORDER_UPDATE",
            related_order_id=order.id,
        )

    create_notification(
        user_id=order.customer_id,
        title="Demo Payment Successful",
        message=f"Demo payment of INR {amount:.2f} via {method_label} succeeded for {vendor_order.vendor_order_number}. Ref: {ref}.",
        notification_type="ORDER_UPDATE",
        related_order_id=order.id,
    )

    record_audit(
        action="DEMO_PAYMENT_SUCCESS",
        resource_type="payment",
        resource_id=payment.id,
        actor_user_id=order.customer_id,
        actor_role=Role.CUSTOMER,
        details={
            "vendor_order_number": vendor_order.vendor_order_number,
            "payment_method": method,
            "transaction_reference": ref,
            "amount": str(amount),
            "demo": True,
        },
    )
    db.session.commit()
    return payment


def mark_cash_payment_collected(payment: Payment, note: str | None = None) -> Payment:
    if payment.status == PaymentStatus.SUCCESS:
        return payment
    if payment.status == PaymentStatus.REFUNDED:
        raise PaymentError("Refunded payment cannot be marked as collected.", 409, "INVALID_PAYMENT_STATE")
    payment.status = PaymentStatus.SUCCESS
    payment.paid_at = utcnow()
    payment.gateway_response_note = note or "DEMO cash payment marked received at stall."
    if payment.vendor_order:
        payment.vendor_order.payment_status = PaymentStatus.SUCCESS
    if payment.order:
        if not payment.vendor_order_id:
            for vo in payment.order.vendor_orders:
                if vo.status not in {VendorOrderStatus.REJECTED, VendorOrderStatus.CANCELLED}:
                    vo.payment_status = PaymentStatus.SUCCESS
        recompute_overall_payment_status(payment.order)
    return payment
