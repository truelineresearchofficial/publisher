"""One-off data correction for "Integrated Ergonomics for Physiotherapist's
Healing Through Design" (slug
`integrated-ergonomics-for-physiotherapists-healing-through-design`).

Two independent facts, both traced back to the original WooCommerce export
at `18533-Integrated-Ergonomics-for-Physiotherapists-Healing-Through-Design/book.json`:

1. `author` is recoverable, not invented: the structured `author` field in
   the export is `""` (so the importer correctly stored it as `NULL`), but
   the same file's `description_html` literally reads "Authors: Dr. P.
   Manikandan & Dr. Yeddu Lakshmi Narayana" — genuine source data that was
   never promoted to the structured column. Filled in here.
2. `isbn = "2345667756786"` is **not** original data — the export has
   `"isbn": "", "isbn_match": "none", "isbn_source": ""` (no ISBN was ever
   recovered for this book). That value was typed into the live admin edit
   form during manual testing and saved. Cleared back to NULL here rather
   than inventing a replacement, matching `isbn_match_confidence = "none"`.

Guarded, not a blind overwrite: only touches rows that still match the
exact broken state found (`author IS NULL` and `isbn` is the known test
value), so re-running this after a legitimate admin edit is a safe no-op
rather than clobbering a real correction someone made in between.

Usage (from backend/, with the project's venv active):
    python -m app.scripts.backfill_ergonomics_author
"""
from __future__ import annotations

import asyncio

from sqlalchemy import update

from app.db import SessionLocal
from app.models import Book

SLUG = "integrated-ergonomics-for-physiotherapists-healing-through-design"
RECOVERED_AUTHOR = "Dr. P. Manikandan & Dr. Yeddu Lakshmi Narayana"
BOGUS_TEST_ISBN = "2345667756786"


async def run() -> None:
    async with SessionLocal() as session:
        author_result = await session.execute(
            update(Book)
            .where(Book.slug == SLUG, Book.author.is_(None))
            .values(author=RECOVERED_AUTHOR)
        )
        print(f"author: {author_result.rowcount} row(s) updated -> {RECOVERED_AUTHOR!r}")

        isbn_result = await session.execute(
            update(Book)
            .where(Book.slug == SLUG, Book.isbn == BOGUS_TEST_ISBN)
            .values(isbn=None, isbn_match_confidence="none")
        )
        print(
            f"isbn: {isbn_result.rowcount} row(s) cleared "
            f"(removed test value {BOGUS_TEST_ISBN!r})"
        )

        await session.commit()


def main() -> None:
    asyncio.run(run())


if __name__ == "__main__":
    main()
