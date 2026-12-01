"""Tests for POST /api/v1/orders (checkout): unlimited-ordering policy
(published books stay orderable regardless of stock_status/stock_quantity),
availability gating (published + priced only), totals/snapshots, and the
"never mutate stock" guarantee."""
from __future__ import annotations

from decimal import Decimal

import pytest
from sqlalchemy import select

from app.models import Book, Order, OrderItem
from tests.conftest import requires_db


async def _make_book(session_factory, **overrides) -> Book:
    defaults = dict(
        title="A Sample Conference Proceedings",
        slug="a-sample-conference-proceedings",
        author="Dr. Someone",
        isbn="978-93-91977-24-5",
        isbn_match_confidence="exact",
        sku="TP-TEST",
        language="English",
        description_html="<p>Some description</p>",
        price=Decimal("259.00"),
        regular_price=Decimal("300.00"),
        stock_status="instock",
        stock_quantity=10,
        cover_image_path="/books/a-sample-conference-proceedings.jpg",
        is_published=True,
        source_url="https://example.com/product/a-sample-conference-proceedings",
    )
    defaults.update(overrides)
    book = Book(**defaults)
    async with session_factory() as session:
        session.add(book)
        await session.commit()
        await session.refresh(book)
    return book


def _checkout_payload(items: list[dict], **overrides) -> dict:
    payload = {
        "customer_name": "Asha Rao",
        "customer_email": "asha@example.com",
        "customer_phone": "+91 98765 43210",
        "address": {
            "line1": "12 MG Road",
            "city": "Chennai",
            "state": "Tamil Nadu",
            "postal_code": "600001",
            "country": "India",
        },
        "items": items,
    }
    payload.update(overrides)
    return payload


@requires_db
@pytest.mark.asyncio
async def test_create_order_happy_path(client, session_factory):
    book = await _make_book(session_factory, source_id=1, slug="happy-path", stock_quantity=10)

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload([{"book_id": str(book.id), "quantity": 3}]),
    )

    assert resp.status_code == 201
    body = resp.json()
    assert body["status"] == "AWAITING_PAYMENT"
    assert body["total"] == "777.00"  # 259.00 * 3
    assert len(body["items"]) == 1
    assert body["items"][0]["title_snapshot"] == book.title
    assert body["items"][0]["unit_price_snapshot"] == "259.00"
    assert body["items"][0]["quantity"] == 3


@requires_db
@pytest.mark.asyncio
async def test_create_order_does_not_mutate_stock(client, session_factory):
    book = await _make_book(session_factory, source_id=2, slug="no-mutate", stock_quantity=10)

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload([{"book_id": str(book.id), "quantity": 4}]),
    )
    assert resp.status_code == 201

    async with session_factory() as session:
        refreshed = await session.get(Book, book.id)
        assert refreshed.stock_quantity == 10  # untouched — no reservation/deduction


@requires_db
@pytest.mark.asyncio
async def test_create_order_succeeds_for_published_book_with_zero_stock_quantity(
    client, session_factory
):
    book = await _make_book(
        session_factory,
        source_id=3,
        slug="zero-stock",
        stock_quantity=0,
        stock_status="outofstock",
    )

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload([{"book_id": str(book.id), "quantity": 1}]),
    )

    assert resp.status_code == 201
    assert resp.json()["status"] == "AWAITING_PAYMENT"


@requires_db
@pytest.mark.asyncio
async def test_create_order_succeeds_for_published_book_marked_outofstock(
    client, session_factory
):
    book = await _make_book(
        session_factory,
        source_id=5,
        slug="marked-outofstock",
        stock_quantity=0,
        stock_status="outofstock",
    )

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload([{"book_id": str(book.id), "quantity": 7}]),
    )

    assert resp.status_code == 201
    assert resp.json()["items"][0]["quantity"] == 7


@requires_db
@pytest.mark.asyncio
async def test_create_order_succeeds_requesting_more_than_stock_quantity(client, session_factory):
    """Unlimited-ordering policy: `stock_quantity` is internal inventory
    bookkeeping only, not a cap on what a customer can order."""
    book = await _make_book(session_factory, source_id=4, slug="low-stock", stock_quantity=2)

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload([{"book_id": str(book.id), "quantity": 50}]),
    )

    assert resp.status_code == 201
    assert resp.json()["items"][0]["quantity"] == 50


@requires_db
@pytest.mark.asyncio
async def test_create_order_zero_stock_does_not_mutate_stock_or_status(client, session_factory):
    book = await _make_book(
        session_factory,
        source_id=14,
        slug="zero-stock-no-mutate",
        stock_quantity=0,
        stock_status="outofstock",
    )

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload([{"book_id": str(book.id), "quantity": 3}]),
    )
    assert resp.status_code == 201

    async with session_factory() as session:
        refreshed = await session.get(Book, book.id)
        assert refreshed.stock_quantity == 0  # still internal bookkeeping only
        assert refreshed.stock_status == "outofstock"


@requires_db
@pytest.mark.asyncio
async def test_create_order_rejects_unpublished_book(client, session_factory):
    book = await _make_book(
        session_factory, source_id=6, slug="unpublished", is_published=False, stock_quantity=50
    )

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload([{"book_id": str(book.id), "quantity": 1}]),
    )

    assert resp.status_code == 404
    assert "no longer available" in resp.json()["error"]["message"]


@requires_db
@pytest.mark.asyncio
async def test_create_order_rejects_unknown_book_id(client):
    import uuid

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload([{"book_id": str(uuid.uuid4()), "quantity": 1}]),
    )

    assert resp.status_code == 404


@requires_db
@pytest.mark.asyncio
async def test_create_order_rejects_empty_cart(client):
    resp = await client.post("/api/v1/orders", json=_checkout_payload([]))

    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_create_order_rejects_zero_or_negative_quantity(client, session_factory):
    book = await _make_book(session_factory, source_id=7, slug="bad-qty", stock_quantity=10)

    for bad_qty in (0, -1):
        resp = await client.post(
            "/api/v1/orders",
            json=_checkout_payload([{"book_id": str(book.id), "quantity": bad_qty}]),
        )
        assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_create_order_validates_required_customer_fields(client, session_factory):
    book = await _make_book(session_factory, source_id=8, slug="missing-fields", stock_quantity=10)

    payload = _checkout_payload([{"book_id": str(book.id), "quantity": 1}])
    del payload["customer_phone"]

    resp = await client.post("/api/v1/orders", json=payload)

    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_create_order_validates_email_format(client, session_factory):
    book = await _make_book(session_factory, source_id=9, slug="bad-email", stock_quantity=10)

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload(
            [{"book_id": str(book.id), "quantity": 1}], customer_email="not-an-email"
        ),
    )

    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_create_order_multi_item_totals_are_correct(client, session_factory):
    book_a = await _make_book(
        session_factory, source_id=10, slug="multi-a", price=Decimal("100.00"), stock_quantity=10
    )
    book_b = await _make_book(
        session_factory, source_id=11, slug="multi-b", price=Decimal("50.00"), stock_quantity=10
    )

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload(
            [
                {"book_id": str(book_a.id), "quantity": 2},  # 200.00
                {"book_id": str(book_b.id), "quantity": 3},  # 150.00
            ]
        ),
    )

    assert resp.status_code == 201
    body = resp.json()
    assert body["total"] == "350.00"


@requires_db
@pytest.mark.asyncio
async def test_create_order_honeypot_persists_nothing(client, session_factory):
    book = await _make_book(
        session_factory, source_id=12, slug="honeypot-target", stock_quantity=10
    )

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload(
            [{"book_id": str(book.id), "quantity": 1}], website="https://spam.example"
        ),
    )

    assert resp.status_code == 201  # indistinguishable success
    async with session_factory() as session:
        rows = (await session.execute(select(Order))).scalars().all()
        assert rows == []


@requires_db
@pytest.mark.asyncio
async def test_create_order_persists_order_items_with_book_id(client, session_factory):
    book = await _make_book(session_factory, source_id=13, slug="items-check", stock_quantity=10)

    resp = await client.post(
        "/api/v1/orders",
        json=_checkout_payload([{"book_id": str(book.id), "quantity": 2}]),
    )
    import uuid

    order_id = uuid.UUID(resp.json()["id"])

    async with session_factory() as session:
        items = (
            await session.execute(select(OrderItem).where(OrderItem.order_id == order_id))
        ).scalars().all()
        assert len(items) == 1
        assert items[0].book_id == book.id
        assert items[0].quantity == 2
        assert items[0].line_total == Decimal("518.00")
