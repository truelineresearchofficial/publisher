"""POST /api/v1/registrations — the public customer-registration intake.

Returns only `{id}`: never echoes back stored personal data, even to the
submitter's own request — a public endpoint should never double as a way to
read back what you just wrote.
"""
from uuid import uuid4

import structlog
from fastapi import APIRouter, Body, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.limiter import limiter
from app.logging import hash_email
from app.schemas.registrations import RegistrationAck, RegistrationCreateRequest
from app.services.registrations import DuplicateActiveRegistrationError, create_registration

router = APIRouter()
log = structlog.get_logger()


@router.post("/registrations", status_code=201, response_model=RegistrationAck)
@limiter.limit(settings.rate_limit_registration)
async def create_registration_route(
    request: Request,
    payload: RegistrationCreateRequest = Body(...),
    db: AsyncSession = Depends(get_db),
) -> RegistrationAck:
    # Honeypot: indistinguishable success, no persistence.
    if payload.is_bot:
        log.info("honeypot_drop", form_type="registration")
        return RegistrationAck(id=str(uuid4()))

    source_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")

    try:
        registration = await create_registration(db, payload, source_ip, user_agent)
    except DuplicateActiveRegistrationError as exc:
        raise HTTPException(
            409, "You already have a registration in progress — we'll be in touch."
        ) from exc

    log.info("registration_created", email=hash_email(payload.email))
    return RegistrationAck(id=str(registration.id))
