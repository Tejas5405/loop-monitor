"""add dashboard, notification, account, public status, validation, and incident note support

Revision ID: 0003_stage6
Revises: 0002_hardening
Create Date: 2026-12-26 00:00:00.000000

"""

import sqlalchemy as sa
from alembic import op

revision = "0003_stage6"
down_revision = "0002_hardening"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("status_page_slug", sa.String(length=100), nullable=True))
    op.add_column("users", sa.Column("status_page_title", sa.String(length=255), nullable=True))
    op.add_column("users", sa.Column("status_page_enabled", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("users", sa.Column("webhook_secret", sa.String(length=255), nullable=True))
    op.create_index("ix_users_status_page_slug", "users", ["status_page_slug"], unique=True)

    op.add_column("monitors", sa.Column("is_public", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_index("ix_monitors_is_public", "monitors", ["is_public"])

    op.add_column("incidents", sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("incidents", sa.Column("resolution_note", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("incidents", "resolution_note")
    op.drop_column("incidents", "acknowledged_at")

    op.drop_index("ix_monitors_is_public", table_name="monitors")
    op.drop_column("monitors", "is_public")

    op.drop_index("ix_users_status_page_slug", table_name="users")
    op.drop_column("users", "webhook_secret")
    op.drop_column("users", "status_page_enabled")
    op.drop_column("users", "status_page_title")
    op.drop_column("users", "status_page_slug")