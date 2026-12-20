import bcrypt
from flask import current_app, has_app_context
from werkzeug.security import check_password_hash

from app.extensions import db
from app.models.base import TimestampMixin, utcnow


class Role:
    CUSTOMER = "CUSTOMER"
    VENDOR = "VENDOR"
    ADMIN = "ADMIN"

    ALL = {CUSTOMER, VENDOR, ADMIN}


class AccountStatus:
    ACTIVE = "active"
    PENDING = "pending"
    BLOCKED = "blocked"
    REJECTED = "rejected"

    ALL = {ACTIVE, PENDING, BLOCKED, REJECTED}


class Portal:
    CUSTOMER = "customer"
    VENDOR = "vendor"
    ADMIN = "admin"

    ROLE_BY_PORTAL = {
        CUSTOMER: Role.CUSTOMER,
        VENDOR: Role.VENDOR,
        ADMIN: Role.ADMIN,
    }

    PORTAL_BY_ROLE = {
        Role.CUSTOMER: CUSTOMER,
        Role.VENDOR: VENDOR,
        Role.ADMIN: ADMIN,
    }


class User(TimestampMixin, db.Model):
    __tablename__ = "users"
    __table_args__ = (
        db.Index("ix_users_role_active", "role", "is_active"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    email = db.Column(db.String(255), nullable=False, unique=True, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    full_name = db.Column(db.String(150), nullable=False)
    phone = db.Column(db.String(30), nullable=True)
    role = db.Column(db.String(32), nullable=False, index=True)
    status = db.Column(
        db.String(32),
        nullable=False,
        default=AccountStatus.ACTIVE,
        server_default=AccountStatus.ACTIVE,
        index=True,
    )
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    last_login_at = db.Column(db.DateTime, nullable=True)

    customer_profile = db.relationship(
        "CustomerProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    vendor_user = db.relationship(
        "VendorUser", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )

    def set_password(self, raw_password: str) -> None:
        rounds = 12
        if has_app_context():
            rounds = int(current_app.config.get("BCRYPT_LOG_ROUNDS", 12))
        hashed = bcrypt.hashpw(raw_password.encode("utf-8"), bcrypt.gensalt(rounds=rounds))
        self.password_hash = hashed.decode("utf-8")

    def check_password(self, raw_password: str) -> bool:
        stored = self.password_hash or ""
        if stored.startswith(("$2a$", "$2b$", "$2y$")):
            try:
                return bcrypt.checkpw(raw_password.encode("utf-8"), stored.encode("utf-8"))
            except ValueError:
                return False
        return check_password_hash(stored, raw_password)

    def set_account_status(self, new_status: str) -> None:
        normalized = str(new_status or "").strip().lower()
        if normalized not in AccountStatus.ALL:
            raise ValueError(f"Invalid account status: {new_status}")
        self.status = normalized
        self.is_active = normalized == AccountStatus.ACTIVE

    @property
    def effective_status(self) -> str:
        if self.status in AccountStatus.ALL:
            if not self.is_active and self.status == AccountStatus.ACTIVE:
                return AccountStatus.BLOCKED
            return self.status
        return AccountStatus.ACTIVE if self.is_active else AccountStatus.BLOCKED

    def to_safe_dict(self) -> dict:
        return {
            "id": self.id,
            "email": self.email,
            "full_name": self.full_name,
            "phone": self.phone,
            "role": self.role,
            "status": self.effective_status,
            "is_active": self.is_active,
            "last_login_at": self.last_login_at.isoformat() if self.last_login_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class CustomerProfile(TimestampMixin, db.Model):
    __tablename__ = "customer_profiles"
    __table_args__ = ({"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},)

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    preferred_pickup_note = db.Column(db.String(255), nullable=True)
    loyalty_points = db.Column(db.Integer, nullable=False, default=0)

    user = db.relationship("User", back_populates="customer_profile")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "preferred_pickup_note": self.preferred_pickup_note,
            "loyalty_points": self.loyalty_points,
        }


class TokenBlocklist(db.Model):
    __tablename__ = "token_blocklist"
    __table_args__ = (
        db.Index("ix_token_blocklist_expires", "expires_at"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    jti = db.Column(db.String(64), nullable=False, unique=True, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_type = db.Column(db.String(16), nullable=False)
    portal = db.Column(db.String(32), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    revoked_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class CustomerOTP(db.Model):
    __tablename__ = "customer_otps"
    __table_args__ = (
        db.Index("ix_customer_otps_user_created", "user_id", "created_at"),
        db.Index("ix_customer_otps_email_created", "email", "created_at"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    email = db.Column(db.String(255), nullable=False)
    purpose = db.Column(db.String(32), nullable=False, default="LOGIN", server_default="LOGIN")
    otp_hash = db.Column(db.String(255), nullable=False)
    attempts = db.Column(db.Integer, nullable=False, default=0)
    expires_at = db.Column(db.DateTime, nullable=False)
    consumed_at = db.Column(db.DateTime, nullable=True)
    invalidated_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    user = db.relationship("User", foreign_keys=[user_id])
