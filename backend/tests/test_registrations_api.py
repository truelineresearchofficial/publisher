"""Tests for the public customer-registration intake
(POST /api/v1/registrations): validation, consent requirement, honeypot,
the duplicate-active-registration guard, and rate limiting."""
from __future__ import annotations

import pytest
from sqlalchemy import select

from app.config import settings
from app.limiter import limiter
from app.models import CustomerRegistration
from tests.conftest import requires_db

VALID_PAYLOAD = {
    "full_name": "Jane Customer",
    "email": "jane@example.com",
    "phone": "9876543210",
    "address_line1": "12 Example Street",
    "city": "Salem",
    "state": "Tamil Nadu",
    "country": "India",
    "postal_code": "637103",
    "consent_privacy_policy": True,
}


@requires_db
@pytest.mark.asyncio
async def test_create_registration_happy_path(client, session_factory):
    resp = await client.post("/api/v1/registrations", json=VALID_PAYLOAD)

    assert resp.status_code == 201
    body = resp.json()
    assert body["status"] == "received"
    assert "id" in body

    async with session_factory() as session:
        row = (
            await session.execute(
                select(CustomerRegistration).where(CustomerRegistration.email == "jane@example.com")
            )
        ).scalar_one()
        assert row.status == "pending"
        assert row.full_name == "Jane Customer"
        # never echoed back in the response
        assert "full_name" not in body
        assert "address_line1" not in body


@requires_db
@pytest.mark.asyncio
async def test_create_registration_requires_consent(client):
    payload = {**VALID_PAYLOAD, "consent_privacy_policy": False}
    resp = await client.post("/api/v1/registrations", json=payload)
    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_create_registration_rejects_invalid_email(client):
    payload = {**VALID_PAYLOAD, "email": "not-an-email"}
    resp = await client.post("/api/v1/registrations", json=payload)
    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_create_registration_honeypot_returns_fake_success_and_persists_nothing(
    client, session_factory
):
    payload = {**VALID_PAYLOAD, "email": "bot@example.com", "website": "http://spam.example"}
    resp = await client.post("/api/v1/registrations", json=payload)

    assert resp.status_code == 201
    async with session_factory() as session:
        rows = (
            await session.execute(
                select(CustomerRegistration).where(CustomerRegistration.email == "bot@example.com")
            )
        ).scalars().all()
        assert rows == []


@requires_db
@pytest.mark.asyncio
async def test_create_registration_rejects_duplicate_active_email(client):
    first = await client.post("/api/v1/registrations", json=VALID_PAYLOAD)
    assert first.status_code == 201

    second = await client.post(
        "/api/v1/registrations", json={**VALID_PAYLOAD, "full_name": "Jane Again"}
    )
    assert second.status_code == 409


@requires_db
@pytest.mark.asyncio
async def test_create_registration_allowed_again_after_rejection(client, session_factory):
    first = await client.post("/api/v1/registrations", json=VALID_PAYLOAD)
    reg_id = first.json()["id"]

    # Fast-forward the registration straight to 'rejected' at the DB layer
    # (admin-status-transition behaviour is covered in test_admin_registrations.py).
    async with session_factory() as session:
        row = await session.get(CustomerRegistration, reg_id)
        row.status = "rejected"
        await session.commit()

    second = await client.post("/api/v1/registrations", json=VALID_PAYLOAD)
    assert second.status_code == 201


@requires_db
@pytest.mark.asyncio
async def test_registration_rate_limited(client):
    limit_count = int(settings.rate_limit_registration.split("/")[0])

    limiter.enabled = True
    try:
        last_resp = None
        for i in range(limit_count + 2):
            last_resp = await client.post(
                "/api/v1/registrations",
                json={**VALID_PAYLOAD, "email": f"rl-{i}@example.com"},
            )
            if last_resp.status_code == 429:
                break
    finally:
        limiter.enabled = False

    assert last_resp is not None
    assert last_resp.status_code == 429
