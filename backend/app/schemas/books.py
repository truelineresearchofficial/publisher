"""Response schemas for the read-only public catalogue (GET /api/v1/books)."""
from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class BookSummary(BaseModel):
    """One row in the public catalogue listing.

    `isbn` stays the raw normalized digits (unchanged, for search/back-compat);
    `isbn_formatted` is the standard hyphenated ISBN-13 shape computed by the
    router from real registration-group/registrant range data (see
    `services/isbn.format_isbn13`) — never a guessed hyphen position. It's
    `None` whenever `isbn` is `None`.
    """

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    slug: str
    author: str | None
    isbn: str | None
    isbn_formatted: str | None
    price: Decimal | None
    regular_price: Decimal | None
    stock_status: str
    stock_quantity: int
    cover_image_path: str | None
    published_at: date | None


class BookDetail(BookSummary):
    """Full record for GET /api/v1/books/{slug}.

    `isbn_verification` is computed per-request by the router (not stored):
    'missing' (no isbn), 'unresolved' (fuzzy match, or the isbn is also
    assigned to a different book — two books can't genuinely share one ISBN,
    so either assignment is unreliable), or 'verified' (exact match, unique
    across the catalogue).

    The `*_visible` flags mirror the admin-set columns on `Book`. The router
    already nulls out a field's own value when its flag is false — hidden
    means "not sent," not just "the official frontend chooses not to render
    it" — so these flags exist for the frontend to tell "hidden" apart from
    "visible but genuinely unknown" (which still renders "Not specified").
    `title` itself is never nulled (`title_visible` only controls the
    redundant Product-Highlights row, never the page heading/cart/checkout).
    """

    isbn_match_confidence: str | None
    language: str | None
    edition: str | None
    book_format: str | None
    description_html: str | None
    source_url: str | None
    isbn_verification: Literal["verified", "unresolved", "missing"]
    title_visible: bool
    author_visible: bool
    book_format_visible: bool
    edition_visible: bool
    isbn_visible: bool
    language_visible: bool
    cover_visible: bool


class BookList(BaseModel):
    items: list[BookSummary]
    total: int
    limit: int
    offset: int
