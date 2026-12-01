"""Customer registration: public intake + admin review.

`create_registration`'s duplicate guard relies entirely on the database's
partial unique index (`ux_registrations_active_email`, see `models.py`) —
not a pre-check SELECT — so a race between two concurrent submissions from
the same email can't both slip through.
"""
from __future__ import annotations

from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import CustomerRegistration
from app.schemas.registrations import AdminRegistrationUpdateRequest, RegistrationCreateRequest
from app.services.audit import record_change


class RegistrationNotFoundError(Exception):
    pass


class DuplicateActiveRegistrationError(Exception):
    """Raised when this email already has a pending/in_progress/approved
    registration — translated to a 409 by the router."""


async def create_registration(
    db: AsyncSession,
    payload: RegistrationCreateRequest,
    source_ip: str | None,
    user_agent: str | None,
) -> CustomerRegistration:
    registration = CustomerRegistration(
        full_name=payload.full_name,
        email=str(payload.email),
        phone=payload.phone,
        address_line1=payload.address_line1,
        city=payload.city,
        state=payload.state,
        country=payload.country,
        postal_code=payload.postal_code,
        consent_privacy_policy=payload.consent_privacy_policy,
        source_ip=source_ip,
        user_agent=user_agent,
    )
    db.add(registration)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise DuplicateActiveRegistrationError() from exc

    await db.refresh(registration)
    return registration


async def update_registration(
    db: AsyncSession,
    registration_id: UUID,
    payload: AdminRegistrationUpdateRequest,
    admin_id: UUID,
) -> CustomerRegistration:
    registration = await db.get(CustomerRegistration, registration_id)
    if registration is None:
        raise RegistrationNotFoundError(f"Registration {registration_id} not found.")

    before: dict = {}
    after: dict = {}

    if payload.status is not None and payload.status != registration.status:
        before["status"] = registration.status
        after["status"] = payload.status
        registration.status = payload.status

    if payload.admin_notes is not None and payload.admin_notes != registration.admin_notes:
        before["admin_notes"] = registration.admin_notes
        after["admin_notes"] = payload.admin_notes
        registration.admin_notes = payload.admin_notes

    if after:
        record_change(
            db,
            admin_id=admin_id,
            action="registration.updated",
            entity_type="registration",
            entity_id=registration.id,
            before=before,
            after=after,
        )
        await db.commit()
        await db.refresh(registration)

    return registration


async def delete_registration(db: AsyncSession, registration_id: UUID, admin_id: UUID) -> None:
    """Permanently remove a customer registration.

    Nothing else in the schema has a foreign key to `customer_registrations`
    (it's a standalone lead record, not an account), so this never cascades
    into orders or books. The audit log entry is written in the same
    transaction as the delete — `AuditLog.entity_id` is a plain UUID column,
    not a foreign key, so the log row stays valid and readable after the
    registration it describes is gone.
    """
    registration = await db.get(CustomerRegistration, registration_id)
    if registration is None:
        raise RegistrationNotFoundError(f"Registration {registration_id} not found.")

    before = {
        "full_name": registration.full_name,
        "email": registration.email,
        "phone": registration.phone,
        "status": registration.status,
    }

    record_change(
        db,
        admin_id=admin_id,
        action="registration.deleted",
        entity_type="registration",
        entity_id=registration.id,
        before=before,
        after={},
    )
    await db.delete(registration)
    await db.commit()
