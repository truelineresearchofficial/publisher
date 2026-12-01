"""ORM models. Single `submissions` table: typed common columns + jsonb payload."""
from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import INET, JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Submission(Base):
    __tablename__ = "submissions"
    # Declared on the model so create_all (tests) matches the Alembic migration
    # (prod). The unique dedupe_key index is required by crud's ON CONFLICT.
    __table_args__ = (
        Index("ix_submissions_unsynced", "created_at", postgresql_where=text("synced = false")),
        Index("ix_submissions_form_type", "form_type", text("created_at DESC")),
        Index("ux_submissions_dedupe", "dedupe_key", unique=True),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    form_type: Mapped[str] = mapped_column(String(32))
    variant: Mapped[str] = mapped_column(String(32), server_default="default")
    name: Mapped[str | None] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(320))
    organisation: Mapped[str | None] = mapped_column(String(255))
    payload: Mapped[dict] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    source_ip: Mapped[str | None] = mapped_column(INET)
    user_agent: Mapped[str | None] = mapped_column(Text)
    dedupe_key: Mapped[str | None] = mapped_column(String(64))

    # sheets sync bookkeeping
    synced: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    sync_attempts: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    sync_error: Mapped[str | None] = mapped_column(Text)


class Book(Base):
    """Catalogue entry recovered from the WooCommerce export.

    `source_id` is the original WooCommerce product id — kept distinct from the
    UUID primary key so re-running the importer can upsert idempotently without
    ever reassigning a book's public-facing identity. `stock_quantity` is never
    populated by the importer (the source data has no real quantity, only
    `stock_status`); it starts at 0 and from then on is admin-owned, so re-imports
    must not overwrite it.
    """

    __tablename__ = "books"
    __table_args__ = (
        CheckConstraint(
            "isbn_match_confidence IN ('exact', 'fuzzy', 'none')",
            name="ck_books_isbn_match_confidence",
        ),
        CheckConstraint(
            "stock_status IN ('instock', 'outofstock', 'onbackorder')",
            name="ck_books_stock_status",
        ),
        CheckConstraint(
            "book_format IS NULL OR book_format IN ('Paperback', 'Hardcover', 'eBook', 'Other')",
            name="ck_books_book_format",
        ),
        Index("ux_books_source_id", "source_id", unique=True),
        Index("ux_books_slug", "slug", unique=True),
        Index("ix_books_is_published", "is_published"),
        Index("ix_books_isbn", "isbn"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    source_id: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    slug: Mapped[str] = mapped_column(String(500), nullable=False)
    author: Mapped[str | None] = mapped_column(Text)
    isbn: Mapped[str | None] = mapped_column(String(32))
    isbn_match_confidence: Mapped[str | None] = mapped_column(String(10))
    sku: Mapped[str | None] = mapped_column(String(64))
    language: Mapped[str | None] = mapped_column(String(64))
    edition: Mapped[str | None] = mapped_column(String(120))
    book_format: Mapped[str | None] = mapped_column(String(120))
    description_html: Mapped[str | None] = mapped_column(Text)
    price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    regular_price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    stock_status: Mapped[str] = mapped_column(String(20), server_default="outofstock")
    stock_quantity: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    total_sales: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    cover_image_path: Mapped[str | None] = mapped_column(String(500))
    published_at: Mapped[date | None] = mapped_column(Date)
    is_published: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))
    source_url: Mapped[str | None] = mapped_column(Text)

    # Per-field public-page visibility. Admin always sees/edits the real
    # value regardless; the public API nulls a field when its flag is
    # false (see routers/books.py) — "hidden" means not sent, not just not
    # rendered. Every existing row defaults to `true` (fully visible), so
    # this migration never changes what the public site shows.
    title_visible: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    author_visible: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    book_format_visible: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    edition_visible: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    isbn_visible: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    language_visible: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    cover_visible: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Order(Base):
    """A checkout attempt. Created with status AWAITING_PAYMENT — no payment
    gateway exists yet, so this is as far as the flow goes. `status` is a
    plain string (no CHECK constraint): the full lifecycle belongs to a
    future admin milestone, not this one, and constraining it now would just
    mean another migration to loosen it later.
    """

    __tablename__ = "orders"
    __table_args__ = (
        Index("ix_orders_created_at", "created_at"),
        Index("ix_orders_status", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    customer_name: Mapped[str] = mapped_column(String(255))
    customer_email: Mapped[str] = mapped_column(String(320))
    customer_phone: Mapped[str] = mapped_column(String(32))
    address_line1: Mapped[str] = mapped_column(String(255))
    address_line2: Mapped[str | None] = mapped_column(String(255))
    address_city: Mapped[str] = mapped_column(String(120))
    address_state: Mapped[str] = mapped_column(String(120))
    address_postal_code: Mapped[str] = mapped_column(String(20))
    address_country: Mapped[str] = mapped_column(String(120), server_default="India")
    status: Mapped[str] = mapped_column(String(32), server_default="AWAITING_PAYMENT")
    total: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    source_ip: Mapped[str | None] = mapped_column(INET)
    user_agent: Mapped[str | None] = mapped_column(Text)

    items: Mapped[list[OrderItem]] = relationship(
        back_populates="order", cascade="all, delete-orphan", order_by="OrderItem.created_at"
    )


class OrderItem(Base):
    """One line of an order, with a point-in-time snapshot of title/price —
    so the order record stays historically accurate even if the book's
    catalogue listing (price, title) changes later."""

    __tablename__ = "order_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_order_items_quantity_positive"),
        Index("ix_order_items_order_id", "order_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("orders.id"), nullable=False
    )
    book_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("books.id"))
    title_snapshot: Mapped[str] = mapped_column(String(500))
    unit_price_snapshot: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    quantity: Mapped[int] = mapped_column(Integer)
    line_total: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    order: Mapped[Order] = relationship(back_populates="items")


class Admin(Base):
    """The single admin account. Created only via `python -m
    app.scripts.create_admin` (interactive prompts) — never seeded by a
    migration and never hardcoded, so no credential ever lives in source
    control. `password_hash` is Argon2id; the raw password is never stored.
    """

    __tablename__ = "admins"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    username: Mapped[str] = mapped_column(String(120), unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    failed_login_attempts: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class AdminSession(Base):
    """A server-side, revocable login session. The cookie carries only the
    random opaque token; `token_hash` (sha256 of that token) is what's
    stored, so a DB leak alone can't be replayed as a valid session. Logout
    deletes the row outright — real revocation, not just clearing a cookie.
    """

    __tablename__ = "admin_sessions"
    __table_args__ = (Index("ix_admin_sessions_expires_at", "expires_at"),)

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    admin_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    source_ip: Mapped[str | None] = mapped_column(INET)
    user_agent: Mapped[str | None] = mapped_column(Text)


class AuditLog(Base):
    """One row per admin-initiated change to a book or order. Written in the
    same transaction as the change itself (see `services/audit.py`), so a
    change can never happen without being logged. `before`/`after` are
    partial JSON snapshots — only the fields that actually changed."""

    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_logs_entity", "entity_type", "entity_id"),
        Index("ix_audit_logs_created_at", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    admin_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("admins.id"), nullable=False
    )
    action: Mapped[str] = mapped_column(String(64))
    entity_type: Mapped[str] = mapped_column(String(32))
    entity_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True))
    before: Mapped[dict | None] = mapped_column(JSONB)
    after: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class CustomerRegistration(Base):
    """A public customer-registration submission, awaiting admin review.

    No password: this is a registration/lead record, not an account-login
    system. The partial unique index below is the anti-repeat-submission
    guard — it only covers *active* statuses, so a customer whose earlier
    registration was rejected can submit again later without being
    permanently locked out by their own email address.
    """

    __tablename__ = "customer_registrations"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'in_progress', 'approved', 'rejected')",
            name="ck_registrations_status",
        ),
        Index(
            "ux_registrations_active_email",
            text("lower(email)"),
            unique=True,
            postgresql_where=text("status IN ('pending', 'in_progress', 'approved')"),
        ),
        Index("ix_registrations_status", "status"),
        Index("ix_registrations_created_at", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    full_name: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(320))
    phone: Mapped[str] = mapped_column(String(32))
    address_line1: Mapped[str] = mapped_column(String(255))
    city: Mapped[str] = mapped_column(String(120))
    state: Mapped[str] = mapped_column(String(120))
    country: Mapped[str] = mapped_column(String(120))
    postal_code: Mapped[str] = mapped_column(String(20))
    consent_privacy_policy: Mapped[bool] = mapped_column(Boolean, nullable=False)
    status: Mapped[str] = mapped_column(String(20), server_default="pending")
    admin_notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    source_ip: Mapped[str | None] = mapped_column(INET)
    user_agent: Mapped[str | None] = mapped_column(Text)
