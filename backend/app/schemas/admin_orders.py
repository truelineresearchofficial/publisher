"""Schemas for the admin order-management API.

`AdminOrderStatusUpdateRequest.status` intentionally does NOT accept "PAID"
as a value — the Literal type only has AWAITING_PAYMENT and CANCELLED, so a
request trying to set PAID fails schema validation (422) before any
transition logic even runs. PAID is reserved for a future, separate code
path driven by a verified payment integration, not this admin endpoint.
"""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.schemas.orders import OrderItemOut

AdminSettableStatus = Literal["AWAITING_PAYMENT", "CANCELLED"]


class AdminOrderListItem(BaseModel):
    id: UUID
    customer_name: str
    customer_email: str
    status: str
    total: Decimal
    item_count: int
    created_at: datetime


class AdminOrderListResponse(BaseModel):
    items: list[AdminOrderListItem]
    total: int
    limit: int
    offset: int


class AdminOrderDetail(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    status: str
    total: Decimal
    customer_name: str
    customer_email: str
    customer_phone: str
    address_line1: str
    address_line2: str | None
    address_city: str
    address_state: str
    address_postal_code: str
    address_country: str
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemOut]


class AdminOrderStatusUpdateRequest(BaseModel):
    status: AdminSettableStatus


class AuditLogEntry(BaseModel):
    id: UUID
    admin_username: str
    action: str
    entity_type: str
    entity_id: UUID
    before: dict | None
    after: dict | None
    created_at: datetime


class AuditLogResponse(BaseModel):
    items: list[AuditLogEntry]
    total: int
    limit: int
    offset: int
