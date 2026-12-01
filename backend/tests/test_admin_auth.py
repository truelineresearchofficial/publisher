"""Tests for admin login/logout/me/dashboard: password hashing, session
cookies, lockout, expiration, and that protected routes actually reject
unauthenticated requests."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.config import settings
from app.models import Admin, AdminSession, Book, Order, OrderItem
from app.services.auth import hash_password
from tests.conftest import requires_db

USERNAME = "admin@example.com"
PASSWORD = "a-strong-test-password-123"


async def _make_admin(session_factory, **overrides) -> Admin:
    defaults = dict(username=USERNAME, password_hash=hash_password(PASSWORD))
    defaults.update(overrides)
    admin = Admin(**defaults)
    async with session_factory() as session:
        session.add(admin)
        await session.commit()
        await session.refresh(admin)
    return admin


@requires_db
@pytest.mark.asyncio
async def test_login_success_sets_cookie_and_returns_admin(client, session_factory):
    await _make_admin(session_factory)

    resp = await client.post(
        "/api/v1/admin/login", json={"username": USERNAME, "password": PASSWORD}
    )

    assert resp.status_code == 200
    assert resp.json()["username"] == USERNAME
    assert settings.admin_session_cookie_name in resp.cookies


@requires_db
@pytest.mark.asyncio
async def test_password_is_never_stored_in_plaintext(session_factory):
    admin = await _make_admin(session_factory)
    assert PASSWORD not in admin.password_hash
    assert admin.password_hash.startswith("$argon2")


@requires_db
@pytest.mark.asyncio
async def test_login_rejects_wrong_password(client, session_factory):
    await _make_admin(session_factory)

    resp = await client.post(
        "/api/v1/admin/login", json={"username": USERNAME, "password": "wrong-password"}
    )

    assert resp.status_code == 401
    assert resp.json()["error"]["message"] == "Invalid username or password."


@requires_db
@pytest.mark.asyncio
async def test_login_rejects_unknown_username_with_same_generic_message(client):
    resp = await client.post(
        "/api/v1/admin/login", json={"username": "nobody@example.com", "password": "whatever123"}
    )

    assert resp.status_code == 401
    assert resp.json()["error"]["message"] == "Invalid username or password."


@requires_db
@pytest.mark.asyncio
async def test_login_locks_out_after_max_failed_attempts(client, session_factory):
    await _make_admin(session_factory)

    for _ in range(settings.admin_login_max_attempts):
        resp = await client.post(
            "/api/v1/admin/login", json={"username": USERNAME, "password": "wrong"}
        )
        assert resp.status_code == 401

    # Correct password now rejected too — account is locked.
    resp = await client.post(
        "/api/v1/admin/login", json={"username": USERNAME, "password": PASSWORD}
    )
    assert resp.status_code == 401

    async with session_factory() as session:
        row = (
            await session.execute(select(Admin).where(Admin.username == USERNAME))
        ).scalar_one()
        assert row.locked_until is not None
        assert row.locked_until > datetime.now(UTC)


@requires_db
@pytest.mark.asyncio
async def test_me_requires_authentication(client):
    resp = await client.get("/api/v1/admin/me")
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_me_returns_admin_after_login(client, session_factory):
    await _make_admin(session_factory)
    await client.post("/api/v1/admin/login", json={"username": USERNAME, "password": PASSWORD})

    resp = await client.get("/api/v1/admin/me")

    assert resp.status_code == 200
    assert resp.json()["username"] == USERNAME


@requires_db
@pytest.mark.asyncio
async def test_logout_revokes_the_session_server_side(client, session_factory):
    await _make_admin(session_factory)
    await client.post("/api/v1/admin/login", json={"username": USERNAME, "password": PASSWORD})
    assert (await client.get("/api/v1/admin/me")).status_code == 200

    logout_resp = await client.post("/api/v1/admin/logout")
    assert logout_resp.status_code == 204

    # Session is actually deleted server-side, not just the cookie cleared —
    # replaying the same cookie should also fail.
    async with session_factory() as session:
        rows = (await session.execute(select(AdminSession))).scalars().all()
        assert rows == []

    assert (await client.get("/api/v1/admin/me")).status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_expired_session_is_rejected(client, session_factory):
    admin = await _make_admin(session_factory)
    await client.post("/api/v1/admin/login", json={"username": USERNAME, "password": PASSWORD})
    assert (await client.get("/api/v1/admin/me")).status_code == 200

    # Force the session row to already be expired, server-side.
    async with session_factory() as session:
        rows = (await session.execute(select(AdminSession))).scalars().all()
        assert len(rows) == 1
        rows[0].expires_at = datetime.now(UTC) - timedelta(minutes=1)
        await session.commit()

    resp = await client.get("/api/v1/admin/me")
    assert resp.status_code == 401
    assert admin.id is not None  # sanity: admin row itself untouched


@requires_db
@pytest.mark.asyncio
async def test_dashboard_requires_authentication(client):
    resp = await client.get("/api/v1/admin/dashboard")
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_dashboard_returns_correct_counts(client, session_factory):
    await _make_admin(session_factory)
    async with session_factory() as session:
        published = Book(
            source_id=1,
            title="Published Book",
            slug="published-book",
            price=Decimal("100.00"),
            stock_status="instock",
            stock_quantity=5,
            is_published=True,
        )
        unpublished = Book(
            source_id=2,
            title="Draft Book",
            slug="draft-book",
            price=Decimal("50.00"),
            stock_status="instock",
            stock_quantity=0,
            is_published=False,
        )
        session.add_all([published, unpublished])
        await session.commit()
        await session.refresh(published)

        order = Order(
            customer_name="Asha Rao",
            customer_email="asha@example.com",
            customer_phone="+911234567890",
            address_line1="12 MG Road",
            address_city="Chennai",
            address_state="Tamil Nadu",
            address_postal_code="600001",
            total=Decimal("200.00"),
            status="AWAITING_PAYMENT",
        )
        order.items.append(
            OrderItem(
                book_id=published.id,
                title_snapshot=published.title,
                unit_price_snapshot=Decimal("100.00"),
                quantity=2,
                line_total=Decimal("200.00"),
            )
        )
        session.add(order)
        await session.commit()

    await client.post("/api/v1/admin/login", json={"username": USERNAME, "password": PASSWORD})
    resp = await client.get("/api/v1/admin/dashboard")

    assert resp.status_code == 200
    body = resp.json()
    assert body["total_books"] == 2
    assert body["published_books"] == 1
    assert body["total_orders"] == 1
    assert body["orders_awaiting_payment"] == 1
    assert len(body["recent_orders"]) == 1
    assert body["recent_orders"][0]["customer_name"] == "Asha Rao"


@requires_db
@pytest.mark.asyncio
async def test_spoofed_identity_in_query_params_is_ignored(client, session_factory):
    """`require_admin` resolves the admin solely from the server-validated
    session cookie — a request can't claim to be authenticated via query
    params or any other client-supplied data."""
    await _make_admin(session_factory)
    resp = await client.get(
        "/api/v1/admin/me", params={"username": USERNAME, "admin": "true"}
    )
    assert resp.status_code == 401
