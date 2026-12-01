"""Tests for admin order management: listing, detail, and the documented
status transition policy (AWAITING_PAYMENT <-> CANCELLED only — PAID is
unreachable by construction)."""
from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.models import Admin, AuditLog, Book, Order, OrderItem
from app.services.auth import hash_password
from tests.conftest import requires_db

USERNAME = "admin@example.com"
PASSWORD = "a-strong-test-password-123"


async def _make_admin(session_factory) -> Admin:
    admin = Admin(username=USERNAME, password_hash=hash_password(PASSWORD))
    async with session_factory() as session:
        session.add(admin)
        await session.commit()
        await session.refresh(admin)
    return admin


async def _login(client) -> None:
    resp = await client.post(
        "/api/v1/admin/login", json={"username": USERNAME, "password": PASSWORD}
    )
    assert resp.status_code == 200


async def _make_order(session_factory, status: str = "AWAITING_PAYMENT") -> Order:
    unique = uuid.uuid4().hex[:8]
    async with session_factory() as session:
        book = Book(
            source_id=int(unique, 16) % 1_000_000,
            title="A Sample Conference Proceedings",
            slug=f"a-sample-conference-proceedings-{unique}",
            price=Decimal("100.00"),
            stock_status="instock",
            stock_quantity=10,
            is_published=True,
        )
        session.add(book)
        await session.commit()
        await session.refresh(book)

        order = Order(
            customer_name="Asha Rao",
            customer_email="asha@example.com",
            customer_phone="+911234567890",
            address_line1="12 MG Road",
            address_city="Chennai",
            address_state="Tamil Nadu",
            address_postal_code="600001",
            total=Decimal("200.00"),
            status=status,
        )
        order.items.append(
            OrderItem(
                book_id=book.id,
                title_snapshot=book.title,
                unit_price_snapshot=Decimal("100.00"),
                quantity=2,
                line_total=Decimal("200.00"),
            )
        )
        session.add(order)
        await session.commit()
        await session.refresh(order)
        return order


@requires_db
@pytest.mark.asyncio
async def test_list_orders_requires_authentication(client):
    assert (await client.get("/api/v1/admin/orders")).status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_order_detail_requires_authentication(client, session_factory):
    order = await _make_order(session_factory)
    resp = await client.get(f"/api/v1/admin/orders/{order.id}")
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_status_update_requires_authentication(client, session_factory):
    order = await _make_order(session_factory)
    resp = await client.patch(
        f"/api/v1/admin/orders/{order.id}/status", json={"status": "CANCELLED"}
    )
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_list_orders_returns_item_count(client, session_factory):
    await _make_admin(session_factory)
    await _make_order(session_factory)
    await _login(client)

    resp = await client.get("/api/v1/admin/orders")

    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 1
    assert body["items"][0]["item_count"] == 1


@requires_db
@pytest.mark.asyncio
async def test_list_orders_filters_by_status(client, session_factory):
    await _make_admin(session_factory)
    await _make_order(session_factory, status="AWAITING_PAYMENT")
    await _make_order(session_factory, status="CANCELLED")
    await _login(client)

    resp = await client.get("/api/v1/admin/orders", params={"status": "CANCELLED"})

    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 1
    assert body["items"][0]["status"] == "CANCELLED"


@requires_db
@pytest.mark.asyncio
async def test_order_detail_includes_items_and_address(client, session_factory):
    await _make_admin(session_factory)
    order = await _make_order(session_factory)
    await _login(client)

    resp = await client.get(f"/api/v1/admin/orders/{order.id}")

    assert resp.status_code == 200
    body = resp.json()
    assert body["address_city"] == "Chennai"
    assert len(body["items"]) == 1
    assert body["items"][0]["quantity"] == 2


@requires_db
@pytest.mark.asyncio
async def test_order_detail_unknown_id_returns_404(client, session_factory):
    await _make_admin(session_factory)
    await _login(client)

    resp = await client.get(f"/api/v1/admin/orders/{uuid.uuid4()}")

    assert resp.status_code == 404


@requires_db
@pytest.mark.asyncio
async def test_cancel_awaiting_payment_order_succeeds(client, session_factory):
    await _make_admin(session_factory)
    order = await _make_order(session_factory, status="AWAITING_PAYMENT")
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/orders/{order.id}/status", json={"status": "CANCELLED"}
    )

    assert resp.status_code == 200
    assert resp.json()["status"] == "CANCELLED"


@requires_db
@pytest.mark.asyncio
async def test_reopen_cancelled_order_succeeds(client, session_factory):
    await _make_admin(session_factory)
    order = await _make_order(session_factory, status="CANCELLED")
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/orders/{order.id}/status", json={"status": "AWAITING_PAYMENT"}
    )

    assert resp.status_code == 200
    assert resp.json()["status"] == "AWAITING_PAYMENT"


@requires_db
@pytest.mark.asyncio
async def test_status_update_rejects_paid_at_the_schema_level(client, session_factory):
    """PAID isn't a valid Literal value for this endpoint at all — it must
    fail with a validation error (422), before any transition logic runs."""
    await _make_admin(session_factory)
    order = await _make_order(session_factory, status="AWAITING_PAYMENT")
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/orders/{order.id}/status", json={"status": "PAID"})

    assert resp.status_code == 422

    async with session_factory() as session:
        refreshed = await session.get(Order, order.id)
        assert refreshed.status == "AWAITING_PAYMENT"  # untouched


@requires_db
@pytest.mark.asyncio
async def test_status_update_rejects_unrecognized_status_string(client, session_factory):
    await _make_admin(session_factory)
    order = await _make_order(session_factory)
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/orders/{order.id}/status", json={"status": "SHIPPED"}
    )

    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_setting_same_status_is_a_harmless_noop(client, session_factory):
    await _make_admin(session_factory)
    order = await _make_order(session_factory, status="AWAITING_PAYMENT")
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/orders/{order.id}/status", json={"status": "AWAITING_PAYMENT"}
    )

    assert resp.status_code == 200
    async with session_factory() as session:
        rows = (
            await session.execute(select(AuditLog).where(AuditLog.entity_id == order.id))
        ).scalars().all()
        assert rows == []  # no-op change is not logged as a change


@requires_db
@pytest.mark.asyncio
async def test_status_change_writes_audit_log(client, session_factory):
    await _make_admin(session_factory)
    order = await _make_order(session_factory, status="AWAITING_PAYMENT")
    await _login(client)

    await client.patch(f"/api/v1/admin/orders/{order.id}/status", json={"status": "CANCELLED"})

    async with session_factory() as session:
        rows = (
            await session.execute(select(AuditLog).where(AuditLog.entity_id == order.id))
        ).scalars().all()
        assert len(rows) == 1
        assert rows[0].action == "order.status_changed"
        assert rows[0].before == {"status": "AWAITING_PAYMENT"}
        assert rows[0].after == {"status": "CANCELLED"}


@requires_db
@pytest.mark.asyncio
async def test_status_change_preserves_customer_and_item_history(client, session_factory):
    """Changing status must never touch customer data or order_items —
    the whole point of the snapshot design."""
    await _make_admin(session_factory)
    order = await _make_order(session_factory, status="AWAITING_PAYMENT")
    await _login(client)

    await client.patch(f"/api/v1/admin/orders/{order.id}/status", json={"status": "CANCELLED"})

    async with session_factory() as session:
        refreshed = await session.get(Order, order.id)
        assert refreshed.customer_name == "Asha Rao"
        assert refreshed.customer_email == "asha@example.com"
        assert refreshed.total == Decimal("200.00")
        items = (
            await session.execute(select(OrderItem).where(OrderItem.order_id == order.id))
        ).scalars().all()
        assert len(items) == 1
        assert items[0].quantity == 2
        assert items[0].unit_price_snapshot == Decimal("100.00")


@requires_db
@pytest.mark.asyncio
async def test_cancelling_order_does_not_change_book_stock(client, session_factory):
    """Confirms Milestone 2/4's "never deduct or reserve stock" guarantee
    holds for admin-driven status changes too, not just checkout."""
    await _make_admin(session_factory)
    order = await _make_order(session_factory, status="AWAITING_PAYMENT")
    await _login(client)

    async with session_factory() as session:
        items = (
            await session.execute(select(OrderItem).where(OrderItem.order_id == order.id))
        ).scalars().all()
        book_id = items[0].book_id
        book_before = await session.get(Book, book_id)
        stock_before = book_before.stock_quantity

    await client.patch(f"/api/v1/admin/orders/{order.id}/status", json={"status": "CANCELLED"})

    async with session_factory() as session:
        book_after = await session.get(Book, book_id)
        assert book_after.stock_quantity == stock_before
