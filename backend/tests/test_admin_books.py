"""Tests for admin inventory management: listing, search/filter/pagination,
creating a book, editing every field (stock, metadata, ISBN, cover), and
audit logging."""
from __future__ import annotations

from decimal import Decimal

import pytest
from sqlalchemy import select

from app.models import Admin, AuditLog, Book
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
        author="Dr. Someone",
        isbn="978-93-91977-24-5",
        isbn_match_confidence="exact",
        price=Decimal("259.00"),
        regular_price=Decimal("300.00"),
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
async def test_list_books_requires_authentication(client):
    resp = await client.get("/api/v1/admin/books")
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_patch_book_requires_authentication(client, session_factory):
    book = await _make_book(session_factory)
    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={"stock_quantity": 5})
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_list_books_returns_all_books_including_unpublished(client, session_factory):
    await _make_admin(session_factory)
    await _make_book(session_factory, source_id=1, slug="published", is_published=True)
    await _make_book(session_factory, source_id=2, slug="unpublished", is_published=False)
    await _login(client)

    resp = await client.get("/api/v1/admin/books")

    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 2
    slugs = {item["slug"] for item in body["items"]}
    assert slugs == {"published", "unpublished"}  # admin sees everything, not just published


@requires_db
@pytest.mark.asyncio
async def test_patch_updates_stock_quantity(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory, stock_quantity=0)
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={"stock_quantity": 25})

    assert resp.status_code == 200
    assert resp.json()["stock_quantity"] == 25

    async with session_factory() as session:
        refreshed = await session.get(Book, book.id)
        assert refreshed.stock_quantity == 25


@requires_db
@pytest.mark.asyncio
async def test_patch_rejects_negative_stock_quantity(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory, stock_quantity=10)
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={"stock_quantity": -1})

    assert resp.status_code == 422
    async with session_factory() as session:
        refreshed = await session.get(Book, book.id)
        assert refreshed.stock_quantity == 10  # untouched


@requires_db
@pytest.mark.asyncio
async def test_patch_rejects_invalid_stock_status(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/books/{book.id}", json={"stock_status": "definitely-not-a-status"}
    )

    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_patch_toggles_publish_state(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory, is_published=True)
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={"is_published": False})

    assert resp.status_code == 200
    assert resp.json()["is_published"] is False


@requires_db
@pytest.mark.asyncio
async def test_patch_requires_at_least_one_field(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={})

    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_patch_unknown_book_returns_404(client, session_factory):
    import uuid

    await _make_admin(session_factory)
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/books/{uuid.uuid4()}", json={"stock_quantity": 5}
    )

    assert resp.status_code == 404


@requires_db
@pytest.mark.asyncio
async def test_patch_can_edit_title_author_price_isbn_edition_format(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(
        session_factory, title="Original Title", author="Original Author", price=Decimal("100.00")
    )
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/books/{book.id}",
        json={
            "title": "Updated Title",
            "author": "Updated Author, Second Author",
            "price": "150.00",
            "regular_price": "200.00",
            "isbn": "978-1-23-456789-7",  # hyphenated input, normalized server-side
            "edition": "Second Edition",
            "book_format": "Paperback",
        },
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["title"] == "Updated Title"
    assert body["author"] == "Updated Author, Second Author"
    assert body["price"] == "150.00"
    assert body["isbn"] == "9781234567897"  # hyphens stripped
    assert body["edition"] == "Second Edition"
    assert body["book_format"] == "Paperback"

    async with session_factory() as session:
        refreshed = await session.get(Book, book.id)
        assert refreshed.title == "Updated Title"
        assert refreshed.isbn == "9781234567897"


@requires_db
@pytest.mark.asyncio
async def test_patch_rejects_isbn_not_13_digits(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={"isbn": "12345"})

    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_patch_rejects_invalid_book_format(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/books/{book.id}", json={"book_format": "Scroll"}
    )

    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_patch_writes_audit_log_with_before_after(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory, stock_quantity=0, is_published=True)
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/books/{book.id}",
        json={"stock_quantity": 12, "is_published": False},
    )
    assert resp.status_code == 200

    async with session_factory() as session:
        rows = (
            await session.execute(select(AuditLog).where(AuditLog.entity_id == book.id))
        ).scalars().all()
        assert len(rows) == 1
        entry = rows[0]
        assert entry.entity_type == "book"
        assert entry.action == "book.updated"
        assert entry.before == {"stock_quantity": 0, "is_published": True}
        assert entry.after == {"stock_quantity": 12, "is_published": False}


@requires_db
@pytest.mark.asyncio
async def test_patch_with_no_actual_change_does_not_write_audit_log(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory, stock_quantity=5)
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={"stock_quantity": 5})

    assert resp.status_code == 200
    async with session_factory() as session:
        rows = (
            await session.execute(select(AuditLog).where(AuditLog.entity_id == book.id))
        ).scalars().all()
        assert rows == []


@requires_db
@pytest.mark.asyncio
async def test_patch_setting_isbn_stamps_match_confidence_exact(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory, isbn=None, isbn_match_confidence="none")
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/books/{book.id}", json={"isbn": "978-1-23-456789-7"}
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["isbn"] == "9781234567897"
    assert body["isbn_match_confidence"] == "exact"


@requires_db
@pytest.mark.asyncio
async def test_patch_clearing_isbn_to_empty_string_stamps_match_confidence_none(
    client, session_factory
):
    await _make_admin(session_factory)
    book = await _make_book(session_factory)  # isbn already set, confidence 'exact'
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={"isbn": ""})

    assert resp.status_code == 200
    body = resp.json()
    assert body["isbn"] is None
    assert body["isbn_match_confidence"] == "none"


@requires_db
@pytest.mark.asyncio
async def test_patch_can_explicitly_clear_book_format_with_null(client, session_factory):
    """`book_format` is a Literal type with no empty-string equivalent —
    clearing it requires sending explicit JSON `null`, which must actually
    apply (not be silently treated as 'field omitted')."""
    await _make_admin(session_factory)
    book = await _make_book(session_factory, book_format="Paperback")
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={"book_format": None})

    assert resp.status_code == 200
    assert resp.json()["book_format"] is None
    async with session_factory() as session:
        refreshed = await session.get(Book, book.id)
        assert refreshed.book_format is None


@requires_db
@pytest.mark.asyncio
async def test_patch_explicit_null_alone_is_not_rejected_as_empty_request(
    client, session_factory
):
    """A PATCH whose only field is an explicit `null` must not trip the
    'provide at least one field' validator — the field *was* provided."""
    await _make_admin(session_factory)
    book = await _make_book(session_factory, edition="Second Edition")
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={"edition": None})

    assert resp.status_code == 200
    assert resp.json()["edition"] is None


# ---- per-field visibility ------------------------------------------------


@requires_db
@pytest.mark.asyncio
async def test_new_book_defaults_to_fully_visible(client, session_factory):
    await _make_admin(session_factory)
    await _login(client)

    resp = await client.post("/api/v1/admin/books", json={"title": "Visible By Default"})

    assert resp.status_code == 201
    body = resp.json()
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


@pytest.mark.parametrize(
    "flag",
    [
        "title_visible",
        "author_visible",
        "book_format_visible",
        "edition_visible",
        "isbn_visible",
        "language_visible",
        "cover_visible",
    ],
)
@requires_db
@pytest.mark.asyncio
async def test_each_visibility_flag_toggles_independently_and_persists(
    client, session_factory, flag
):
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    resp = await client.patch(f"/api/v1/admin/books/{book.id}", json={flag: False})
    assert resp.status_code == 200
    assert resp.json()[flag] is False

    # every other flag stays true — toggling one never touches the rest
    other_flags = {
        "title_visible",
        "author_visible",
        "book_format_visible",
        "edition_visible",
        "isbn_visible",
        "language_visible",
        "cover_visible",
    } - {flag}
    for other in other_flags:
        assert resp.json()[other] is True

    # persists across a fresh GET (not just the PATCH response echo)
    refetched = await client.get(f"/api/v1/admin/books/{book.id}")
    assert refetched.json()[flag] is False


@requires_db
@pytest.mark.asyncio
async def test_hiding_field_does_not_delete_its_saved_value(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory, author="Dr. Someone")
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/books/{book.id}", json={"author_visible": False}
    )

    assert resp.status_code == 200
    assert resp.json()["author"] == "Dr. Someone"  # admin still sees the real value
    assert resp.json()["author_visible"] is False

    async with session_factory() as session:
        refreshed = await session.get(Book, book.id)
        assert refreshed.author == "Dr. Someone"  # never deleted from the DB


@requires_db
@pytest.mark.asyncio
async def test_visibility_patch_writes_audit_log(client, session_factory):
    admin = await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/books/{book.id}", json={"isbn_visible": False}
    )
    assert resp.status_code == 200

    async with session_factory() as session:
        rows = (
            await session.execute(select(AuditLog).where(AuditLog.entity_id == book.id))
        ).scalars().all()
        assert len(rows) == 1
        assert rows[0].admin_id == admin.id
        assert rows[0].before == {"isbn_visible": True}
        assert rows[0].after == {"isbn_visible": False}


# ---- detail -------------------------------------------------------------


@requires_db
@pytest.mark.asyncio
async def test_get_book_detail_requires_authentication(client, session_factory):
    book = await _make_book(session_factory)
    resp = await client.get(f"/api/v1/admin/books/{book.id}")
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_get_book_detail_returns_full_record(client, session_factory):
    await _make_admin(session_factory)
    book = await _make_book(session_factory, edition="Second Edition", book_format="Paperback")
    await _login(client)

    resp = await client.get(f"/api/v1/admin/books/{book.id}")

    assert resp.status_code == 200
    body = resp.json()
    assert body["title"] == book.title
    assert body["edition"] == "Second Edition"
    assert body["book_format"] == "Paperback"


@requires_db
@pytest.mark.asyncio
async def test_get_book_detail_unknown_id_returns_404(client, session_factory):
    import uuid

    await _make_admin(session_factory)
    await _login(client)

    resp = await client.get(f"/api/v1/admin/books/{uuid.uuid4()}")
    assert resp.status_code == 404


# ---- create -----------------------------------------------------------


@requires_db
@pytest.mark.asyncio
async def test_create_book_requires_authentication(client):
    resp = await client.post("/api/v1/admin/books", json={"title": "New Book"})
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_create_book_minimal(client, session_factory):
    await _make_admin(session_factory)
    await _login(client)

    resp = await client.post("/api/v1/admin/books", json={"title": "A Brand New Book"})

    assert resp.status_code == 201
    body = resp.json()
    assert body["title"] == "A Brand New Book"
    assert body["slug"] == "a-brand-new-book"
    assert body["is_published"] is False
    assert body["stock_quantity"] == 0
    assert body["isbn_verification"] == "missing"


@requires_db
@pytest.mark.asyncio
async def test_create_book_with_full_fields_and_multiple_authors(client, session_factory):
    await _make_admin(session_factory)
    await _login(client)

    resp = await client.post(
        "/api/v1/admin/books",
        json={
            "title": "Full Fields Book",
            "author": "Author One, Author Two",
            "isbn": "978-1-23-456789-7",
            "edition": "First Edition",
            "book_format": "Hardcover",
            "price": "299.00",
            "regular_price": "349.00",
            "stock_quantity": 10,
            "stock_status": "instock",
            "is_published": True,
        },
    )

    assert resp.status_code == 201
    body = resp.json()
    assert body["author"] == "Author One, Author Two"
    assert body["isbn"] == "9781234567897"
    assert body["edition"] == "First Edition"
    assert body["book_format"] == "Hardcover"
    assert body["is_published"] is True
    assert body["isbn_verification"] == "verified"


@requires_db
@pytest.mark.asyncio
async def test_create_book_stores_language(client, session_factory):
    await _make_admin(session_factory)
    await _login(client)

    resp = await client.post(
        "/api/v1/admin/books", json={"title": "A Book With Language", "language": "English"}
    )

    assert resp.status_code == 201
    assert resp.json()["language"] == "English"


@requires_db
@pytest.mark.asyncio
async def test_create_book_duplicate_title_gets_unique_slug(client, session_factory):
    await _make_admin(session_factory)
    await _login(client)

    first = await client.post("/api/v1/admin/books", json={"title": "Same Title"})
    second = await client.post("/api/v1/admin/books", json={"title": "Same Title"})

    assert first.json()["slug"] == "same-title"
    assert second.json()["slug"] == "same-title-2"


@requires_db
@pytest.mark.asyncio
async def test_create_book_flags_isbn_shared_with_another_book_as_unresolved(
    client, session_factory
):
    await _make_admin(session_factory)
    await _make_book(session_factory, isbn="9781234567897", isbn_match_confidence="exact")
    await _login(client)

    resp = await client.post(
        "/api/v1/admin/books", json={"title": "Second Book", "isbn": "978-1-23-456789-7"}
    )

    assert resp.status_code == 201
    assert resp.json()["isbn_verification"] == "unresolved"


@requires_db
@pytest.mark.asyncio
async def test_create_book_rejects_isbn_not_13_digits(client, session_factory):
    await _make_admin(session_factory)
    await _login(client)

    resp = await client.post(
        "/api/v1/admin/books", json={"title": "Bad ISBN Book", "isbn": "123"}
    )

    assert resp.status_code == 422


@requires_db
@pytest.mark.asyncio
async def test_create_book_writes_audit_log(client, session_factory):
    await _make_admin(session_factory)
    await _login(client)

    resp = await client.post("/api/v1/admin/books", json={"title": "Audited Book"})
    book_id = resp.json()["id"]

    async with session_factory() as session:
        import uuid as uuid_mod

        rows = (
            await session.execute(
                select(AuditLog).where(AuditLog.entity_id == uuid_mod.UUID(book_id))
            )
        ).scalars().all()
        assert len(rows) == 1
        assert rows[0].action == "book.created"
        assert rows[0].before == {}


# ---- cover upload -------------------------------------------------------


@requires_db
@pytest.mark.asyncio
async def test_cover_upload_requires_authentication(client, session_factory):
    book = await _make_book(session_factory)
    resp = await client.post(
        f"/api/v1/admin/books/{book.id}/cover",
        files={"file": ("cover.jpg", b"fake-bytes", "image/jpeg")},
    )
    assert resp.status_code == 401


@requires_db
@pytest.mark.asyncio
async def test_cover_upload_happy_path(client, session_factory, tmp_path, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    resp = await client.post(
        f"/api/v1/admin/books/{book.id}/cover",
        files={"file": ("cover.jpg", b"fake-jpeg-bytes", "image/jpeg")},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["cover_image_path"].startswith("/api/uploads/covers/")
    assert body["cover_image_path"].endswith(".jpg")

    async with session_factory() as session:
        refreshed = await session.get(Book, book.id)
        assert refreshed.cover_image_path == body["cover_image_path"]


@requires_db
@pytest.mark.asyncio
async def test_cover_upload_accepts_a_real_sized_image_over_32kb(
    client, session_factory, tmp_path, monkeypatch
):
    """Regression test for the actual reported bug: the global
    `request_context` body-size guard used to apply the 32 KB
    `max_body_bytes` default to this route too, rejecting every real cover
    image (always > 32 KB) with a 413 before the route's own 5 MB check
    ever ran. A ~200 KB body — comfortably over 32 KB, comfortably under
    5 MB — must now succeed."""
    from app.config import settings

    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    body_bytes = b"\xff\xd8\xff" + (b"0" * 200_000)  # ~200 KB, well over 32 KB
    resp = await client.post(
        f"/api/v1/admin/books/{book.id}/cover",
        files={"file": ("real-cover.jpg", body_bytes, "image/jpeg")},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["cover_image_path"].startswith("/api/uploads/covers/")

    async with session_factory() as session:
        refreshed = await session.get(Book, book.id)
        assert refreshed.cover_image_path == body["cover_image_path"]


@requires_db
@pytest.mark.asyncio
async def test_non_cover_routes_still_enforce_the_small_body_limit(client, session_factory):
    """The cover-upload exemption must be scoped to that one route — a
    regular PATCH with an oversized JSON body must still be rejected by the
    32 KB default, proving the fix didn't just remove the guard entirely."""
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    resp = await client.patch(
        f"/api/v1/admin/books/{book.id}",
        json={"author": "A" * 40_000},
    )

    assert resp.status_code == 413
    assert resp.json()["error"]["message"] == "Request body is too large."


@requires_db
@pytest.mark.asyncio
async def test_cover_upload_rejects_non_image_content_type(
    client, session_factory, tmp_path, monkeypatch
):
    from app.config import settings

    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    resp = await client.post(
        f"/api/v1/admin/books/{book.id}/cover",
        files={"file": ("not-an-image.pdf", b"%PDF-fake", "application/pdf")},
    )

    assert resp.status_code == 415


@requires_db
@pytest.mark.asyncio
async def test_cover_upload_rejects_oversize_file(client, session_factory, tmp_path, monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    monkeypatch.setattr(settings, "max_cover_upload_bytes", 10)
    await _make_admin(session_factory)
    book = await _make_book(session_factory)
    await _login(client)

    resp = await client.post(
        f"/api/v1/admin/books/{book.id}/cover",
        files={"file": ("cover.jpg", b"this-is-definitely-more-than-ten-bytes", "image/jpeg")},
    )

    assert resp.status_code == 413


# ---- search / filter / pagination --------------------------------------


@requires_db
@pytest.mark.asyncio
async def test_list_books_search_by_title(client, session_factory):
    await _make_admin(session_factory)
    await _make_book(session_factory, source_id=1, slug="python-book", title="Python Basics")
    await _make_book(session_factory, source_id=2, slug="java-book", title="Java Basics")
    await _login(client)

    resp = await client.get("/api/v1/admin/books", params={"q": "Python"})

    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 1
    assert body["items"][0]["slug"] == "python-book"


@requires_db
@pytest.mark.asyncio
async def test_list_books_filter_by_is_published_and_stock_status(client, session_factory):
    await _make_admin(session_factory)
    await _make_book(
        session_factory, source_id=1, slug="a", is_published=True, stock_status="instock"
    )
    await _make_book(
        session_factory, source_id=2, slug="b", is_published=False, stock_status="outofstock"
    )
    await _login(client)

    resp = await client.get("/api/v1/admin/books", params={"is_published": "true"})
    assert {i["slug"] for i in resp.json()["items"]} == {"a"}

    resp = await client.get("/api/v1/admin/books", params={"stock_status": "outofstock"})
    assert {i["slug"] for i in resp.json()["items"]} == {"b"}


@requires_db
@pytest.mark.asyncio
async def test_list_books_pagination(client, session_factory):
    await _make_admin(session_factory)
    for i in range(5):
        await _make_book(session_factory, source_id=i, slug=f"book-{i}")
    await _login(client)

    first_page = await client.get("/api/v1/admin/books", params={"limit": 2, "offset": 0})
    second_page = await client.get("/api/v1/admin/books", params={"limit": 2, "offset": 2})

    assert first_page.json()["total"] == 5
    assert len(first_page.json()["items"]) == 2
    assert len(second_page.json()["items"]) == 2
