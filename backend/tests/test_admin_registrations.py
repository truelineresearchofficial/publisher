"""Tests for admin customer-registration management: listing, search,
status filtering, detail view, status/notes transitions, deletion, CSV
export, audit logging, and the admin-only access boundary."""
from __future__ import annotations

import pytest
from sqlalchemy import select

from app.models import Admin, AuditLog, CustomerRegistration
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


async def _make_registration(session_factory, **overrides) -> CustomerRegistration:
    defaults = dict(
        full_name="Jane Customer",
        email="jane@example.com",
        phone="9876543210",
        address_line1="12 Example Street",
        city="Salem",
        state="Tamil Nadu",
        country="India",
        postal_code="637103",
        consent_privacy_policy=True,
        status="pending",
    )
    defaults.update(overrides)
    reg = CustomerRegistration(**defaults)
    async with session_factory() as session:
        session.add(reg)
        await session.commit()
        await session.refresh(reg)
    return reg


async def _login(client) -> None:
    resp = await client.post(
        "/api/v1/admin/login", json={"username": USERNAME, "password": PASSWORD}
    )
    assert resp.status_code == 200


@requires_db
@pytest.mark.asyncio
async def test_list_requires_authentication(client):
    resp = await client.get("/api/v1/admin/registrations")
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_detail_requires_authentication(client, session_factory):
    reg = await _make_registration(session_factory)
    resp = await client.get(f"/api/v1/admin/registrations/{reg.id}")
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_patch_requires_authentication(client, session_factory):
    reg = await _make_registration(session_factory)
    resp = await client.patch(
        f"/api/v1/admin/registrations/{reg.id}", json={"status": "approved"}
    )
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_export_requires_authentication(client):
    resp = await client.get("/api/v1/admin/registrations/export.csv")
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_list_returns_all_and_new_submissions_get_pending_status(client, session_factory):
    await _make_admin(session_factory)
    await _make_registration(session_factory, email="one@example.com")
    await _make_registration(session_factory, email="two@example.com", status="approved")
    await _login(client)

    resp = await client.get("/api/v1/admin/registrations")

    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 2
    statuses = {item["email"]: item["status"] for item in body["items"]}
    assert statuses == {"one@example.com": "pending", "two@example.com": "approved"}


@requires_db
@pytest.mark.asyncio
async def test_search_by_name_email_phone(client, session_factory):
    await _make_admin(session_factory)
    await _make_registration(
        session_factory, full_name="Alice Able", email="alice@example.com", phone="1111111111"
    )
    await _make_registration(
        session_factory, full_name="Bob Baker", email="bob@example.com", phone="2222222222"
    )
    await _login(client)

    by_name = await client.get("/api/v1/admin/registrations", params={"q": "Alice"})
    assert {i["email"] for i in by_name.json()["items"]} == {"alice@example.com"}

    by_email = await client.get("/api/v1/admin/registrations", params={"q": "bob@example.com"})
    assert {i["email"] for i in by_email.json()["items"]} == {"bob@example.com"}

    by_phone = await client.get("/api/v1/admin/registrations", params={"q": "1111111111"})
    assert {i["email"] for i in by_phone.json()["items"]} == {"alice@example.com"}


@requires_db
@pytest.mark.asyncio
async def test_filter_by_status(client, session_factory):
    await _make_admin(session_factory)
    await _make_registration(session_factory, email="p@example.com", status="pending")
    await _make_registration(session_factory, email="r@example.com", status="rejected")
    await _login(client)

    resp = await client.get("/api/v1/admin/registrations", params={"status": "rejected"})

    assert {i["email"] for i in resp.json()["items"]} == {"r@example.com"}


@requires_db
@pytest.mark.asyncio
async def test_detail_returns_full_record_including_notes(client, session_factory):
    await _make_admin(session_factory)
    reg = await _make_registration(session_factory, admin_notes="Called, left voicemail.")
    await _login(client)

    resp = await client.get(f"/api/v1/admin/registrations/{reg.id}")

    assert resp.status_code == 200
    body = resp.json()
    assert body["full_name"] == "Jane Customer"
    assert body["admin_notes"] == "Called, left voicemail."


@requires_db
@pytest.mark.asyncio
async def test_detail_unknown_id_returns_404(client, session_factory):
    import uuid

    await _make_admin(session_factory)
    await _login(client)

    resp = await client.get(f"/api/v1/admin/registrations/{uuid.uuid4()}")
    assert resp.status_code == 404


@pytest.mark.parametrize(
    "transition",
    ["pending", "in_progress", "approved", "rejected"],
)
@requires_db
@pytest.mark.asyncio
async def test_status_can_transition_to_every_valid_status(client, session_factory, transition):
    await _make_admin(session_factory)
    reg = await _make_registration(session_factory, status="pending")
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/registrations/{reg.id}", json={"status": transition}
    )

    assert resp.status_code == 200
    assert resp.json()["status"] == transition


@requires_db
@pytest.mark.asyncio
async def test_patch_rejects_invalid_status(client, session_factory):
    await _make_admin(session_factory)
    reg = await _make_registration(session_factory)
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/registrations/{reg.id}", json={"status": "not-a-real-status"}
    )

    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_patch_updates_admin_notes(client, session_factory):
    await _make_admin(session_factory)
    reg = await _make_registration(session_factory)
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/registrations/{reg.id}",
        json={"admin_notes": "Verified address by phone."},
    )

    assert resp.status_code == 200
    assert resp.json()["admin_notes"] == "Verified address by phone."


@requires_db
@pytest.mark.asyncio
async def test_patch_requires_at_least_one_field(client, session_factory):
    await _make_admin(session_factory)
    reg = await _make_registration(session_factory)
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/registrations/{reg.id}", json={})
    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_patch_writes_audit_log_with_admin_id_and_timestamp(client, session_factory):
    admin = await _make_admin(session_factory)
    reg = await _make_registration(session_factory, status="pending")
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/registrations/{reg.id}", json={"status": "approved"}
    )
    assert resp.status_code == 200

    async with session_factory() as session:
        rows = (
            await session.execute(select(AuditLog).where(AuditLog.entity_id == reg.id))
        ).scalars().all()
        assert len(rows) == 1
        entry = rows[0]
        assert entry.entity_type == "registration"
        assert entry.admin_id == admin.id
        assert entry.before == {"status": "pending"}
        assert entry.after == {"status": "approved"}
        assert entry.created_at is not None


@requires_db
@pytest.mark.asyncio
async def test_audit_log_viewer_accepts_registration_entity_type(client, session_factory):
    await _make_admin(session_factory)
    reg = await _make_registration(session_factory)
    await _login(client)
    await client.patch(f"/api/v1/admin/registrations/{reg.id}", json={"status": "approved"})

    resp = await client.get("/api/v1/admin/audit-log", params={"entity_type": "registration"})

    assert resp.status_code == 200
    assert resp.json()["total"] == 1


@requires_db
@pytest.mark.asyncio
async def test_export_csv_contains_filtered_rows(client, session_factory):
    await _make_admin(session_factory)
    await _make_registration(session_factory, email="exportme@example.com", status="approved")
    await _make_registration(session_factory, email="other@example.com", status="pending")
    await _login(client)

    resp = await client.get(
        "/api/v1/admin/registrations/export.csv", params={"status": "approved"}
    )

    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("text/csv")
    text = resp.text
    assert "exportme@example.com" in text
    assert "other@example.com" not in text


@requires_db
@pytest.mark.asyncio
async def test_delete_requires_authentication(client, session_factory):
    reg = await _make_registration(session_factory)
    resp = await client.delete(f"/api/v1/admin/registrations/{reg.id}")
    assert resp.status_code == 401

    async with session_factory() as session:
        assert await session.get(CustomerRegistration, reg.id) is not None


@requires_db
@pytest.mark.asyncio
async def test_delete_removes_registration_and_writes_audit_log(client, session_factory):
    admin = await _make_admin(session_factory)
    reg = await _make_registration(session_factory, email="todelete@example.com")
    await _login(client)

    resp = await client.delete(f"/api/v1/admin/registrations/{reg.id}")
    assert resp.status_code == 204

    async with session_factory() as session:
        assert await session.get(CustomerRegistration, reg.id) is None

        rows = (
            await session.execute(select(AuditLog).where(AuditLog.entity_id == reg.id))
        ).scalars().all()
        assert len(rows) == 1
        entry = rows[0]
        assert entry.action == "registration.deleted"
        assert entry.entity_type == "registration"
        assert entry.admin_id == admin.id
        assert entry.before["email"] == "todelete@example.com"
        assert entry.after == {}


@requires_db
@pytest.mark.asyncio
async def test_delete_unknown_id_returns_404(client, session_factory):
    import uuid

    await _make_admin(session_factory)
    await _login(client)

    resp = await client.delete(f"/api/v1/admin/registrations/{uuid.uuid4()}")
    assert resp.status_code == 404


@requires_db
@pytest.mark.asyncio
async def test_delete_does_not_affect_other_registrations_books_or_orders(
    client, session_factory
):
    from app.models import Book, Order

    await _make_admin(session_factory)
    reg_to_delete = await _make_registration(session_factory, email="gone@example.com")
    reg_to_keep = await _make_registration(session_factory, email="stays@example.com")

    book = Book(source_id=1, title="Kept Book", slug="kept-book")
    order = Order(
        customer_name="Kept Order",
        customer_email="order@example.com",
        customer_phone="9999999999",
        address_line1="1 Street",
        address_city="Salem",
        address_state="Tamil Nadu",
        address_postal_code="637103",
        total="100.00",
    )
    async with session_factory() as session:
        session.add_all([book, order])
        await session.commit()
        await session.refresh(book)
        await session.refresh(order)

    await _login(client)

    resp = await client.delete(f"/api/v1/admin/registrations/{reg_to_delete.id}")
    assert resp.status_code == 204

    async with session_factory() as session:
        assert await session.get(CustomerRegistration, reg_to_delete.id) is None
        assert await session.get(CustomerRegistration, reg_to_keep.id) is not None
        assert await session.get(Book, book.id) is not None
        assert await session.get(Order, order.id) is not None


@requires_db
@pytest.mark.asyncio
async def test_public_endpoints_never_expose_admin_notes(client, session_factory):
    """Defence-in-depth: the public registration create response has no
    way to leak admin_notes even if a future change touched the wrong
    schema — assert on the actual wire shape."""
    await _make_admin(session_factory)
    resp = await client.post(
        "/api/v1/registrations",
        json={
            "full_name": "Privacy Check",
            "email": "privacy@example.com",
            "phone": "9876543210",
            "address_line1": "1 Street",
            "city": "Salem",
            "state": "Tamil Nadu",
            "country": "India",
            "postal_code": "637103",
            "consent_privacy_policy": True,
        },
    )
    assert set(resp.json().keys()) == {"id", "status"}
