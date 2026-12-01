"""Admin inventory: GET/POST /api/v1/admin/books, GET/PATCH
/api/v1/admin/books/{id}, POST /api/v1/admin/books/{id}/cover.
Every route requires `require_admin`.
"""
from __future__ import annotations

import os
import uuid
from uuid import UUID

import structlog
from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.deps import require_admin
from app.models import Book
from app.schemas.admin_books import (
    AdminBookCreateRequest,
    AdminBookListResponse,
    AdminBookOut,
    AdminBookUpdateRequest,
    StockStatus,
)
from app.services.books_admin import BookNotFoundError, create_book, set_book_cover, update_book
from app.services.isbn import bulk_isbn_verification, format_isbn13, isbn_verification

router = APIRouter()
log = structlog.get_logger()

MAX_PAGE_SIZE = 200
ALLOWED_COVER_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}
COVER_EXT_BY_CONTENT_TYPE = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


async def _to_out(db: AsyncSession, book: Book) -> AdminBookOut:
    verification = await isbn_verification(db, book)
    return AdminBookOut.model_validate({**_book_dict(book), "isbn_verification": verification})


def _book_dict(book: Book) -> dict:
    return {
        "id": book.id,
        "source_id": book.source_id,
        "title": book.title,
        "slug": book.slug,
        "author": book.author,
        "isbn": book.isbn,
        "isbn_formatted": format_isbn13(book.isbn),
        "isbn_match_confidence": book.isbn_match_confidence,
        "edition": book.edition,
        "book_format": book.book_format,
        "language": book.language,
        "price": book.price,
        "regular_price": book.regular_price,
        "stock_status": book.stock_status,
        "stock_quantity": book.stock_quantity,
        "is_published": book.is_published,
        "cover_image_path": book.cover_image_path,
        "updated_at": book.updated_at,
        "title_visible": book.title_visible,
        "author_visible": book.author_visible,
        "book_format_visible": book.book_format_visible,
        "edition_visible": book.edition_visible,
        "isbn_visible": book.isbn_visible,
        "language_visible": book.language_visible,
        "cover_visible": book.cover_visible,
    }


@router.get(
    "/admin/books", response_model=AdminBookListResponse, dependencies=[Depends(require_admin)]
)
async def list_admin_books(
    limit: int = Query(100, ge=1, le=MAX_PAGE_SIZE),
    offset: int = Query(0, ge=0),
    q: str | None = Query(None, max_length=200),
    is_published: bool | None = Query(None),
    stock_status: StockStatus | None = Query(None),
    db: AsyncSession = Depends(get_db),
) -> AdminBookListResponse:
    query = select(Book)
    count_query = select(func.count()).select_from(Book)

    if q:
        like = f"%{q}%"
        clause = or_(Book.title.ilike(like), Book.author.ilike(like), Book.isbn.ilike(like))
        query = query.where(clause)
        count_query = count_query.where(clause)
    if is_published is not None:
        query = query.where(Book.is_published.is_(is_published))
        count_query = count_query.where(Book.is_published.is_(is_published))
    if stock_status is not None:
        query = query.where(Book.stock_status == stock_status)
        count_query = count_query.where(Book.stock_status == stock_status)

    total = (await db.execute(count_query)).scalar_one()
    rows = (
        (await db.execute(query.order_by(Book.source_id).limit(limit).offset(offset)))
        .scalars()
        .all()
    )
    verifications = await bulk_isbn_verification(db, rows)

    return AdminBookListResponse(
        items=[
            AdminBookOut.model_validate({**_book_dict(b), "isbn_verification": verifications[b.id]})
            for b in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/admin/books/{book_id}", response_model=AdminBookOut, dependencies=[Depends(require_admin)]
)
async def get_admin_book(book_id: UUID, db: AsyncSession = Depends(get_db)) -> AdminBookOut:
    book = await db.get(Book, book_id)
    if book is None:
        raise HTTPException(404, "Book not found")
    return await _to_out(db, book)


@router.post("/admin/books", response_model=AdminBookOut, status_code=201)
async def post_admin_book(
    payload: AdminBookCreateRequest = Body(...),
    db: AsyncSession = Depends(get_db),
    admin=Depends(require_admin),
) -> AdminBookOut:
    book = await create_book(db, payload, admin.id)
    log.info("admin_book_created", book_id=str(book.id), admin_id=str(admin.id))
    return await _to_out(db, book)


@router.patch("/admin/books/{book_id}", response_model=AdminBookOut)
async def patch_admin_book(
    book_id: UUID,
    payload: AdminBookUpdateRequest = Body(...),
    db: AsyncSession = Depends(get_db),
    admin=Depends(require_admin),
) -> AdminBookOut:
    try:
        book = await update_book(db, book_id, payload, admin.id)
    except BookNotFoundError as exc:
        raise HTTPException(404, str(exc)) from exc

    log.info("admin_book_updated", book_id=str(book_id), admin_id=str(admin.id))
    return await _to_out(db, book)


@router.post("/admin/books/{book_id}/cover", response_model=AdminBookOut)
async def post_admin_book_cover(
    book_id: UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    admin=Depends(require_admin),
) -> AdminBookOut:
    if file.content_type not in ALLOWED_COVER_CONTENT_TYPES:
        raise HTTPException(415, "Cover must be a JPEG, PNG, or WEBP image.")

    body = await file.read()
    if len(body) > settings.max_cover_upload_bytes:
        raise HTTPException(413, "Cover image is too large.")

    os.makedirs(settings.upload_dir, exist_ok=True)
    ext = COVER_EXT_BY_CONTENT_TYPE[file.content_type]
    filename = f"{uuid.uuid4().hex}{ext}"
    with open(os.path.join(settings.upload_dir, filename), "wb") as f:
        f.write(body)

    try:
        book = await set_book_cover(db, book_id, f"/api/uploads/covers/{filename}", admin.id)
    except BookNotFoundError as exc:
        raise HTTPException(404, str(exc)) from exc

    log.info("admin_book_cover_updated", book_id=str(book_id), admin_id=str(admin.id))
    return await _to_out(db, book)
