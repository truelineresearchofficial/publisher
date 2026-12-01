"""per-field public-page visibility flags on books

Revision ID: 0008_field_visibility
Revises: 0007_registrations
Create Date: 2026-11-21
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0008_field_visibility"
down_revision = "0007_registrations"
branch_labels = None
depends_on = None

VISIBILITY_COLUMNS = (
    "title_visible",
    "author_visible",
    "book_format_visible",
    "edition_visible",
    "isbn_visible",
    "language_visible",
    "cover_visible",
)


def upgrade() -> None:
    for name in VISIBILITY_COLUMNS:
        op.add_column(
            "books",
            sa.Column(name, sa.Boolean(), server_default=sa.text("true"), nullable=False),
        )


def downgrade() -> None:
    for name in reversed(VISIBILITY_COLUMNS):
        op.drop_column("books", name)
