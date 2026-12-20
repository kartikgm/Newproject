from app.extensions import db
from app.models.base import TimestampMixin


class VendorApprovalStatus:
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    SUSPENDED = "SUSPENDED"

    ALL = {PENDING, APPROVED, REJECTED, SUSPENDED}


class Vendor(TimestampMixin, db.Model):
    __tablename__ = "vendors"
    __table_args__ = (
        db.Index("ix_vendors_status_open", "approval_status", "is_open"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    stall_name = db.Column(db.String(150), nullable=False, unique=True)
    slug = db.Column(db.String(180), nullable=False, unique=True, index=True)
    stall_number = db.Column(db.String(30), nullable=True)
    cuisine_type = db.Column(db.String(100), nullable=True)
    description = db.Column(db.Text, nullable=True)
    contact_email = db.Column(db.String(255), nullable=False)
    contact_phone = db.Column(db.String(30), nullable=True)
    logo_key = db.Column(db.String(500), nullable=True)
    logo_url = db.Column(db.String(1000), nullable=True)
    approval_status = db.Column(db.String(32), nullable=False, default=VendorApprovalStatus.PENDING, index=True)
    is_open = db.Column(db.Boolean, nullable=False, default=True)
    approved_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    approved_at = db.Column(db.DateTime, nullable=True)
    rejection_reason = db.Column(db.String(500), nullable=True)

    vendor_users = db.relationship("VendorUser", back_populates="vendor", cascade="all, delete-orphan")
    menu_items = db.relationship("MenuItem", back_populates="vendor", cascade="all, delete-orphan")

    def to_public_dict(self) -> dict:
        return {
            "id": self.id,
            "stall_name": self.stall_name,
            "slug": self.slug,
            "stall_number": self.stall_number,
            "cuisine_type": self.cuisine_type,
            "description": self.description,
            "logo_url": self.logo_url,
            "is_open": self.is_open,
            "approval_status": self.approval_status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }

    def to_admin_dict(self) -> dict:
        data = self.to_public_dict()
        data.update(
            {
                "contact_email": self.contact_email,
                "contact_phone": self.contact_phone,
                "approved_by": self.approved_by,
                "approved_at": self.approved_at.isoformat() if self.approved_at else None,
                "rejection_reason": self.rejection_reason,
                "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            }
        )
        return data


class VendorUser(TimestampMixin, db.Model):
    __tablename__ = "vendor_users"
    __table_args__ = (
        db.Index("ix_vendor_users_vendor_id", "vendor_id"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    vendor_id = db.Column(db.Integer, db.ForeignKey("vendors.id", ondelete="CASCADE"), nullable=False)
    is_owner = db.Column(db.Boolean, nullable=False, default=True)

    user = db.relationship("User", back_populates="vendor_user")
    vendor = db.relationship("Vendor", back_populates="vendor_users")


# Legacy table metadata retained purely to preserve historical database records.
# The Kitchen module has been removed from active application routes, auth, and UI.
class KitchenStaff(TimestampMixin, db.Model):
    __tablename__ = "kitchen_staff"
    __table_args__ = (
        db.Index("ix_kitchen_staff_vendor_id", "vendor_id"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    vendor_id = db.Column(db.Integer, db.ForeignKey("vendors.id", ondelete="CASCADE"), nullable=False)
    station_name = db.Column(db.String(100), nullable=False, default="Main Station")
    employee_code = db.Column(db.String(50), nullable=False, unique=True)
    is_on_duty = db.Column(db.Boolean, nullable=False, default=True)
    assigned_by = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
