"""ISBN normalization + verification-status classification.

Shared by the public catalogue (`routers/books.py`) and the admin book
create/update paths (`services/books_admin.py`) so "what counts as a
trustworthy ISBN" is defined exactly once.
"""
from __future__ import annotations

from uuid import UUID

import isbnlib
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Book


async def bulk_isbn_verification(db: AsyncSession, books: list[Book]) -> dict[UUID, str]:
    """Same classification as `isbn_verification`, computed for a whole page
    of books in one duplicate-detecting query instead of one query per row —
    used by the admin list endpoint."""
    isbns = {b.isbn for b in books if b.isbn}
    duplicated: set[str] = set()
    if isbns:
        rows = (
            await db.execute(
                select(Book.isbn)
                .where(Book.isbn.in_(isbns))
                .group_by(Book.isbn)
                .having(func.count() > 1)
            )
        ).scalars().all()
        duplicated = set(rows)

    result: dict[UUID, str] = {}
    for book in books:
        if not book.isbn:
            result[book.id] = "missing"
        elif (
            book.isbn_match_confidence == "fuzzy"
            or book.isbn in duplicated
            or not is_valid_isbn13_checksum(book.isbn)
        ):
            result[book.id] = "unresolved"
        else:
            result[book.id] = "verified"
    return result

VerificationStatus = str  # "verified" | "unresolved" | "missing"


def normalize_isbn(raw: str) -> str:
    """Strip everything but digits. Callers validate the resulting length."""
    return "".join(ch for ch in raw if ch.isdigit())


def is_valid_isbn13_checksum(raw: str) -> bool:
    """True iff `raw` normalizes to exactly 13 digits whose final digit is
    the correct ISBN-13 check digit (ISO 2108 modulo-10, weights 1/3)."""
    digits = normalize_isbn(raw)
    if len(digits) != 13:
        return False
    total = sum(int(d) if i % 2 == 0 else int(d) * 3 for i, d in enumerate(digits[:12]))
    check = (10 - total % 10) % 10
    return str(check) == digits[12]


def format_isbn13(raw: str | None) -> str | None:
    """Hyphenate into the standard 5-part ISBN-13 shape (prefix-group-
    registrant-publication-check) using `isbnlib`'s bundled official
    registration-group/registrant range data — never guessed boundaries.

    Falls back to the plain digits (never fabricates hyphen positions, never
    raises) when the value isn't masked by `isbnlib` — e.g. a checksum that
    doesn't verify, or a registrant range it doesn't recognize."""
    if not raw:
        return None
    digits = normalize_isbn(raw)
    if len(digits) != 13:
        return None
    try:
        return isbnlib.mask(digits) or digits
    except Exception:
        return digits


async def isbn_verification(db: AsyncSession, book: Book) -> VerificationStatus:
    """'missing' / 'unresolved' / 'verified'.

    'unresolved' covers a fuzzy source match, a checksum that doesn't verify,
    AND an ISBN that's also assigned to a different book — two books can't
    genuinely share one ISBN, so either assignment is unreliable until a
    human resolves it.
    """
    if not book.isbn:
        return "missing"
    if book.isbn_match_confidence == "fuzzy":
        return "unresolved"
    if not is_valid_isbn13_checksum(book.isbn):
        return "unresolved"
    if await isbn_used_elsewhere(db, book.isbn, exclude_book_id=book.id):
        return "unresolved"
    return "verified"


async def isbn_used_elsewhere(db: AsyncSession, isbn: str, *, exclude_book_id: UUID | None) -> bool:
    """True if some *other* book already has this exact ISBN value.

    `exclude_book_id=None` (the create-a-new-book case) checks against every
    existing book, since there's no "self" to exclude yet.
    """
    query = select(func.count()).select_from(Book).where(Book.isbn == isbn)
    if exclude_book_id is not None:
        query = query.where(Book.id != exclude_book_id)
    return (await db.execute(query)).scalar_one() > 0
