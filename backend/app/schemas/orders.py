"""Request/response schemas for POST /api/v1/orders (checkout).

No payment gateway exists: a created order is always `AWAITING_PAYMENT`.
The server never trusts client-sent prices — `OrderItemRequest` carries only
`book_id` + `quantity`; price/title snapshots are filled in from the live
`Book` row by the order-creation service.
"""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

Str120 = Annotated[str, Field(min_length=1, max_length=120)]
Str255 = Annotated[str, Field(min_length=1, max_length=255)]
Phone = Annotated[str, Field(min_length=7, max_length=32)]
PostalCode = Annotated[str, Field(min_length=3, max_length=20)]


class DeliveryAddress(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    line1: Str255
    line2: str | None = Field(None, max_length=255)
    city: Str120
    state: Str120
    postal_code: PostalCode
    country: Str120 = "India"


class OrderItemRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    book_id: UUID
    quantity: int = Field(ge=1, le=999)


class OrderCreateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    website: str = Field("", max_length=200)  # honeypot; checked in the handler

    customer_name: Str120
    customer_email: EmailStr
    customer_phone: Phone
    address: DeliveryAddress
    items: list[OrderItemRequest] = Field(min_length=1, max_length=50)

    @property
    def is_bot(self) -> bool:
        return bool(self.website.strip())


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    book_id: UUID
    title_snapshot: str
    unit_price_snapshot: Decimal
    quantity: int
    line_total: Decimal


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    status: str
    total: Decimal
    customer_name: str
    customer_email: str
    created_at: datetime
    items: list[OrderItemOut]
