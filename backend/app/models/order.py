from app.extensions import db
from app.models.base import TimestampMixin, utcnow


class OverallOrderStatus:
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    PREPARING = "PREPARING"
    PARTIALLY_READY = "PARTIALLY_READY"
    READY_FOR_PICKUP = "READY_FOR_PICKUP"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"
    REJECTED = "REJECTED"


class VendorOrderStatus:
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"
    PREPARING = "PREPARING"
    READY = "READY"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"

    TERMINAL = {REJECTED, COMPLETED, CANCELLED}

    VALID_TRANSITIONS = {
        PENDING: {ACCEPTED, REJECTED, CANCELLED},
        ACCEPTED: {PREPARING, CANCELLED},
        PREPARING: {READY},
        READY: {COMPLETED},
        REJECTED: set(),
        COMPLETED: set(),
        CANCELLED: set(),
    }


class ItemPrepStatus:
    PENDING = "PENDING"
    PREPARING = "PREPARING"
    READY = "READY"
    ALL = {PENDING, PREPARING, READY}


class PaymentMethod:
    UPI_DEMO = "UPI_DEMO"
    DEBIT_CARD_DEMO = "DEBIT_CARD_DEMO"
    CREDIT_CARD_DEMO = "CREDIT_CARD_DEMO"
    CASH_ON_PICKUP = "CASH_ON_PICKUP"
    SIMULATED_ONLINE = "SIMULATED_ONLINE"  # Legacy compatibility
    DEMO_METHODS = {UPI_DEMO, DEBIT_CARD_DEMO, CREDIT_CARD_DEMO, CASH_ON_PICKUP}
    ALL = DEMO_METHODS | {SIMULATED_ONLINE}


class PaymentStatus:
    NOT_PAID = "NOT_PAID"
    PENDING = "PENDING"
    PARTIALLY_PAID = "PARTIALLY_PAID"
    SUCCESS = "SUCCESS"
    FAILED = "FAILED"
    REFUNDED = "REFUNDED"


class Order(TimestampMixin, db.Model):
    __tablename__ = "orders"
    __table_args__ = (
        db.CheckConstraint("total_amount >= 0", name="ck_orders_total_non_negative"),
        db.Index("ix_orders_customer_created", "customer_id", "created_at"),
        db.Index("ix_orders_status", "overall_status"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    order_number = db.Column(db.String(40), nullable=False, unique=True, index=True)
    customer_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    idempotency_key = db.Column(db.String(100), nullable=True, unique=True)
    overall_status = db.Column(db.String(32), nullable=False, default=OverallOrderStatus.PENDING)
    total_amount = db.Column(db.Numeric(10, 2), nullable=False)
    payment_status = db.Column(
        db.String(32),
        nullable=False,
        default=PaymentStatus.NOT_PAID,
        server_default=PaymentStatus.NOT_PAID,
    )
    pickup_notes = db.Column(db.String(500), nullable=True)

    customer = db.relationship("User", foreign_keys=[customer_id])
    vendor_orders = db.relationship("VendorOrder", back_populates="order", cascade="all, delete-orphan")
    payments = db.relationship("Payment", back_populates="order", cascade="all, delete-orphan")
    status_history = db.relationship(
        "OrderStatusHistory",
        back_populates="order",
        order_by="OrderStatusHistory.created_at.desc()",
        cascade="all, delete-orphan",
    )

    def to_dict(self, include_details: bool = True) -> dict:
        data = {
            "id": self.id,
            "order_number": self.order_number,
            "customer_id": self.customer_id,
            "customer_name": self.customer.full_name if self.customer else None,
            "overall_status": self.overall_status,
            "total_amount": float(self.total_amount),
            "payment_status": self.payment_status,
            "pickup_notes": self.pickup_notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_details:
            data["vendor_orders"] = [vo.to_dict(include_items=True) for vo in self.vendor_orders]
            data["payments"] = [p.to_dict() for p in self.payments]
            data["status_history"] = [h.to_dict() for h in self.status_history]
        return data


class VendorOrder(TimestampMixin, db.Model):
    __tablename__ = "vendor_orders"
    __table_args__ = (
        db.CheckConstraint("subtotal >= 0", name="ck_vendor_orders_subtotal_non_negative"),
        db.Index("ix_vendor_orders_vendor_status", "vendor_id", "status"),
        db.Index("ix_vendor_orders_kitchen_status", "assigned_kitchen_staff_id", "status"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    vendor_id = db.Column(db.Integer, db.ForeignKey("vendors.id", ondelete="RESTRICT"), nullable=False, index=True)
    vendor_order_number = db.Column(db.String(50), nullable=False, unique=True, index=True)
    assigned_kitchen_staff_id = db.Column(
        db.Integer, db.ForeignKey("kitchen_staff.id", ondelete="SET NULL"), nullable=True
    )  # Legacy nullable column preserved for historical DB records
    status = db.Column(db.String(32), nullable=False, default=VendorOrderStatus.PENDING)
    payment_status = db.Column(
        db.String(32),
        nullable=False,
        default=PaymentStatus.NOT_PAID,
        server_default=PaymentStatus.NOT_PAID,
    )
    subtotal = db.Column(db.Numeric(10, 2), nullable=False)
    rejection_reason = db.Column(db.String(300), nullable=True)
    accepted_at = db.Column(db.DateTime, nullable=True)
    started_prep_at = db.Column(db.DateTime, nullable=True)
    ready_at = db.Column(db.DateTime, nullable=True)
    completed_at = db.Column(db.DateTime, nullable=True)

    order = db.relationship("Order", back_populates="vendor_orders")
    vendor = db.relationship("Vendor")
    items = db.relationship("OrderItem", back_populates="vendor_order", cascade="all, delete-orphan")

    def to_dict(self, include_items: bool = True) -> dict:
        data = {
            "id": self.id,
            "order_id": self.order_id,
            "order_number": self.order.order_number if self.order else None,
            "customer_id": self.order.customer_id if self.order else None,
            "customer_name": self.order.customer.full_name if (self.order and self.order.customer) else None,
            "pickup_notes": self.order.pickup_notes if self.order else None,
            "payment_status": self.payment_status or PaymentStatus.NOT_PAID,
            "order_payment_status": self.order.payment_status if self.order else None,
            "vendor_id": self.vendor_id,
            "vendor_name": self.vendor.stall_name if self.vendor else None,
            "stall_number": self.vendor.stall_number if self.vendor else None,
            "vendor_order_number": self.vendor_order_number,
            "status": self.status,
            "subtotal": float(self.subtotal),
            "rejection_reason": self.rejection_reason,
            "accepted_at": self.accepted_at.isoformat() if self.accepted_at else None,
            "started_prep_at": self.started_prep_at.isoformat() if self.started_prep_at else None,
            "ready_at": self.ready_at.isoformat() if self.ready_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        # Surface latest payment summary for this sub-order (if any)
        latest_payment = None
        if self.order and self.order.payments:
            vo_payments = [p for p in self.order.payments if p.vendor_order_id == self.id]
            if vo_payments:
                vo_payments.sort(key=lambda p: (p.status == PaymentStatus.SUCCESS, p.id), reverse=True)
                latest_payment = vo_payments[0].to_dict()
        data["latest_payment"] = latest_payment
        if include_items:
            data["items"] = [item.to_dict() for item in self.items]
        return data


class OrderItem(TimestampMixin, db.Model):
    __tablename__ = "order_items"
    __table_args__ = (
        db.CheckConstraint("quantity > 0", name="ck_order_items_quantity_positive"),
        db.CheckConstraint("unit_price_snapshot >= 0", name="ck_order_items_price_non_negative"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    vendor_order_id = db.Column(
        db.Integer, db.ForeignKey("vendor_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    menu_item_id = db.Column(db.Integer, db.ForeignKey("menu_items.id", ondelete="RESTRICT"), nullable=False)
    item_name_snapshot = db.Column(db.String(150), nullable=False)
    unit_price_snapshot = db.Column(db.Numeric(10, 2), nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    line_total = db.Column(db.Numeric(10, 2), nullable=False)
    special_instructions = db.Column(db.String(300), nullable=True)
    prep_status = db.Column(db.String(32), nullable=False, default=ItemPrepStatus.PENDING)

    vendor_order = db.relationship("VendorOrder", back_populates="items")
    menu_item = db.relationship("MenuItem")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "vendor_order_id": self.vendor_order_id,
            "menu_item_id": self.menu_item_id,
            "item_name": self.item_name_snapshot,
            "unit_price": float(self.unit_price_snapshot),
            "quantity": self.quantity,
            "line_total": float(self.line_total),
            "special_instructions": self.special_instructions,
            "prep_status": self.prep_status,
        }


class Payment(TimestampMixin, db.Model):
    __tablename__ = "payments"
    __table_args__ = (
        db.CheckConstraint("amount >= 0", name="ck_payments_amount_non_negative"),
        db.Index("ix_payments_customer_status", "customer_id", "status"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    vendor_order_id = db.Column(
        db.Integer, db.ForeignKey("vendor_orders.id", ondelete="SET NULL"), nullable=True, index=True
    )
    customer_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    payment_method = db.Column(db.String(32), nullable=False)
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    currency = db.Column(db.String(10), nullable=False, default="INR")
    status = db.Column(db.String(32), nullable=False, default=PaymentStatus.PENDING, index=True)
    transaction_reference = db.Column(db.String(100), nullable=False, unique=True)
    # Legacy nullable columns retained solely for schema compatibility (zero active gateway integration)
    razorpay_order_id = db.Column(db.String(100), nullable=True, unique=True, index=True)
    razorpay_payment_id = db.Column(db.String(100), nullable=True, unique=True)
    razorpay_signature = db.Column(db.String(255), nullable=True)
    gateway_response_note = db.Column(db.String(255), nullable=True)
    paid_at = db.Column(db.DateTime, nullable=True)

    order = db.relationship("Order", back_populates="payments")
    vendor_order = db.relationship("VendorOrder")
    customer = db.relationship("User")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "order_id": self.order_id,
            "vendor_order_id": self.vendor_order_id,
            "vendor_order_number": self.vendor_order.vendor_order_number if self.vendor_order else None,
            "vendor_name": (
                self.vendor_order.vendor.stall_name
                if (self.vendor_order and self.vendor_order.vendor)
                else None
            ),
            "order_number": self.order.order_number if self.order else None,
            "customer_id": self.customer_id,
            "customer_name": self.customer.full_name if self.customer else None,
            "payment_method": self.payment_method,
            "amount": float(self.amount),
            "currency": self.currency,
            "status": self.status,
            "is_demo": True,
            "transaction_reference": self.transaction_reference,
            "gateway_response_note": self.gateway_response_note,
            "paid_at": self.paid_at.isoformat() if self.paid_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class OrderStatusHistory(db.Model):
    __tablename__ = "order_status_history"
    __table_args__ = (
        db.Index("ix_status_history_order", "order_id", "created_at"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    order_id = db.Column(db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False)
    vendor_order_id = db.Column(db.Integer, db.ForeignKey("vendor_orders.id", ondelete="CASCADE"), nullable=True)
    previous_status = db.Column(db.String(32), nullable=True)
    new_status = db.Column(db.String(32), nullable=False)
    changed_by_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    changed_by_role = db.Column(db.String(32), nullable=False)
    notes = db.Column(db.String(500), nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    order = db.relationship("Order", back_populates="status_history")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "order_id": self.order_id,
            "vendor_order_id": self.vendor_order_id,
            "previous_status": self.previous_status,
            "new_status": self.new_status,
            "changed_by_user_id": self.changed_by_user_id,
            "changed_by_role": self.changed_by_role,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
