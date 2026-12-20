"""Add account status column to users

Revision ID: 8f2c4a91d3e1
Revises: 3ca75717e3d5
Create Date: 2026-12-19 20:25:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "8f2c4a91d3e1"
down_revision = "3ca75717e3d5"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = {col["name"] for col in inspector.get_columns("users")}

    if "status" not in columns:
        with op.batch_alter_table("users", schema=None) as batch_op:
            batch_op.add_column(
                sa.Column(
                    "status",
                    sa.String(length=32),
                    nullable=False,
                    server_default="active",
                )
            )
            batch_op.create_index("ix_users_status", ["status"], unique=False)

    # Backfill existing non-active accounts safely without creating duplicate tables
    bind.execute(
        sa.text(
            "UPDATE users SET status = 'blocked' WHERE is_active = :inactive AND status = 'active'"
        ),
        {"inactive": False},
    )


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = {col["name"] for col in inspector.get_columns("users")}
    indexes = {idx["name"] for idx in inspector.get_indexes("users")}

    if "status" in columns:
        with op.batch_alter_table("users", schema=None) as batch_op:
            if "ix_users_status" in indexes:
                batch_op.drop_index("ix_users_status")
            batch_op.drop_column("status")
