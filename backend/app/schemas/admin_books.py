"""Schemas for the admin inventory API (GET/POST/PATCH /api/v1/admin/books,
POST .../cover).

`AdminBookOut` exposes every field an admin can see or edit, plus the same
dynamically-computed `isbn_verification` the public catalogue shows (see
`app/services/isbn.py`) — so a duplicate-or-fuzzy ISBN shows up as a warning
in the admin list/detail/create/edit response without a separate flag.
"""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.services.isbn import normalize_isbn

StockStatus = Literal["instock", "outofstock", "onbackorder"]
BookFormat = Literal["Paperback", "Hardcover", "eBook", "Other"]

Str500 = Annotated[str, Field(min_length=1, max_length=500)]
OptionalStr120 = Annotated[str, Field(max_length=120)] | None
OptionalStr64 = Annotated[str, Field(max_length=64)] | None


def _validate_isbn(value: str | None) -> str | None:
    """Normalize to digits-only and require exactly 13, but only when a
    non-empty value is actually provided — never retroactively rejects an
    existing legacy hyphenated ISBN that isn't being touched."""
    if value is None:
        return None
    stripped = value.strip()
    if not stripped:
        return None
    digits = normalize_isbn(stripped)
    if len(digits) != 13:
        raise ValueError("ISBN must be exactly 13 digits.")
    return digits


class AdminBookOut(BaseModel):
    """Always the real, un-nulled values — the admin must always be able to
    see and edit every field regardless of its public visibility setting."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    source_id: int
    title: str
    slug: str
    author: str | None
    isbn: str | None
    isbn_formatted: str | None
    isbn_match_confidence: str | None
    edition: str | None
    book_format: str | None
    language: str | None
    price: Decimal | None
    regular_price: Decimal | None
    stock_status: StockStatus
    stock_quantity: int
    is_published: bool
    cover_image_path: str | None
    updated_at: datetime
    isbn_verification: Literal["verified", "unresolved", "missing"] = "missing"
    title_visible: bool
    author_visible: bool
    book_format_visible: bool
    edition_visible: bool
    isbn_visible: bool
    language_visible: bool
    cover_visible: bool


class AdminBookListResponse(BaseModel):
    items: list[AdminBookOut]
    total: int
    limit: int
    offset: int


class AdminBookUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: Str500 | None = None
    author: Annotated[str, Field(max_length=1000)] | None = None
    isbn: Annotated[str, Field(max_length=32)] | None = None
    edition: OptionalStr120 = None
    book_format: BookFormat | None = None
    price: Annotated[Decimal, Field(ge=0)] | None = None
    regular_price: Annotated[Decimal, Field(ge=0)] | None = None
    stock_quantity: Annotated[int, Field(ge=0, le=1_000_000)] | None = None
    stock_status: StockStatus | None = None
    is_published: bool | None = None
    title_visible: bool | None = None
    author_visible: bool | None = None
    book_format_visible: bool | None = None
    edition_visible: bool | None = None
    isbn_visible: bool | None = None
    language_visible: bool | None = None
    cover_visible: bool | None = None

    @field_validator("isbn")
    @classmethod
    def _normalize_isbn(cls, value: str | None) -> str | None:
        return _validate_isbn(value)

    @model_validator(mode="after")
    def _at_least_one_field(self) -> AdminBookUpdateRequest:
        # `model_fields_set`, not "is any field non-None" — a request that
        # explicitly clears a field to `null` (e.g. `book_format`, which has
        # no empty-string equivalent) has that field's value as `None` too,
        # but it *was* provided and must not be rejected as an empty PATCH.
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        return self


class AdminBookCreateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: Str500
    author: Annotated[str, Field(max_length=1000)] | None = None
    isbn: Annotated[str, Field(max_length=32)] | None = None
    edition: OptionalStr120 = None
    book_format: BookFormat | None = None
    language: OptionalStr64 = None
    price: Annotated[Decimal, Field(ge=0)] | None = None
    regular_price: Annotated[Decimal, Field(ge=0)] | None = None
    stock_quantity: Annotated[int, Field(ge=0, le=1_000_000)] = 0
    stock_status: StockStatus = "outofstock"
    is_published: bool = False
    title_visible: bool = True
    author_visible: bool = True
    book_format_visible: bool = True
    edition_visible: bool = True
    isbn_visible: bool = True
    language_visible: bool = True
    cover_visible: bool = True

    @field_validator("isbn")
    @classmethod
    def _normalize_isbn(cls, value: str | None) -> str | None:
        return _validate_isbn(value)
