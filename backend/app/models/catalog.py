from app.extensions import db
from app.models.base import TimestampMixin


class Category(TimestampMixin, db.Model):
    __tablename__ = "categories"
    __table_args__ = (
        db.Index("ix_categories_active_order", "is_active", "display_order"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(100), nullable=False, unique=True)
    slug = db.Column(db.String(120), nullable=False, unique=True, index=True)
    description = db.Column(db.String(500), nullable=True)
    display_order = db.Column(db.Integer, nullable=False, default=0)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    menu_items = db.relationship("MenuItem", back_populates="category")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "slug": self.slug,
            "description": self.description,
            "display_order": self.display_order,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class MenuItem(TimestampMixin, db.Model):
    __tablename__ = "menu_items"
    __table_args__ = (
        db.CheckConstraint("price > 0", name="ck_menu_items_price_positive"),
        db.CheckConstraint("preparation_time_mins >= 1", name="ck_menu_items_prep_positive"),
        db.Index("ix_menu_items_vendor_avail", "vendor_id", "is_available", "is_deleted"),
        db.Index("ix_menu_items_category_avail", "category_id", "is_available", "is_deleted"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    vendor_id = db.Column(db.Integer, db.ForeignKey("vendors.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = db.Column(db.Integer, db.ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False, index=True)
    name = db.Column(db.String(150), nullable=False)
    main_ingredients = db.Column(db.String(200), nullable=True)
    description = db.Column(db.Text, nullable=True)
    price = db.Column(db.Numeric(10, 2), nullable=False)
    image_key = db.Column(db.String(500), nullable=True)
    image_url = db.Column(db.String(1000), nullable=True)
    preparation_time_mins = db.Column(db.Integer, nullable=False, default=15)
    is_available = db.Column(db.Boolean, nullable=False, default=True)
    is_vegetarian = db.Column(db.Boolean, nullable=False, default=False)
    is_deleted = db.Column(db.Boolean, nullable=False, default=False)

    vendor = db.relationship("Vendor", back_populates="menu_items")
    category = db.relationship("Category", back_populates="menu_items")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "vendor_id": self.vendor_id,
            "vendor_name": self.vendor.stall_name if self.vendor else None,
            "vendor_is_open": self.vendor.is_open if self.vendor else None,
            "category_id": self.category_id,
            "category_name": self.category.name if self.category else None,
            "name": self.name,
            "main_ingredients": self.main_ingredients,
            "description": self.description,
            "price": float(self.price),
            "price_formatted": f"{self.price:.2f}",
            "image_key": self.image_key,
            "image_url": self.image_url,
            "preparation_time_mins": self.preparation_time_mins,
            "is_available": self.is_available,
            "is_vegetarian": self.is_vegetarian,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
