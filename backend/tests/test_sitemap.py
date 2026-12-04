"""Tests for GET /sitemap.xml (no /api prefix — see routers/sitemap.py).

Integration (require TEST_DATABASE_URL), same pattern as test_books_api.py.
"""
from __future__ import annotations

from decimal import Decimal

import pytest

from app.models import Book
from tests.conftest import requires_db


async def _make_book(session_factory, **overrides) -> Book:
    defaults = dict(
        title="A Sample Conference Proceedings",
        slug="a-sample-conference-proceedings",
        author="Dr. Someone",
        price=Decimal("259.00"),
        stock_status="instock",
        is_published=True,
    )
    defaults.update(overrides)
    book = Book(**defaults)
    async with session_factory() as session:
        session.add(book)
        await session.commit()
        await session.refresh(book)
    return book


@requires_db
@pytest.mark.asyncio
async def test_sitemap_returns_valid_xml_with_static_and_book_urls(client, session_factory):
    await _make_book(session_factory, source_id=1, slug="published-sitemap-book", is_published=True)
    await _make_book(
        session_factory, source_id=2, slug="unpublished-sitemap-book", is_published=False
    )

    resp = await client.get("/sitemap.xml")
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("application/xml")

    body = resp.text
    assert "<urlset" in body
    assert "https://www.truelinepublisher.in/bookstore/published-sitemap-book" in body
    assert "unpublished-sitemap-book" not in body
    # Static pages are present and never carry an invented lastmod.
    assert "https://www.truelinepublisher.in/</loc>" in body
    assert "https://www.truelinepublisher.in/bookstore</loc>" in body


@requires_db
@pytest.mark.asyncio
async def test_sitemap_never_includes_admin_or_private_paths(client, session_factory):
    await _make_book(session_factory, source_id=1, slug="another-sitemap-book", is_published=True)

    resp = await client.get("/sitemap.xml")
    body = resp.text
    for forbidden in ("/admin", "/cart", "/checkout", "/register"):
        assert forbidden not in body


@requires_db
@pytest.mark.asyncio
async def test_sitemap_lastmod_uses_real_dates_only_plain_date_format(client, session_factory):
    import re

    await _make_book(session_factory, source_id=1, slug="dated-sitemap-book", is_published=True)

    resp = await client.get("/sitemap.xml")
    body = resp.text
    match = re.search(
        r"<loc>https://www\.truelinepublisher\.in/bookstore/dated-sitemap-book</loc>\s*"
        r"<lastmod>([^<]+)</lastmod>",
        body,
    )
    assert match is not None, "expected a <lastmod> for a real book row"
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", match.group(1))
