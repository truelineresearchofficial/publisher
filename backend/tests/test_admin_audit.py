"""Tests for GET /api/v1/admin/audit-log."""
from __future__ import annotations

from decimal import Decimal

import pytest

from app.models import Admin, Book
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


async def _make_book(session_factory, **overrides) -> Book:
    defaults = dict(
        source_id=1,
        title="A Sample Conference Proceedings",
        slug="a-sample-conference-proceedings",
        price=Decimal("259.00"),
        stock_status="instock",
        stock_quantity=0,
        is_published=True,
    )
    defaults.update(overrides)
    book = Book(**defaults)
    async with session_factory() as session:
        session.add(book)
        await session.commit()
        await session.refresh(book)
    return book


async def _login(client) -> None:
    resp = await client.post(
        "/api/v1/admin/login", json={"username": USERNAME, "password": PASSWORD}
    )
    assert resp.status_code == 200


@requires_db
@pytest.mark.asyncio
async def test_audit_log_requires_authentication(client):
    assert (await client.get("/api/v1/admin/audit-log")).status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_audit_log_records_book_update_with_admin_username(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory, stock_quantity=0)
    await _login(client)

    await client.patch(f"/api/v1/admin/books/{book.id}", json={"stock_quantity": 7})

    resp = await client.get("/api/v1/admin/audit-log")

    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 1
    entry = body["items"][0]
    assert entry["admin_username"] == USERNAME
    assert entry["action"] == "book.updated"
    assert entry["entity_type"] == "book"
    assert entry["entity_id"] == str(book.id)
    assert entry["after"] == {"stock_quantity": 7}


@requires_db
@pytest.mark.asyncio
async def test_audit_log_filters_by_entity_type(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)
    await client.patch(f"/api/v1/admin/books/{book.id}", json={"is_published": False})

    resp = await client.get("/api/v1/admin/audit-log", params={"entity_type": "order"})

    assert resp.status_code == 200
    assert resp.json()["total"] == 0


@requires_db
@pytest.mark.asyncio
async def test_audit_log_filters_by_entity_id(client, session_factory):
    await _make_admin(session_factory)
    book_a = await _make_book(session_factory, source_id=1, slug="book-a")
    book_b = await _make_book(session_factory, source_id=2, slug="book-b")
    await _login(client)
    await client.patch(f"/api/v1/admin/books/{book_a.id}", json={"stock_quantity": 1})
    await client.patch(f"/api/v1/admin/books/{book_b.id}", json={"stock_quantity": 2})

    resp = await client.get("/api/v1/admin/audit-log", params={"entity_id": str(book_a.id)})

    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 1
    assert body["items"][0]["entity_id"] == str(book_a.id)
