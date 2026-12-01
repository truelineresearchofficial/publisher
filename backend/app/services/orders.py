"""Checkout: availability validation + order creation.

No payment gateway exists — every order is created AWAITING_PAYMENT.
Unlimited-ordering policy: every *published* book stays orderable
regardless of `stock_status`/`stock_quantity` — those fields are
admin-facing inventory bookkeeping only and were never mutated by checkout
(`books.stock_quantity` stays exactly what the catalogue/admin set it to,
regardless of orders placed) and now don't gate checkout either. The real
availability gates are: the book must exist, be published (unpublished/
hidden books 404, same as the public catalogue), and have a price. Raising
`OrderValidationError` instead of FastAPI's `HTTPException` keeps this
module testable without the web framework; the router translates it.
"""
from __future__ import annotations

from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Book, Order, OrderItem
from app.schemas.orders import OrderCreateRequest


class OrderValidationError(Exception):
    """A checkout request that failed validation. `status_code` maps 1:1 to
    the HTTP response the router should return."""

    def __init__(self, message: str, status_code: int = 409):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


async def create_order(
    db: AsyncSession,
    payload: OrderCreateRequest,
    source_ip: str | None,
    user_agent: str | None,
) -> Order:
    book_ids = [item.book_id for item in payload.items]
    rows = (await db.execute(select(Book).where(Book.id.in_(book_ids)))).scalars().all()
    books_by_id = {b.id: b for b in rows}

    order_items: list[OrderItem] = []
    total = Decimal("0")
    for item in payload.items:
        book = books_by_id.get(item.book_id)
        if book is None or not book.is_published:
            raise OrderValidationError(
                "One of the books in your cart is no longer available.", 404
            )
        if book.price is None:
            raise OrderValidationError(
                f'"{book.title}" does not have a price set yet — please contact us to order it.',
                409,
            )

        line_total = book.price * item.quantity
        order_items.append(
            OrderItem(
                book_id=book.id,
                title_snapshot=book.title,
                unit_price_snapshot=book.price,
                quantity=item.quantity,
                line_total=line_total,
            )
        )
        total += line_total

    order = Order(
        customer_name=payload.customer_name,
        customer_email=str(payload.customer_email),
        customer_phone=payload.customer_phone,
        address_line1=payload.address.line1,
        address_line2=payload.address.line2,
        address_city=payload.address.city,
        address_state=payload.address.state,
        address_postal_code=payload.address.postal_code,
        address_country=payload.address.country,
        total=total,
        source_ip=source_ip,
        user_agent=user_agent,
        items=order_items,
    )
    db.add(order)
    await db.commit()
    await db.refresh(order, attribute_names=["items"])
    return order
