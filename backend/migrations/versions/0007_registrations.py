"""customer_registrations table, book_format check constraint

Revision ID: 0007_registrations
Revises: 0006_book_highlights
Create Date: 2026-11-21
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0007_registrations"
down_revision = "0006_book_highlights"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_check_constraint(
        "ck_books_book_format",
        "books",
        "book_format IS NULL OR book_format IN ('Paperback', 'Hardcover', 'eBook', 'Other')",
    )

    op.create_table(
        "customer_registrations",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            primary_key=True,
        ),
        sa.Column("full_name", sa.String(255), nullable=False),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("phone", sa.String(32), nullable=False),
        sa.Column("address_line1", sa.String(255), nullable=False),
        sa.Column("city", sa.String(120), nullable=False),
        sa.Column("state", sa.String(120), nullable=False),
        sa.Column("country", sa.String(120), nullable=False),
        sa.Column("postal_code", sa.String(20), nullable=False),
        sa.Column("consent_privacy_policy", sa.Boolean(), nullable=False),
        sa.Column("status", sa.String(20), server_default="pending", nullable=False),
        sa.Column("admin_notes", sa.Text()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("source_ip", postgresql.INET()),
        sa.Column("user_agent", sa.Text()),
        sa.CheckConstraint(
            "status IN ('pending', 'in_progress', 'approved', 'rejected')",
            name="ck_registrations_status",
        ),
    )
    op.create_index(
        "ux_registrations_active_email",
        "customer_registrations",
        [sa.text("lower(email)")],
        unique=True,
        postgresql_where=sa.text("status IN ('pending', 'in_progress', 'approved')"),
    )
    op.create_index("ix_registrations_status", "customer_registrations", ["status"])
    op.create_index("ix_registrations_created_at", "customer_registrations", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_registrations_created_at", table_name="customer_registrations")
    op.drop_index("ix_registrations_status", table_name="customer_registrations")
    op.drop_index("ux_registrations_active_email", table_name="customer_registrations")
    op.drop_table("customer_registrations")
    op.drop_constraint("ck_books_book_format", "books", type_="check")
