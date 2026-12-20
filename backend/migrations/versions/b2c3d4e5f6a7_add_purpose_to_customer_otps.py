"""add purpose column to customer_otps for multi-role OTP and admin email verification

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-12-20 19:53:00.000000
"""
from alembic import op
import sqlalchemy as sa


revision = "b2c3d4e5f6a7"
down_revision = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("customer_otps", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("purpose", sa.String(length=32), nullable=False, server_default="LOGIN")
        )


def downgrade():
    with op.batch_alter_table("customer_otps", schema=None) as batch_op:
        batch_op.drop_column("purpose")
