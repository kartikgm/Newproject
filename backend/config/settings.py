import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

# Always load backend/.env regardless of the caller's current working directory
_BACKEND_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_BACKEND_ENV_PATH, override=False)


class BaseConfig:
    """Base application configuration loaded from environment variables."""

    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-insecure-secret-change-in-prod")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-only-insecure-jwt-secret-change-in-prod")
    JWT_ALGORITHM = "HS256"
    JWT_ACCESS_EXPIRES = timedelta(minutes=int(os.getenv("JWT_ACCESS_EXPIRES_MINUTES", "30")))
    JWT_REFRESH_EXPIRES = timedelta(days=int(os.getenv("JWT_REFRESH_EXPIRES_DAYS", "7")))

    SQLALCHEMY_DATABASE_URI = os.getenv(
        "DATABASE_URL",
        "mysql+pymysql://sfc_app_user:password@localhost:3306/smart_food_court_db?charset=utf8mb4",
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
        if origin.strip()
    ]

    STORAGE_BACKEND = os.getenv("STORAGE_BACKEND", "local").lower()
    LOCAL_UPLOAD_DIR = os.getenv("LOCAL_UPLOAD_DIR", "uploads")
    MAX_IMAGE_SIZE_BYTES = int(os.getenv("MAX_IMAGE_SIZE_MB", "5")) * 1024 * 1024
    ALLOWED_IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}

    AWS_REGION = os.getenv("AWS_REGION", "ap-south-1")
    AWS_S3_MEDIA_BUCKET = os.getenv("AWS_S3_MEDIA_BUCKET", "")
    AWS_S3_PRESIGNED_EXPIRY_SECONDS = int(os.getenv("AWS_S3_PRESIGNED_EXPIRY_SECONDS", "3600"))

    # Rate limits for auth endpoints (requests per window)
    AUTH_RATE_LIMIT_MAX_ATTEMPTS = int(os.getenv("AUTH_RATE_LIMIT_MAX_ATTEMPTS", "20"))
    AUTH_RATE_LIMIT_WINDOW_SECONDS = int(os.getenv("AUTH_RATE_LIMIT_WINDOW_SECONDS", "60"))
    BCRYPT_LOG_ROUNDS = int(os.getenv("BCRYPT_LOG_ROUNDS", "12"))

    # SMTP & Email OTP Configuration (never hardcode real credentials)
    SMTP_HOST = os.getenv("SMTP_HOST", "")
    SMTP_PORT = int(os.getenv("SMTP_PORT") or "587")
    SMTP_EMAIL = os.getenv("SMTP_EMAIL", "")
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
    SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "true").lower() == "true"
    SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "Smart Food Court")

    OTP_EXPIRY_MINUTES = int(os.getenv("OTP_EXPIRY_MINUTES", "5"))
    OTP_RESEND_COOLDOWN_SECONDS = int(os.getenv("OTP_RESEND_COOLDOWN_SECONDS", "60"))
    OTP_MAX_VERIFY_ATTEMPTS = int(os.getenv("OTP_MAX_VERIFY_ATTEMPTS", "5"))

    # Demo Payment Policy (no real payment gateway or real money involved)
    REQUIRE_PAYMENT_BEFORE_PREP = os.getenv("REQUIRE_PAYMENT_BEFORE_PREP", "true").lower() == "true"

    MAX_CONTENT_LENGTH = 8 * 1024 * 1024  # 8MB max request payload
    JSON_SORT_KEYS = False


class DevelopmentConfig(BaseConfig):
    DEBUG = True
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_pre_ping": True,
        "pool_recycle": int(os.getenv("SQLALCHEMY_POOL_RECYCLE", "1800")),
    }


class ProductionConfig(BaseConfig):
    DEBUG = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_size": int(os.getenv("SQLALCHEMY_POOL_SIZE", "10")),
        "max_overflow": int(os.getenv("SQLALCHEMY_MAX_OVERFLOW", "20")),
        "pool_recycle": int(os.getenv("SQLALCHEMY_POOL_RECYCLE", "1800")),
        "pool_pre_ping": True,
    }


class TestingConfig(BaseConfig):
    TESTING = True
    DEBUG = True
    SECRET_KEY = "test-secret-key-not-for-production-use-only"
    JWT_SECRET_KEY = "test-jwt-secret-key-not-for-production-use-only"
    SQLALCHEMY_DATABASE_URI = os.getenv("TEST_DATABASE_URL", "sqlite:///:memory:")
    SQLALCHEMY_ENGINE_OPTIONS = {}
    AUTH_RATE_LIMIT_MAX_ATTEMPTS = 100
    AUTH_RATE_LIMIT_WINDOW_SECONDS = 60
    BCRYPT_LOG_ROUNDS = 4


config_by_name = {
    "development": DevelopmentConfig,
    "production": ProductionConfig,
    "testing": TestingConfig,
}
