"""GET /api/v1/books, GET /api/v1/books/{slug} — read-only public catalogue.

Published-only by design: `is_published` gates both the list and the
single-book lookup, so an unpublished row is invisible to the public API
even if its slug is guessed.
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import Book
from app.schemas.books import BookDetail, BookList, BookSummary
from app.services.isbn import format_isbn13
from app.services.isbn import isbn_verification as compute_isbn_verification

router = APIRouter()

MAX_PAGE_SIZE = 100


@router.get("/books", response_model=BookList)
async def list_books(
    limit: int = Query(24, ge=1, le=MAX_PAGE_SIZE),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> BookList:
    published = select(Book).where(Book.is_published.is_(True))

    total = (
        await db.execute(select(func.count()).select_from(published.subquery()))
    ).scalar_one()

    rows = (
        (
            await db.execute(
                published.order_by(Book.published_at.desc().nullslast(), Book.title)
                .limit(limit)
                .offset(offset)
            )
        )
        .scalars()
        .all()
    )

    return BookList(
        items=[
            BookSummary.model_validate(
                {
                    "id": row.id,
                    "title": row.title,
                    "slug": row.slug,
                    "author": row.author if row.author_visible else None,
                    "isbn": row.isbn if row.isbn_visible else None,
                    "isbn_formatted": format_isbn13(row.isbn) if row.isbn_visible else None,
                    "price": row.price,
                    "regular_price": row.regular_price,
                    "stock_status": row.stock_status,
                    "stock_quantity": row.stock_quantity,
                    "cover_image_path": row.cover_image_path if row.cover_visible else None,
                    "published_at": row.published_at,
                }
            )
            for row in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/books/{slug}", response_model=BookDetail)
async def get_book(slug: str, db: AsyncSession = Depends(get_db)) -> BookDetail:
    row = (
        await db.execute(
            select(Book).where(Book.slug == slug, Book.is_published.is_(True))
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(404, "Book not found")

    # Computed from the real isbn (admin-truth) before any hiding is applied.
    verification = await compute_isbn_verification(db, row)
    if not row.isbn_visible:
        verification = "missing"

    return BookDetail.model_validate(
        {
            "id": row.id,
            "title": row.title,
            "slug": row.slug,
            "author": row.author if row.author_visible else None,
            "price": row.price,
            "regular_price": row.regular_price,
            "stock_status": row.stock_status,
            "stock_quantity": row.stock_quantity,
            "cover_image_path": row.cover_image_path if row.cover_visible else None,
            "published_at": row.published_at,
            "isbn": row.isbn if row.isbn_visible else None,
            "isbn_formatted": format_isbn13(row.isbn) if row.isbn_visible else None,
            "isbn_match_confidence": row.isbn_match_confidence,
            "language": row.language if row.language_visible else None,
            "edition": row.edition if row.edition_visible else None,
            "book_format": row.book_format if row.book_format_visible else None,
            "description_html": row.description_html,
            "source_url": row.source_url,
            "isbn_verification": verification,
            "title_visible": row.title_visible,
            "author_visible": row.author_visible,
            "book_format_visible": row.book_format_visible,
            "edition_visible": row.edition_visible,
            "isbn_visible": row.isbn_visible,
            "language_visible": row.language_visible,
            "cover_visible": row.cover_visible,
        }
    )
