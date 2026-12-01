"""Schemas for the public customer-registration intake
(POST /api/v1/registrations) and its admin-only management
(GET/PATCH /api/v1/admin/registrations...).

No password anywhere here — this is a registration/lead record for admin
review, not an account-login system. `admin_notes`/`AdminRegistrationOut`
are never reused by anything a public endpoint returns.
"""
from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator

RegistrationStatus = Literal["pending", "in_progress", "approved", "rejected"]

Str120 = Annotated[str, Field(min_length=1, max_length=120)]
Str255 = Annotated[str, Field(min_length=1, max_length=255)]


class RegistrationCreateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    website: str = Field("", max_length=200)  # honeypot; checked in the service

    full_name: Str255
    email: EmailStr
    phone: Annotated[str, Field(min_length=7, max_length=32)]
    address_line1: Str255
    city: Str120
    state: Str120
    country: Str120
    postal_code: Annotated[str, Field(min_length=3, max_length=20)]
    consent_privacy_policy: bool

    @model_validator(mode="after")
    def _must_consent(self) -> RegistrationCreateRequest:
        if self.consent_privacy_policy is not True:
            raise ValueError("You must agree to the Privacy Policy to register.")
        return self

    @property
    def is_bot(self) -> bool:
        return bool(self.website.strip())


class RegistrationAck(BaseModel):
    id: str
    status: Literal["received"] = "received"


class AdminRegistrationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    email: str
    phone: str
    address_line1: str
    city: str
    state: str
    country: str
    postal_code: str
    status: RegistrationStatus
    admin_notes: str | None
    created_at: datetime
    updated_at: datetime


class AdminRegistrationListResponse(BaseModel):
    items: list[AdminRegistrationOut]
    total: int
    limit: int
    offset: int


class AdminRegistrationUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    status: RegistrationStatus | None = None
    admin_notes: Annotated[str, Field(max_length=5000)] | None = None

    @model_validator(mode="after")
    def _at_least_one_field(self) -> AdminRegistrationUpdateRequest:
        if self.status is None and self.admin_notes is None:
            raise ValueError("Provide at least one of status, admin_notes.")
        return self
