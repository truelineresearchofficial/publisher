"""Regression test for a Milestone 5 finding: routes with no route-specific
`@limiter.limit(...)` (the public book catalogue, the whole admin API) had
no rate limit at all until `Limiter(default_limits=...)` +
`SlowAPIASGIMiddleware` were added. A first attempt used the wrong
middleware class (`SlowAPIMiddleware`, `BaseHTTPMiddleware`-based) which
can't await an async exception handler and silently falls back to slowapi's
own flat-string 429 body instead of this app's error envelope — caught by
manually curling a real running container, not by this test suite, so it's
captured here to stay caught.

Every other test in this suite runs with `limiter.enabled = False` (see
conftest.py's `client` fixture) specifically so test volume doesn't trip
rate limits — this test is the deliberate exception.
"""
from __future__ import annotations

import pytest

from app.config import settings
from app.limiter import limiter
from tests.conftest import requires_db


@requires_db
@pytest.mark.asyncio
async def test_default_rate_limit_returns_the_standard_error_envelope(client):
    limit_count = int(settings.rate_limit_default.split("/")[0])

    limiter.enabled = True
    try:
        last_resp = None
        # +2 past the limit: comfortably past the boundary without being slow.
        for _ in range(limit_count + 2):
            last_resp = await client.get("/api/v1/books")
            if last_resp.status_code == 429:
                break
    finally:
        limiter.enabled = False

    assert last_resp is not None
    assert last_resp.status_code == 429
    body = last_resp.json()
    # Same envelope shape as every other error in this app (main.py's
    # `_envelope`) — not slowapi's own default `{"error": "<string>"}`.
    assert isinstance(body["error"], dict)
    assert body["error"]["code"] == "rate_limited"
    assert "request_id" in body["error"]
