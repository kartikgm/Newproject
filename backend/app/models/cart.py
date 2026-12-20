from app.extensions import db
from app.models.base import TimestampMixin


class Cart(TimestampMixin, db.Model):
    __tablename__ = "carts"
    __table_args__ = ({"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},)

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    customer_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)

    items = db.relationship("CartItem", back_populates="cart", cascade="all, delete-orphan")


class CartItem(TimestampMixin, db.Model):
    __tablename__ = "cart_items"
    __table_args__ = (
        db.UniqueConstraint("cart_id", "menu_item_id", name="uq_cart_items_cart_menu"),
        db.CheckConstraint("quantity > 0", name="ck_cart_items_quantity_positive"),
        db.Index("ix_cart_items_vendor", "vendor_id"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    cart_id = db.Column(db.Integer, db.ForeignKey("carts.id", ondelete="CASCADE"), nullable=False, index=True)
    menu_item_id = db.Column(db.Integer, db.ForeignKey("menu_items.id", ondelete="CASCADE"), nullable=False)
    vendor_id = db.Column(db.Integer, db.ForeignKey("vendors.id", ondelete="CASCADE"), nullable=False)
    quantity = db.Column(db.Integer, nullable=False, default=1)
    special_instructions = db.Column(db.String(300), nullable=True)

    cart = db.relationship("Cart", back_populates="items")
    menu_item = db.relationship("MenuItem")
    vendor = db.relationship("Vendor")

    def to_dict(self) -> dict:
        unit_price = float(self.menu_item.price) if self.menu_item else 0.0
        return {
            "id": self.id,
            "menu_item_id": self.menu_item_id,
            "vendor_id": self.vendor_id,
            "vendor_name": self.vendor.stall_name if self.vendor else None,
            "item_name": self.menu_item.name if self.menu_item else None,
            "image_url": self.menu_item.image_url if self.menu_item else None,
            "unit_price": unit_price,
            "quantity": self.quantity,
            "line_total": round(unit_price * self.quantity, 2),
            "is_available": (
                bool(self.menu_item and self.menu_item.is_available and not self.menu_item.is_deleted and self.vendor and self.vendor.is_open)
            ),
            "special_instructions": self.special_instructions,
        }
