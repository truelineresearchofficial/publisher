"""Admin customer-registration management: GET/PATCH /api/v1/admin/registrations...
Every route requires `require_admin` — the same boundary as every other
admin route, and the only "securely authorised" tier this system has, which
is also what gates the CSV export below.
"""
from __future__ import annotations

import csv
import io
from uuid import UUID

import structlog
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import require_admin
from app.models import CustomerRegistration
from app.schemas.registrations import (
    AdminRegistrationListResponse,
    AdminRegistrationOut,
    AdminRegistrationUpdateRequest,
    RegistrationStatus,
)
from app.services.registrations import (
    RegistrationNotFoundError,
    delete_registration,
    update_registration,
)

router = APIRouter()
log = structlog.get_logger()

MAX_PAGE_SIZE = 200
CSV_COLUMNS = (
    "full_name",
    "email",
    "phone",
    "city",
    "state",
    "country",
    "postal_code",
    "status",
    "created_at",
)


def _filtered_query(q: str | None, status: RegistrationStatus | None):
    query = select(CustomerRegistration)
    count_query = select(func.count()).select_from(CustomerRegistration)
    if q:
        like = f"%{q}%"
        clause = or_(
            CustomerRegistration.full_name.ilike(like),
            CustomerRegistration.email.ilike(like),
            CustomerRegistration.phone.ilike(like),
        )
        query = query.where(clause)
        count_query = count_query.where(clause)
    if status is not None:
        query = query.where(CustomerRegistration.status == status)
        count_query = count_query.where(CustomerRegistration.status == status)
    return query, count_query


@router.get(
    "/admin/registrations",
    response_model=AdminRegistrationListResponse,
    dependencies=[Depends(require_admin)],
)
async def list_admin_registrations(
    limit: int = Query(50, ge=1, le=MAX_PAGE_SIZE),
    offset: int = Query(0, ge=0),
    q: str | None = Query(None, max_length=200),
    status: RegistrationStatus | None = Query(None),
    db: AsyncSession = Depends(get_db),
) -> AdminRegistrationListResponse:
    query, count_query = _filtered_query(q, status)
    total = (await db.execute(count_query)).scalar_one()
    rows = (
        (
            await db.execute(
                query.order_by(CustomerRegistration.created_at.desc())
                .limit(limit)
                .offset(offset)
            )
        )
        .scalars()
        .all()
    )
    return AdminRegistrationListResponse(
        items=[AdminRegistrationOut.model_validate(r) for r in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/admin/registrations/export.csv",
    dependencies=[Depends(require_admin)],
)
async def export_admin_registrations(
    q: str | None = Query(None, max_length=200),
    status: RegistrationStatus | None = Query(None),
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    query, _ = _filtered_query(q, status)
    rows = (
        (await db.execute(query.order_by(CustomerRegistration.created_at.desc())))
        .scalars()
        .all()
    )

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(CSV_COLUMNS)
    for r in rows:
        writer.writerow([getattr(r, col) for col in CSV_COLUMNS])
    buffer.seek(0)

    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=registrations.csv"},
    )


@router.get(
    "/admin/registrations/{registration_id}",
    response_model=AdminRegistrationOut,
    dependencies=[Depends(require_admin)],
)
async def get_admin_registration(
    registration_id: UUID, db: AsyncSession = Depends(get_db)
) -> AdminRegistrationOut:
    row = await db.get(CustomerRegistration, registration_id)
    if row is None:
        raise HTTPException(404, "Registration not found")
    return AdminRegistrationOut.model_validate(row)


@router.patch("/admin/registrations/{registration_id}", response_model=AdminRegistrationOut)
async def patch_admin_registration(
    registration_id: UUID,
    payload: AdminRegistrationUpdateRequest = Body(...),
    db: AsyncSession = Depends(get_db),
    admin=Depends(require_admin),
) -> AdminRegistrationOut:
    try:
        registration = await update_registration(db, registration_id, payload, admin.id)
    except RegistrationNotFoundError as exc:
        raise HTTPException(404, str(exc)) from exc

    log.info(
        "admin_registration_updated", registration_id=str(registration_id), admin_id=str(admin.id)
    )
    return AdminRegistrationOut.model_validate(registration)


@router.delete(
    "/admin/registrations/{registration_id}",
    status_code=204,
)
async def delete_admin_registration(
    registration_id: UUID,
    db: AsyncSession = Depends(get_db),
    admin=Depends(require_admin),
) -> None:
    try:
        await delete_registration(db, registration_id, admin.id)
    except RegistrationNotFoundError as exc:
        raise HTTPException(404, str(exc)) from exc

    log.info(
        "admin_registration_deleted", registration_id=str(registration_id), admin_id=str(admin.id)
    )
