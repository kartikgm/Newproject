from app.extensions import db
from app.models.user import TimestampMixin


class Cart(TimestampMixin, db.Model):
    __tablename__ = "carts"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )

    user = db.relationship("User", back_populates="cart")
    items = db.relationship(
        "CartItem", back_populates="cart", cascade="all, delete-orphan", order_by="CartItem.id"
    )


class CartItem(TimestampMixin, db.Model):
    __tablename__ = "cart_items"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    cart_id = db.Column(
        db.Integer, db.ForeignKey("carts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    menu_item_id = db.Column(
        db.Integer, db.ForeignKey("menu_items.id", ondelete="CASCADE"), nullable=False
    )
    vendor_id = db.Column(
        db.Integer, db.ForeignKey("vendors.id", ondelete="CASCADE"), nullable=False, index=True
    )
    quantity = db.Column(db.Integer, nullable=False, default=1)
    notes = db.Column(db.String(255), nullable=True)

    cart = db.relationship("Cart", back_populates="items")
    menu_item = db.relationship("MenuItem")
    vendor = db.relationship("Vendor")

    __table_args__ = (
        db.UniqueConstraint("cart_id", "menu_item_id", name="uq_cart_menu_item"),
    )

    def to_dict(self) -> dict:
        unit_price = float(self.menu_item.price) if self.menu_item else 0.0
        return {
            "id": self.id,
            "cart_id": self.cart_id,
            "menu_item_id": self.menu_item_id,
            "vendor_id": self.vendor_id,
            "vendor_name": self.vendor.name if self.vendor else None,
            "vendor_stall": self.vendor.stall_number if self.vendor else None,
            "item_name": self.menu_item.name if self.menu_item else None,
            "image_url": self.menu_item.image_url if self.menu_item else None,
            "is_available": self.menu_item.is_available if self.menu_item else False,
            "is_veg": self.menu_item.is_veg if self.menu_item else True,
            "unit_price": unit_price,
            "quantity": self.quantity,
            "line_total": round(unit_price * self.quantity, 2),
            "notes": self.notes,
        }
