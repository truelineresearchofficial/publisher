"""Admin order status transitions.

Status transition policy (the whole policy — nothing implicit):

    AWAITING_PAYMENT -> CANCELLED         (admin cancels before payment)
    CANCELLED        -> AWAITING_PAYMENT  (reopen a mistaken cancellation)

That's it. No other status is reachable from here, and "PAID" doesn't
appear anywhere in this module or in `AdminSettableStatus` — it isn't a
value this endpoint's request schema can even deserialize (see
schemas/admin_orders.py). PAID is reserved for a future code path driven
by a verified payment integration; this admin endpoint will never set it,
by construction, not just by convention. Statuses implying fulfillment
(shipped/delivered/etc.) aren't modeled yet either, since claiming those
without a confirmed payment would be dishonest.

Every call here does validate -> apply -> audit-log -> commit atomically.
"""
from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Order
from app.services.audit import record_change

ORDER_STATUS_TRANSITIONS: dict[str, set[str]] = {
    "AWAITING_PAYMENT": {"CANCELLED"},
    "CANCELLED": {"AWAITING_PAYMENT"},
}


class OrderNotFoundError(Exception):
    pass


class InvalidStatusTransitionError(Exception):
    def __init__(self, current: str, requested: str):
        allowed = sorted(ORDER_STATUS_TRANSITIONS.get(current, set()))
        if allowed:
            message = (
                f'Cannot change order status from "{current}" to "{requested}". '
                f"Allowed next status from \"{current}\": {', '.join(allowed)}."
            )
        else:
            message = f'Order status "{current}" cannot be changed.'
        super().__init__(message)
        self.message = message


async def get_order_with_items(db: AsyncSession, order_id: UUID) -> Order:
    order = (
        await db.execute(
            select(Order).options(selectinload(Order.items)).where(Order.id == order_id)
        )
    ).scalar_one_or_none()
    if order is None:
        raise OrderNotFoundError(f"Order {order_id} not found.")
    return order


async def update_order_status(
    db: AsyncSession, order_id: UUID, new_status: str, admin_id: UUID
) -> Order:
    order = await get_order_with_items(db, order_id)

    if new_status == order.status:
        return order  # no-op: already in the requested state

    allowed = ORDER_STATUS_TRANSITIONS.get(order.status, set())
    if new_status not in allowed:
        raise InvalidStatusTransitionError(order.status, new_status)

    before = {"status": order.status}
    order.status = new_status
    after = {"status": new_status}

    record_change(
        db,
        admin_id=admin_id,
        action="order.status_changed",
        entity_type="order",
        entity_id=order.id,
        before=before,
        after=after,
    )
    await db.commit()
    await db.refresh(order)
    return order
