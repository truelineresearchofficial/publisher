"""Tests for the read-only public catalogue (GET /api/v1/books[/..]).

All integration (require TEST_DATABASE_URL) since they hit the real DB via
the `client` fixture's session_factory override.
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
        isbn="978-93-91977-24-5",
        isbn_match_confidence="exact",
        sku="TP-TEST",
        language="English",
        description_html="<p>Some description</p>",
        price=Decimal("259.00"),
        regular_price=Decimal("300.00"),
        stock_status="instock",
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


@requires_db
@pytest.mark.asyncio
async def test_list_books_returns_only_published(client, session_factory):
    await _make_book(session_factory, source_id=1, slug="published-one", is_published=True)
    await _make_book(session_factory, source_id=2, slug="published-two", is_published=True)
    await _make_book(session_factory, source_id=3, slug="draft-one", is_published=False)

    resp = await client.get("/api/v1/books")

    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 2
    slugs = {item["slug"] for item in body["items"]}
    assert slugs == {"published-one", "published-two"}


@requires_db
@pytest.mark.asyncio
async def test_list_books_pagination(client, session_factory):
    for i in range(5):
        await _make_book(session_factory, source_id=100 + i, slug=f"paginated-{i}")

    first_page = await client.get("/api/v1/books", params={"limit": 2, "offset": 0})
    second_page = await client.get("/api/v1/books", params={"limit": 2, "offset": 2})

    assert first_page.json()["total"] == 5
    assert len(first_page.json()["items"]) == 2
    assert len(second_page.json()["items"]) == 2
    first_slugs = {item["slug"] for item in first_page.json()["items"]}
    second_slugs = {item["slug"] for item in second_page.json()["items"]}
    assert first_slugs.isdisjoint(second_slugs)


@requires_db
@pytest.mark.asyncio
async def test_get_book_by_slug_returns_full_detail(client, session_factory):
    await _make_book(
        session_factory,
        source_id=42,
        slug="detail-target",
        isbn_match_confidence="fuzzy",
        description_html="<p>Full description here</p>",
    )

    resp = await client.get("/api/v1/books/detail-target")

    assert resp.status_code == 200
    body = resp.json()
    assert body["slug"] == "detail-target"
    assert body["description_html"] == "<p>Full description here</p>"
    assert body["isbn_match_confidence"] == "fuzzy"


@requires_db
@pytest.mark.asyncio
async def test_get_book_by_slug_404_for_unknown_slug(client):
    resp = await client.get("/api/v1/books/does-not-exist")

    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "not_found"


@requires_db
@pytest.mark.asyncio
async def test_get_book_by_slug_404_for_unpublished(client, session_factory):
    await _make_book(session_factory, source_id=7, slug="hidden-draft", is_published=False)

    resp = await client.get("/api/v1/books/hidden-draft")

    assert resp.status_code == 404


@requires_db
@pytest.mark.asyncio
async def test_isbn_verification_missing_when_no_isbn(client, session_factory):
    await _make_book(
        session_factory, source_id=50, slug="no-isbn", isbn=None, isbn_match_confidence="none"
    )

    resp = await client.get("/api/v1/books/no-isbn")

    assert resp.json()["isbn_verification"] == "missing"


@requires_db
@pytest.mark.asyncio
async def test_isbn_verification_unresolved_when_fuzzy(client, session_factory):
    await _make_book(
        session_factory, source_id=51, slug="fuzzy-isbn", isbn_match_confidence="fuzzy"
    )

    resp = await client.get("/api/v1/books/fuzzy-isbn")

    assert resp.json()["isbn_verification"] == "unresolved"


@requires_db
@pytest.mark.asyncio
async def test_isbn_verification_unresolved_when_isbn_duplicated(client, session_factory):
    # Two different books sharing one ISBN, both individually marked 'exact' —
    # the duplication itself means neither assignment can be trusted.
    dup_isbn = "978-93-91977-99-9"
    await _make_book(
        session_factory, source_id=52, slug="dup-one", isbn=dup_isbn, isbn_match_confidence="exact"
    )
    await _make_book(
        session_factory, source_id=53, slug="dup-two", isbn=dup_isbn, isbn_match_confidence="exact"
    )

    resp_one = await client.get("/api/v1/books/dup-one")
    resp_two = await client.get("/api/v1/books/dup-two")

    assert resp_one.json()["isbn_verification"] == "unresolved"
    assert resp_two.json()["isbn_verification"] == "unresolved"


@requires_db
@pytest.mark.asyncio
async def test_isbn_verification_verified_when_exact_and_unique(client, session_factory):
    await _make_book(
        session_factory,
        source_id=54,
        slug="clean-isbn",
        isbn="978-93-91977-55-9",
        isbn_match_confidence="exact",
    )

    resp = await client.get("/api/v1/books/clean-isbn")

    body = resp.json()
    assert body["isbn_verification"] == "verified"
    assert body["isbn_formatted"] == "978-93-91977-55-9"


@requires_db
@pytest.mark.asyncio
async def test_isbn_verification_unresolved_when_checksum_invalid(client, session_factory):
    # Exact match confidence and unique in the catalogue, but the ISBN-13
    # check digit itself doesn't verify — must not be reported as "verified".
    await _make_book(
        session_factory,
        source_id=57,
        slug="bad-checksum-isbn",
        isbn="9789391977567",
        isbn_match_confidence="exact",
    )

    resp = await client.get("/api/v1/books/bad-checksum-isbn")

    body = resp.json()
    assert body["isbn_verification"] == "unresolved"
    # Formatting falls back to plain digits rather than guessing hyphens
    # for a number that doesn't checksum-verify.
    assert body["isbn_formatted"] == "9789391977567"


@requires_db
@pytest.mark.asyncio
async def test_edition_and_book_format_passthrough(client, session_factory):
    await _make_book(session_factory, source_id=55, slug="with-edition", edition="Second Edition")
    await _make_book(session_factory, source_id=56, slug="without-edition")

    with_edition = (await client.get("/api/v1/books/with-edition")).json()
    without_edition = (await client.get("/api/v1/books/without-edition")).json()

    assert with_edition["edition"] == "Second Edition"
    assert with_edition["book_format"] is None
    assert without_edition["edition"] is None
    assert without_edition["book_format"] is None


# ---- per-field visibility -----------------------------------------------


@requires_db
@pytest.mark.asyncio
async def test_all_fields_visible_by_default(client, session_factory):
    await _make_book(session_factory, source_id=60, slug="all-visible")

    body = (await client.get("/api/v1/books/all-visible")).json()

    for flag in (
        "title_visible",
        "author_visible",
        "book_format_visible",
        "edition_visible",
        "isbn_visible",
        "language_visible",
        "cover_visible",
    ):
        assert body[flag] is True
    assert body["author"] == "Dr. Someone"
    assert body["isbn"] is not None


@requires_db
@pytest.mark.asyncio
async def test_hidden_author_nulls_value_but_nothing_else(client, session_factory):
    await _make_book(session_factory, source_id=61, slug="hidden-author", author_visible=False)

    body = (await client.get("/api/v1/books/hidden-author")).json()

    assert body["author"] is None
    assert body["author_visible"] is False
    assert body["isbn"] is not None  # untouched
    assert body["title"]  # untouched


@requires_db
@pytest.mark.asyncio
async def test_hidden_isbn_nulls_value_and_forces_missing_verification(client, session_factory):
    await _make_book(
        session_factory,
        source_id=62,
        slug="hidden-isbn",
        isbn_visible=False,
        isbn_match_confidence="exact",
    )

    body = (await client.get("/api/v1/books/hidden-isbn")).json()

    assert body["isbn"] is None
    assert body["isbn_visible"] is False
    assert body["isbn_verification"] == "missing"


@requires_db
@pytest.mark.asyncio
async def test_hidden_edition_book_format_language_null_independently(client, session_factory):
    await _make_book(
        session_factory,
        source_id=63,
        slug="hidden-misc",
        edition="Second Edition",
        book_format="Paperback",
        edition_visible=False,
        book_format_visible=False,
    )

    body = (await client.get("/api/v1/books/hidden-misc")).json()

    assert body["edition"] is None
    assert body["edition_visible"] is False
    assert body["book_format"] is None
    assert body["book_format_visible"] is False
    # language untouched by this test, stays visible
    assert body["language_visible"] is True


@requires_db
@pytest.mark.asyncio
async def test_hidden_cover_nulls_value_on_both_detail_and_list(client, session_factory):
    await _make_book(session_factory, source_id=64, slug="hidden-cover", cover_visible=False)

    detail = (await client.get("/api/v1/books/hidden-cover")).json()
    listing = (await client.get("/api/v1/books", params={"limit": 50})).json()
    list_item = next(i for i in listing["items"] if i["slug"] == "hidden-cover")

    assert detail["cover_image_path"] is None
    assert detail["cover_visible"] is False
    assert list_item["cover_image_path"] is None


@requires_db
@pytest.mark.asyncio
async def test_hidden_author_also_nulls_in_list_endpoint(client, session_factory):
    await _make_book(session_factory, source_id=65, slug="hidden-author-list", author_visible=False)

    listing = (await client.get("/api/v1/books", params={"limit": 50})).json()
    list_item = next(i for i in listing["items"] if i["slug"] == "hidden-author-list")

    assert list_item["author"] is None


@requires_db
@pytest.mark.asyncio
async def test_title_is_never_nulled_even_when_title_visible_is_false(client, session_factory):
    """`title_visible` only controls the redundant Product-Highlights row —
    the real `title` field must always be present (page heading, cart,
    checkout, <title> tag)."""
    await _make_book(session_factory, source_id=66, slug="title-flag-off", title_visible=False)

    body = (await client.get("/api/v1/books/title-flag-off")).json()

    assert body["title"] == "A Sample Conference Proceedings"
    assert body["title_visible"] is False
