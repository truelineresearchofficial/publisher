"""book highlights: edition, book_format

Revision ID: 0006_book_highlights
Revises: 0005_audit_log
Create Date: 2026-11-21
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0006_book_highlights"
down_revision = "0005_audit_log"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("books", sa.Column("edition", sa.String(120)))
    op.add_column("books", sa.Column("book_format", sa.String(120)))


def downgrade() -> None:
    op.drop_column("books", "book_format")
    op.drop_column("books", "edition")
