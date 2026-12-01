"""POST /api/v1/orders — checkout. Creates an order with status
AWAITING_PAYMENT; no payment gateway exists, so this is the end of the flow.

(Avoid `from __future__ import annotations` here, same reason as
`submissions.py`: it can confuse FastAPI's body/param classification for a
`Body(...)` model with BackgroundTasks-less dependencies — kept consistent
rather than re-verified per endpoint.)
"""
from datetime import UTC, datetime
from uuid import uuid4

import structlog
from fastapi import APIRouter, Body, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.limiter import limiter
from app.schemas.orders import OrderCreateRequest, OrderOut
from app.services.orders import OrderValidationError, create_order

router = APIRouter()
log = structlog.get_logger()


@router.post("/orders", status_code=201, response_model=OrderOut)
@limiter.limit(settings.rate_limit_checkout)
async def create_order_endpoint(
    request: Request,
    payload: OrderCreateRequest = Body(...),
    db: AsyncSession = Depends(get_db),
) -> OrderOut:
    if payload.is_bot:
        log.info("honeypot_drop", endpoint="orders")
        return OrderOut(
            id=uuid4(),
            status="AWAITING_PAYMENT",
            total=0,
            customer_name=payload.customer_name,
            customer_email=str(payload.customer_email),
            created_at=datetime.now(UTC),
            items=[],
        )

    source_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")

    try:
        order = await create_order(db, payload, source_ip, user_agent)
    except OrderValidationError as exc:
        raise HTTPException(exc.status_code, exc.message) from exc

    log.info("order_created", order_id=str(order.id), total=str(order.total))
    return OrderOut.model_validate(order)
