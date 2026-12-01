"""Schemas for admin auth (POST /api/v1/admin/login, /logout, GET /me) and
the read-only dashboard summary."""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

Str120 = Annotated[str, Field(min_length=1, max_length=120)]


class AdminLoginRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    username: Str120
    password: Annotated[str, Field(min_length=1, max_length=200)]


class AdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    last_login_at: datetime | None


class AdminOrderSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    customer_name: str
    customer_email: str
    status: str
    total: Decimal
    created_at: datetime


class AdminDashboardSummary(BaseModel):
    total_books: int
    published_books: int
    unpublished_books: int
    out_of_stock_books: int
    total_orders: int
    orders_awaiting_payment: int
    total_customers: int
    pending_registrations: int
    in_progress_registrations: int
    approved_registrations: int
    rejected_registrations: int
    recent_orders: list[AdminOrderSummary]
