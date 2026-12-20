"""Add per-suborder payment_status and Razorpay transaction fields

Revision ID: a1b2c3d4e5f6
Revises: 8f2c4a91d3e1
Create Date: 2026-12-20 19:05:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = "a1b2c3d4e5f6"
down_revision = "8f2c4a91d3e1"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    vo_cols = {col["name"] for col in inspector.get_columns("vendor_orders")}
    if "payment_status" not in vo_cols:
        with op.batch_alter_table("vendor_orders", schema=None) as batch_op:
            batch_op.add_column(
                sa.Column(
                    "payment_status",
                    sa.String(length=32),
                    nullable=False,
                    server_default="NOT_PAID",
                )
            )

    pay_cols = {col["name"] for col in inspector.get_columns("payments")}
    with op.batch_alter_table("payments", schema=None) as batch_op:
        if "vendor_order_id" not in pay_cols:
            batch_op.add_column(sa.Column("vendor_order_id", sa.Integer(), nullable=True))
            batch_op.create_index("ix_payments_vendor_order_id", ["vendor_order_id"], unique=False)
            batch_op.create_foreign_key(
                "fk_payments_vendor_order_id",
                "vendor_orders",
                ["vendor_order_id"],
                ["id"],
                ondelete="SET NULL",
            )
        if "razorpay_order_id" not in pay_cols:
            batch_op.add_column(sa.Column("razorpay_order_id", sa.String(length=100), nullable=True))
            batch_op.create_index("ix_payments_razorpay_order_id", ["razorpay_order_id"], unique=True)
        if "razorpay_payment_id" not in pay_cols:
            batch_op.add_column(sa.Column("razorpay_payment_id", sa.String(length=100), nullable=True))
            batch_op.create_unique_constraint("uq_payments_razorpay_payment_id", ["razorpay_payment_id"])
        if "razorpay_signature" not in pay_cols:
            batch_op.add_column(sa.Column("razorpay_signature", sa.String(length=255), nullable=True))

    # Preserve already-paid historical parent orders on their vendor sub-orders
    bind.execute(
        sa.text(
            "UPDATE vendor_orders SET payment_status = 'SUCCESS' "
            "WHERE order_id IN (SELECT id FROM orders WHERE payment_status = 'SUCCESS')"
        )
    )


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    pay_cols = {col["name"] for col in inspector.get_columns("payments")}
    with op.batch_alter_table("payments", schema=None) as batch_op:
        if "razorpay_signature" in pay_cols:
            batch_op.drop_column("razorpay_signature")
        if "razorpay_payment_id" in pay_cols:
            batch_op.drop_constraint("uq_payments_razorpay_payment_id", type_="unique")
            batch_op.drop_column("razorpay_payment_id")
        if "razorpay_order_id" in pay_cols:
            batch_op.drop_index("ix_payments_razorpay_order_id")
            batch_op.drop_column("razorpay_order_id")
        if "vendor_order_id" in pay_cols:
            batch_op.drop_constraint("fk_payments_vendor_order_id", type_="foreignkey")
            batch_op.drop_index("ix_payments_vendor_order_id")
            batch_op.drop_column("vendor_order_id")

    vo_cols = {col["name"] for col in inspector.get_columns("vendor_orders")}
    if "payment_status" in vo_cols:
        with op.batch_alter_table("vendor_orders", schema=None) as batch_op:
            batch_op.drop_column("payment_status")
