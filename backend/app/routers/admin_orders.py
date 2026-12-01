"""Admin order management: list, detail, and status transitions.
Every route requires `require_admin`.
"""
from typing import Literal
from uuid import UUID

import structlog
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db import get_db
from app.deps import require_admin
from app.models import Order
from app.schemas.admin_orders import (
    AdminOrderDetail,
    AdminOrderListItem,
    AdminOrderListResponse,
    AdminOrderStatusUpdateRequest,
)
from app.services.orders_admin import (
    InvalidStatusTransitionError,
    OrderNotFoundError,
    get_order_with_items,
    update_order_status,
)

router = APIRouter()
log = structlog.get_logger()

MAX_PAGE_SIZE = 200


@router.get(
    "/admin/orders", response_model=AdminOrderListResponse, dependencies=[Depends(require_admin)]
)
async def list_admin_orders(
    limit: int = Query(50, ge=1, le=MAX_PAGE_SIZE),
    offset: int = Query(0, ge=0),
    status: Literal["AWAITING_PAYMENT", "CANCELLED"] | None = Query(None),
    db: AsyncSession = Depends(get_db),
) -> AdminOrderListResponse:
    base = select(Order).options(selectinload(Order.items))
    if status is not None:
        base = base.where(Order.status == status)

    count_query = select(func.count()).select_from(Order)
    if status is not None:
        count_query = count_query.where(Order.status == status)
    total = (await db.execute(count_query)).scalar_one()

    rows = (
        (await db.execute(base.order_by(Order.created_at.desc()).limit(limit).offset(offset)))
        .scalars()
        .all()
    )

    return AdminOrderListResponse(
        items=[
            AdminOrderListItem(
                id=o.id,
                customer_name=o.customer_name,
                customer_email=o.customer_email,
                status=o.status,
                total=o.total,
                item_count=len(o.items),
                created_at=o.created_at,
            )
            for o in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/admin/orders/{order_id}", response_model=AdminOrderDetail)
async def get_admin_order(
    order_id: UUID, db: AsyncSession = Depends(get_db), admin=Depends(require_admin)
) -> AdminOrderDetail:
    try:
        order = await get_order_with_items(db, order_id)
    except OrderNotFoundError as exc:
        raise HTTPException(404, str(exc)) from exc
    return AdminOrderDetail.model_validate(order)


@router.patch("/admin/orders/{order_id}/status", response_model=AdminOrderDetail)
async def patch_admin_order_status(
    order_id: UUID,
    payload: AdminOrderStatusUpdateRequest = Body(...),
    db: AsyncSession = Depends(get_db),
    admin=Depends(require_admin),
) -> AdminOrderDetail:
    try:
        order = await update_order_status(db, order_id, payload.status, admin.id)
    except OrderNotFoundError as exc:
        raise HTTPException(404, str(exc)) from exc
    except InvalidStatusTransitionError as exc:
        raise HTTPException(409, exc.message) from exc

    log.info(
        "admin_order_status_changed",
        order_id=str(order_id),
        new_status=payload.status,
        admin_id=str(admin.id),
    )
    return AdminOrderDetail.model_validate(order)
