"""books table

Revision ID: 0002_books
Revises: 0001_initial
Create Date: 2026-11-17
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002_books"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "books",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            primary_key=True,
        ),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(500), nullable=False),
        sa.Column("slug", sa.String(500), nullable=False),
        sa.Column("author", sa.Text()),
        sa.Column("isbn", sa.String(32)),
        sa.Column("isbn_match_confidence", sa.String(10)),
        sa.Column("sku", sa.String(64)),
        sa.Column("language", sa.String(64)),
        sa.Column("description_html", sa.Text()),
        sa.Column("price", sa.Numeric(10, 2)),
        sa.Column("regular_price", sa.Numeric(10, 2)),
        sa.Column("stock_status", sa.String(20), server_default="outofstock", nullable=False),
        sa.Column("stock_quantity", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("total_sales", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("cover_image_path", sa.String(500)),
        sa.Column("published_at", sa.Date()),
        sa.Column("is_published", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("source_url", sa.Text()),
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
        sa.CheckConstraint(
            "isbn_match_confidence IN ('exact', 'fuzzy', 'none')",
            name="ck_books_isbn_match_confidence",
        ),
        sa.CheckConstraint(
            "stock_status IN ('instock', 'outofstock', 'onbackorder')",
            name="ck_books_stock_status",
        ),
    )
    op.create_index("ux_books_source_id", "books", ["source_id"], unique=True)
    op.create_index("ux_books_slug", "books", ["slug"], unique=True)
    op.create_index("ix_books_is_published", "books", ["is_published"])
    op.create_index("ix_books_isbn", "books", ["isbn"])


def downgrade() -> None:
    op.drop_index("ix_books_isbn", table_name="books")
    op.drop_index("ix_books_is_published", table_name="books")
    op.drop_index("ux_books_slug", table_name="books")
    op.drop_index("ux_books_source_id", table_name="books")
    op.drop_table("books")
