"""One-off backfill for `books.edition` / `books.book_format`.

Deliberately separate from `import_books.py`: the importer must never invent
a value, and re-running it must stay idempotent against the source export,
which has no edition/format field at all. This script instead hardcodes the
single value that source data actually establishes — the title of
`emerging-innovative-research-in-science-and-technology-second-edition-2024`
literally reads "(Second Edition - 2024)" — and leaves every other book's
`edition`/`book_format` as NULL (rendered as "Not specified" by the
frontend), because no source (WooCommerce export, manual insert, ISBN
report) establishes a value for them. Safe to re-run: it's a plain UPDATE by
slug, not an insert.

Usage (from backend/, with the project's venv active):
    python -m app.scripts.backfill_book_highlights
"""
from __future__ import annotations

import asyncio

from sqlalchemy import update

from app.db import SessionLocal
from app.models import Book

EDITION_BY_SLUG = {
    "emerging-innovative-research-in-science-and-technology-second-edition-2024": "Second Edition",
}


async def run() -> None:
    async with SessionLocal() as session:
        for slug, edition in EDITION_BY_SLUG.items():
            result = await session.execute(
                update(Book).where(Book.slug == slug).values(edition=edition)
            )
            print(f"{slug}: {result.rowcount} row(s) updated -> edition={edition!r}")
        await session.commit()


def main() -> None:
    asyncio.run(run())


if __name__ == "__main__":
    main()
