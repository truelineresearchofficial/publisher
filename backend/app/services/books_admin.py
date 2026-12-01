"""Admin inventory management: create a book, edit any of its fields,
replace its cover, and read with the same computed ISBN-verification status
the public catalogue shows.

Every mutation here follows the same sequence established in the admin
orders service: validate -> apply -> write the audit log row -> commit once.
`create_book`/`update_book` never touch `stock_quantity` implicitly — it only
changes when an admin explicitly sets it, exactly like the public importer's
"admin-owned from first insert on" rule.
"""
from __future__ import annotations

import re
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Book
from app.schemas.admin_books import AdminBookCreateRequest, AdminBookUpdateRequest
from app.services.audit import record_change

UPDATABLE_FIELDS = (
    "title",
    "author",
    "isbn",
    "edition",
    "book_format",
    "price",
    "regular_price",
    "stock_quantity",
    "stock_status",
    "is_published",
    "title_visible",
    "author_visible",
    "book_format_visible",
    "edition_visible",
    "isbn_visible",
    "language_visible",
    "cover_visible",
)


class BookNotFoundError(Exception):
    pass


def _json_safe(value: Any) -> Any:
    """Audit `before`/`after` land in a JSONB column — Decimal isn't
    natively JSON-serializable, so stringify it; everything else passes
    through unchanged."""
    return str(value) if isinstance(value, Decimal) else value


def _slugify(title: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return slug or "book"


async def _unique_slug(db: AsyncSession, base_slug: str) -> str:
    candidate = base_slug
    suffix = 2
    while (
        await db.execute(select(func.count()).select_from(Book).where(Book.slug == candidate))
    ).scalar_one() > 0:
        candidate = f"{base_slug}-{suffix}"
        suffix += 1
    return candidate


async def _next_source_id(db: AsyncSession) -> int:
    """Admin-created books live in a source_id namespace that can never
    collide with the imported WooCommerce ids (all < 20000 in the recovered
    export) or the manually-inserted batch (19001-19006) — starting well
    clear of both and counting up."""
    current_max = (await db.execute(select(func.max(Book.source_id)))).scalar_one()
    return max(current_max or 0, 100_000) + 1


async def create_book(db: AsyncSession, payload: AdminBookCreateRequest, admin_id: UUID) -> Book:
    base_slug = _slugify(payload.title)
    slug = await _unique_slug(db, base_slug)
    source_id = await _next_source_id(db)

    book = Book(
        source_id=source_id,
        title=payload.title,
        slug=slug,
        author=payload.author,
        isbn=payload.isbn,
        isbn_match_confidence="exact" if payload.isbn else "none",
        edition=payload.edition,
        book_format=payload.book_format,
        language=payload.language,
        price=payload.price,
        regular_price=payload.regular_price,
        stock_quantity=payload.stock_quantity,
        stock_status=payload.stock_status,
        is_published=payload.is_published,
        title_visible=payload.title_visible,
        author_visible=payload.author_visible,
        book_format_visible=payload.book_format_visible,
        edition_visible=payload.edition_visible,
        isbn_visible=payload.isbn_visible,
        language_visible=payload.language_visible,
        cover_visible=payload.cover_visible,
    )
    db.add(book)
    await db.flush()  # assigns book.id before the audit row references it

    record_change(
        db,
        admin_id=admin_id,
        action="book.created",
        entity_type="book",
        entity_id=book.id,
        before={},
        after={field: _json_safe(getattr(book, field)) for field in UPDATABLE_FIELDS},
    )
    await db.commit()
    await db.refresh(book)
    return book


async def update_book(
    db: AsyncSession, book_id: UUID, payload: AdminBookUpdateRequest, admin_id: UUID
) -> Book:
    book = await db.get(Book, book_id)
    if book is None:
        raise BookNotFoundError(f"Book {book_id} not found.")

    before: dict = {}
    after: dict = {}

    # `field in payload.model_fields_set` (not `getattr(...) is None`) so an
    # explicitly-sent `null` (e.g. clearing `book_format`, which can't be
    # cleared via `""` since it's a Literal type) is distinguishable from a
    # field the admin never touched at all — both parse to Python `None`,
    # but only the former should ever overwrite a saved value.
    for field in UPDATABLE_FIELDS:
        if field not in payload.model_fields_set:
            continue
        new_value = getattr(payload, field)
        current_value = getattr(book, field)
        if new_value != current_value:
            before[field] = _json_safe(current_value)
            after[field] = _json_safe(new_value)
            setattr(book, field, new_value)

    if "isbn" in after:
        new_confidence = "exact" if after["isbn"] else "none"
        if new_confidence != book.isbn_match_confidence:
            before["isbn_match_confidence"] = book.isbn_match_confidence
            book.isbn_match_confidence = new_confidence
            after["isbn_match_confidence"] = new_confidence

    if after:
        record_change(
            db,
            admin_id=admin_id,
            action="book.updated",
            entity_type="book",
            entity_id=book.id,
            before=before,
            after=after,
        )
        await db.commit()
        await db.refresh(book)

    return book


async def set_book_cover(
    db: AsyncSession, book_id: UUID, cover_image_path: str, admin_id: UUID
) -> Book:
    book = await db.get(Book, book_id)
    if book is None:
        raise BookNotFoundError(f"Book {book_id} not found.")

    before = {"cover_image_path": book.cover_image_path}
    book.cover_image_path = cover_image_path
    record_change(
        db,
        admin_id=admin_id,
        action="book.cover_updated",
        entity_type="book",
        entity_id=book.id,
        before=before,
        after={"cover_image_path": cover_image_path},
    )
    await db.commit()
    await db.refresh(book)
    return book
