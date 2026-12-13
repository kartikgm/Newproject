from app.extensions import db
from app.models.user import TimestampMixin, utcnow

ORDER_STATUSES = (
    "PENDING",
    "CONFIRMED",
    "ACCEPTED",
    "PREPARING",
    "READY",
    "COMPLETED",
    "CANCELLED",
    "REJECTED",
)


class Order(TimestampMixin, db.Model):
    __tablename__ = "orders"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    order_number = db.Column(db.String(40), nullable=False, unique=True, index=True)
    customer_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    total_amount = db.Column(db.Numeric(10, 2), nullable=False)
    tax_amount = db.Column(db.Numeric(10, 2), nullable=False, default=0.00)
    grand_total = db.Column(db.Numeric(10, 2), nullable=False)
    overall_status = db.Column(
        db.Enum(*ORDER_STATUSES, name="overall_order_status_enum"),
        nullable=False,
        default="PENDING",
        index=True,
    )
    payment_method = db.Column(
        db.Enum("CASH_ON_PICKUP", "DEMO_ONLINE", name="payment_method_enum"),
        nullable=False,
        default="DEMO_ONLINE",
    )
    payment_status = db.Column(
        db.Enum("PENDING", "SUCCESS", "FAILED", "REFUNDED", name="payment_status_enum"),
        nullable=False,
        default="PENDING",
        index=True,
    )
    idempotency_key = db.Column(db.String(100), nullable=True, unique=True, index=True)
    pickup_token = db.Column(db.String(12), nullable=False)
    customer_notes = db.Column(db.String(500), nullable=True)

    customer = db.relationship("User", back_populates="orders")
    vendor_orders = db.relationship(
        "VendorOrder", back_populates="parent_order", cascade="all, delete-orphan", order_by="VendorOrder.id"
    )
    payments = db.relationship("Payment", back_populates="order", cascade="all, delete-orphan")

    def to_dict(self, include_children: bool = True) -> dict:
        data = {
            "id": self.id,
            "order_number": self.order_number,
            "customer_id": self.customer_id,
            "customer_name": self.customer.full_name if self.customer else None,
            "customer_email": self.customer.email if self.customer else None,
            "total_amount": float(self.total_amount),
            "tax_amount": float(self.tax_amount),
            "grand_total": float(self.grand_total),
            "overall_status": self.overall_status,
            "payment_method": self.payment_method,
            "payment_status": self.payment_status,
            "idempotency_key": self.idempotency_key,
            "pickup_token": self.pickup_token,
            "customer_notes": self.customer_notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_children:
            data["vendor_orders"] = [vo.to_dict() for vo in self.vendor_orders]
            data["payments"] = [p.to_dict() for p in self.payments]
        return data


class VendorOrder(TimestampMixin, db.Model):
    __tablename__ = "vendor_orders"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    parent_order_id = db.Column(
        db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    vendor_id = db.Column(
        db.Integer, db.ForeignKey("vendors.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    vendor_order_number = db.Column(db.String(45), nullable=False, unique=True, index=True)
    assigned_kitchen_staff_id = db.Column(
        db.Integer, db.ForeignKey("kitchen_staff.id", ondelete="SET NULL"), nullable=True, index=True
    )
    subtotal_amount = db.Column(db.Numeric(10, 2), nullable=False)
    status = db.Column(
        db.Enum(*ORDER_STATUSES, name="vendor_order_status_enum"),
        nullable=False,
        default="PENDING",
        index=True,
    )
    rejection_reason = db.Column(db.String(255), nullable=True)
    estimated_ready_at = db.Column(db.DateTime, nullable=True)

    parent_order = db.relationship("Order", back_populates="vendor_orders")
    vendor = db.relationship("Vendor", back_populates="vendor_orders")
    assigned_kitchen_staff = db.relationship("KitchenStaff", back_populates="assigned_orders")
    items = db.relationship(
        "OrderItem", back_populates="vendor_order", cascade="all, delete-orphan", order_by="OrderItem.id"
    )
    status_history = db.relationship(
        "OrderStatusHistory",
        back_populates="vendor_order",
        cascade="all, delete-orphan",
        order_by="OrderStatusHistory.created_at",
    )

    __table_args__ = (
        db.Index("idx_vendor_orders_vendor_status", "vendor_id", "status"),
    )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "parent_order_id": self.parent_order_id,
            "order_number": self.parent_order.order_number if self.parent_order else None,
            "pickup_token": self.parent_order.pickup_token if self.parent_order else None,
            "customer_name": (
                self.parent_order.customer.full_name
                if self.parent_order and self.parent_order.customer
                else None
            ),
            "payment_method": self.parent_order.payment_method if self.parent_order else None,
            "payment_status": self.parent_order.payment_status if self.parent_order else None,
            "vendor_id": self.vendor_id,
            "vendor_name": self.vendor.name if self.vendor else None,
            "vendor_stall": self.vendor.stall_number if self.vendor else None,
            "vendor_order_number": self.vendor_order_number,
            "assigned_kitchen_staff_id": self.assigned_kitchen_staff_id,
            "assigned_kitchen_staff_name": (
                self.assigned_kitchen_staff.user.full_name
                if self.assigned_kitchen_staff and self.assigned_kitchen_staff.user
                else None
            ),
            "subtotal_amount": float(self.subtotal_amount),
            "status": self.status,
            "rejection_reason": self.rejection_reason,
            "estimated_ready_at": (
                self.estimated_ready_at.isoformat() if self.estimated_ready_at else None
            ),
            "items": [item.to_dict() for item in self.items],
            "status_history": [hist.to_dict() for hist in self.status_history],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class OrderItem(TimestampMixin, db.Model):
    __tablename__ = "order_items"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    vendor_order_id = db.Column(
        db.Integer, db.ForeignKey("vendor_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    menu_item_id = db.Column(
        db.Integer, db.ForeignKey("menu_items.id", ondelete="SET NULL"), nullable=True
    )
    item_name_snapshot = db.Column(db.String(140), nullable=False)
    unit_price_snapshot = db.Column(db.Numeric(10, 2), nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    line_total = db.Column(db.Numeric(10, 2), nullable=False)
    special_instructions = db.Column(db.String(255), nullable=True)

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
        }


class Payment(TimestampMixin, db.Model):
    __tablename__ = "payments"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    order_id = db.Column(
        db.Integer, db.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    transaction_ref = db.Column(db.String(80), nullable=False, unique=True, index=True)
    payment_method = db.Column(
        db.Enum("CASH_ON_PICKUP", "DEMO_ONLINE", name="pay_record_method_enum"),
        nullable=False,
    )
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    status = db.Column(
        db.Enum("PENDING", "SUCCESS", "FAILED", "REFUNDED", name="pay_record_status_enum"),
        nullable=False,
        default="PENDING",
        index=True,
    )
    simulation_note = db.Column(db.String(255), nullable=True)
    paid_at = db.Column(db.DateTime, nullable=True)

    order = db.relationship("Order", back_populates="payments")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "order_id": self.order_id,
            "order_number": self.order.order_number if self.order else None,
            "transaction_ref": self.transaction_ref,
            "payment_method": self.payment_method,
            "amount": float(self.amount),
            "status": self.status,
            "simulation_note": self.simulation_note,
            "paid_at": self.paid_at.isoformat() if self.paid_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class OrderStatusHistory(db.Model):
    __tablename__ = "order_status_history"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    vendor_order_id = db.Column(
        db.Integer, db.ForeignKey("vendor_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    from_status = db.Column(db.String(30), nullable=True)
    to_status = db.Column(db.String(30), nullable=False)
    changed_by_user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    changed_by_role = db.Column(db.String(30), nullable=False)
    note = db.Column(db.String(255), nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    vendor_order = db.relationship("VendorOrder", back_populates="status_history")
    changed_by = db.relationship("User")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "vendor_order_id": self.vendor_order_id,
            "from_status": self.from_status,
            "to_status": self.to_status,
            "changed_by_user_id": self.changed_by_user_id,
            "changed_by_name": self.changed_by.full_name if self.changed_by else "System",
            "changed_by_role": self.changed_by_role,
            "note": self.note,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
