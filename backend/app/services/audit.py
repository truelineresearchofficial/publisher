"""Audit logging for admin-initiated changes. Callers add the AuditLog row
to the same session/transaction as the actual change and commit once — see
`services/books.py` and `services/orders_admin.py` — so a change can never
be persisted without a corresponding log entry."""
from __future__ import annotations

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog


def record_change(
    db: AsyncSession,
    *,
    admin_id: UUID,
    action: str,
    entity_type: str,
    entity_id: UUID,
    before: dict,
    after: dict,
) -> None:
    db.add(
        AuditLog(
            admin_id=admin_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            before=before,
            after=after,
        )
    )
