"""GET /api/v1/admin/audit-log — read-only view of every book/order change
made through the admin API. Requires `require_admin`.
"""
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import require_admin
from app.models import Admin, AuditLog
from app.schemas.admin_orders import AuditLogEntry, AuditLogResponse

router = APIRouter()

MAX_PAGE_SIZE = 200


@router.get(
    "/admin/audit-log", response_model=AuditLogResponse, dependencies=[Depends(require_admin)]
)
async def list_audit_log(
    limit: int = Query(50, ge=1, le=MAX_PAGE_SIZE),
    offset: int = Query(0, ge=0),
    entity_type: Literal["book", "order", "registration"] | None = Query(None),
    entity_id: UUID | None = Query(None),
    db: AsyncSession = Depends(get_db),
) -> AuditLogResponse:
    base = select(AuditLog, Admin.username).join(Admin, Admin.id == AuditLog.admin_id)
    count_query = select(func.count()).select_from(AuditLog)
    if entity_type is not None:
        base = base.where(AuditLog.entity_type == entity_type)
        count_query = count_query.where(AuditLog.entity_type == entity_type)
    if entity_id is not None:
        base = base.where(AuditLog.entity_id == entity_id)
        count_query = count_query.where(AuditLog.entity_id == entity_id)

    total = (await db.execute(count_query)).scalar_one()
    rows = (
        await db.execute(base.order_by(AuditLog.created_at.desc()).limit(limit).offset(offset))
    ).all()

    return AuditLogResponse(
        items=[
            AuditLogEntry(
                id=log.id,
                admin_username=username,
                action=log.action,
                entity_type=log.entity_type,
                entity_id=log.entity_id,
                before=log.before,
                after=log.after,
                created_at=log.created_at,
            )
            for log, username in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )
