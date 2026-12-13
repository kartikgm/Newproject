from app.extensions import db
from app.models.user import TimestampMixin


class Vendor(TimestampMixin, db.Model):
    __tablename__ = "vendors"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(140), nullable=False, index=True)
    slug = db.Column(db.String(160), nullable=False, unique=True, index=True)
    stall_number = db.Column(db.String(20), nullable=False, unique=True)
    description = db.Column(db.Text, nullable=True)
    cuisine_type = db.Column(db.String(100), nullable=False, default="Multi-Cuisine")
    logo_url = db.Column(db.String(500), nullable=True)
    banner_url = db.Column(db.String(500), nullable=True)
    approval_status = db.Column(
        db.Enum("PENDING", "APPROVED", "REJECTED", "BLOCKED", name="vendor_approval_enum"),
        nullable=False,
        default="PENDING",
        index=True,
    )
    is_open = db.Column(db.Boolean, nullable=False, default=True)
    prep_time_mins = db.Column(db.Integer, nullable=False, default=15)
    rating = db.Column(db.Numeric(3, 2), nullable=False, default=4.50)

    vendor_users = db.relationship("VendorUser", back_populates="vendor", cascade="all, delete-orphan")
    menu_items = db.relationship("MenuItem", back_populates="vendor", cascade="all, delete-orphan")
    kitchen_staff = db.relationship("KitchenStaff", back_populates="vendor")
    vendor_orders = db.relationship("VendorOrder", back_populates="vendor", lazy="dynamic")

    def to_dict(self, include_stats: bool = False) -> dict:
        data = {
            "id": self.id,
            "name": self.name,
            "slug": self.slug,
            "stall_number": self.stall_number,
            "description": self.description,
            "cuisine_type": self.cuisine_type,
            "logo_url": self.logo_url,
            "banner_url": self.banner_url,
            "approval_status": self.approval_status,
            "is_open": self.is_open,
            "prep_time_mins": self.prep_time_mins,
            "rating": float(self.rating) if self.rating is not None else 4.5,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_stats:
            data["menu_count"] = len([m for m in self.menu_items if m.is_available])
        return data


class VendorUser(TimestampMixin, db.Model):
    __tablename__ = "vendor_users"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    vendor_id = db.Column(
        db.Integer, db.ForeignKey("vendors.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    designation = db.Column(db.String(50), nullable=False, default="OWNER")

    vendor = db.relationship("Vendor", back_populates="vendor_users")
    user = db.relationship("User", back_populates="vendor_link")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "vendor_id": self.vendor_id,
            "user_id": self.user_id,
            "designation": self.designation,
            "vendor": self.vendor.to_dict() if self.vendor else None,
        }


class KitchenStaff(TimestampMixin, db.Model):
    __tablename__ = "kitchen_staff"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    vendor_id = db.Column(
        db.Integer, db.ForeignKey("vendors.id", ondelete="SET NULL"), nullable=True, index=True
    )
    station_name = db.Column(db.String(80), nullable=False, default="Main Prep Line")
    shift = db.Column(db.String(40), nullable=False, default="DAY")
    is_available = db.Column(db.Boolean, nullable=False, default=True)

    user = db.relationship("User", back_populates="kitchen_profile")
    vendor = db.relationship("Vendor", back_populates="kitchen_staff")
    assigned_orders = db.relationship("VendorOrder", back_populates="assigned_kitchen_staff")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "vendor_id": self.vendor_id,
            "vendor_name": self.vendor.name if self.vendor else "Central Food Court Kitchen",
            "station_name": self.station_name,
            "shift": self.shift,
            "is_available": self.is_available,
            "user": self.user.to_dict() if self.user else None,
        }
