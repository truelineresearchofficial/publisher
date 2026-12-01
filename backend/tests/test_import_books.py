"""Unit tests for the book import parsing logic (no DB), plus one integration
test (requires TEST_DATABASE_URL) for upsert idempotency."""
from __future__ import annotations

import json
import os
from decimal import Decimal
from pathlib import Path

import pytest

from app.scripts.import_books import (
    BookRecord,
    SkippedFolder,
    _is_file,
    _win_extended_path,
    discover_book_folders,
    find_duplicates,
    parse_book_folder,
    run_import,
)
from tests.conftest import requires_db


def _mkdir_over_260(path: Path) -> None:
    """Create a directory whose path may exceed Windows' 260-char MAX_PATH.
    Test-setup helper only — plain `Path.mkdir()` hits the same limit the
    fix is for, so setup needs the extended-length form too."""
    os.makedirs(_win_extended_path(path), exist_ok=True)


def _write_bytes_over_260(path: Path, data: bytes) -> None:
    """Write a file whose path may exceed Windows' 260-char MAX_PATH."""
    with open(_win_extended_path(path), "wb") as f:
        f.write(data)


def _write_book(folder: Path, data: dict, cover_name: str | None = "cover.jpg") -> None:
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "book.json").write_text(json.dumps(data), encoding="utf-8")
    if cover_name:
        (folder / cover_name).write_bytes(b"\xff\xd8\xff\xe0fake-jpeg")


BASE_BOOK = {
    "id": 17107,
    "title": "A Sample Conference Proceedings",
    "slug": "a-sample-conference-proceedings",
    "status": "publish",
    "published": "2020-09-03",
    "price": "259",
    "regular_price": "300",
    "sku": "TP-035",
    "stock_status": "instock",
    "total_sales": "2",
    "url": "https://truelinepublisher.in/product/a-sample-conference-proceedings",
    "description_html": "<p>Some description</p>",
    "assets": ["cover.jpg"],
    "isbn": "978-93-91977-24-5",
    "isbn_match": "exact",
    "isbn_source": "ISBN-Report.xlsx",
    "author": "Dr. Someone",
    "language": "English",
}


def test_discover_book_folders_skips_metadata_dirs(tmp_path: Path):
    _write_book(tmp_path / "17107-sample", BASE_BOOK)
    (tmp_path / "_catalogue-metadata").mkdir()
    (tmp_path / "_unattached-media").mkdir()
    (tmp_path / "no-book-json-here").mkdir()

    folders = discover_book_folders(tmp_path)

    assert [f.name for f in folders] == ["17107-sample"]


def test_discover_book_folders_missing_dir_raises(tmp_path: Path):
    with pytest.raises(FileNotFoundError):
        discover_book_folders(tmp_path / "does-not-exist")


def test_parse_book_folder_happy_path(tmp_path: Path):
    folder = tmp_path / "17107-sample"
    _write_book(folder, BASE_BOOK)

    record = parse_book_folder(folder)

    assert isinstance(record, BookRecord)
    assert record.source_id == 17107
    assert record.slug == "a-sample-conference-proceedings"
    assert record.is_published is True
    assert record.price == Decimal("259")
    assert record.regular_price == Decimal("300")
    assert record.isbn == "978-93-91977-24-5"
    assert record.isbn_match_confidence == "exact"
    assert record.cover_src == folder / "cover.jpg"
    assert record.warnings == []


def test_parse_book_folder_missing_required_field_is_skipped(tmp_path: Path):
    folder = tmp_path / "bad"
    data = {**BASE_BOOK, "title": ""}
    _write_book(folder, data)

    result = parse_book_folder(folder)

    assert isinstance(result, SkippedFolder)
    assert "missing required field" in result.reason


def test_parse_book_folder_empty_strings_become_none(tmp_path: Path):
    folder = tmp_path / "empties"
    data = {**BASE_BOOK, "author": "", "language": "", "isbn": "", "isbn_match": "none"}
    _write_book(folder, data)

    record = parse_book_folder(folder)

    assert isinstance(record, BookRecord)
    assert record.author is None
    assert record.language is None
    assert record.isbn is None
    assert record.isbn_match_confidence == "none"
    assert "no isbn recovered" in record.warnings


def test_parse_book_folder_fuzzy_isbn_warns(tmp_path: Path):
    folder = tmp_path / "fuzzy"
    data = {**BASE_BOOK, "isbn_match": "fuzzy"}
    _write_book(folder, data)

    record = parse_book_folder(folder)

    assert isinstance(record, BookRecord)
    assert record.isbn_match_confidence == "fuzzy"
    assert any("spot-check" in w for w in record.warnings)


def test_parse_book_folder_long_form_none_reason_normalizes(tmp_path: Path):
    folder = tmp_path / "second-edition"
    data = {
        **BASE_BOOK,
        "isbn": "",
        "isbn_match": "none - published after the ISBN report; not in any backup source",
    }
    _write_book(folder, data)

    record = parse_book_folder(folder)

    assert isinstance(record, BookRecord)
    assert record.isbn_match_confidence == "none"


def test_parse_book_folder_prefers_image_asset_over_pdf(tmp_path: Path):
    folder = tmp_path / "pdf-first"
    folder.mkdir()
    (folder / "book.json").write_text(
        json.dumps({**BASE_BOOK, "assets": ["cover-artwork.pdf", "real-cover.jpg"]}),
        encoding="utf-8",
    )
    (folder / "cover-artwork.pdf").write_bytes(b"%PDF-fake")
    (folder / "real-cover.jpg").write_bytes(b"\xff\xd8\xff\xe0fake-jpeg")

    record = parse_book_folder(folder)

    assert isinstance(record, BookRecord)
    assert record.cover_src == folder / "real-cover.jpg"


def test_parse_book_folder_missing_cover_warns(tmp_path: Path):
    folder = tmp_path / "no-cover"
    _write_book(folder, BASE_BOOK, cover_name=None)

    record = parse_book_folder(folder)

    assert isinstance(record, BookRecord)
    assert record.cover_src is None
    assert any("no usable cover image" in w for w in record.warnings)


def test_is_file_normal_short_path(tmp_path: Path):
    f = tmp_path / "cover.jpg"
    f.write_bytes(b"\xff\xd8\xff\xe0fake-jpeg")

    assert _is_file(f) is True


def test_is_file_normal_short_path_missing_file(tmp_path: Path):
    assert _is_file(tmp_path / "does-not-exist.jpg") is False


def test_is_file_windows_long_path_over_260_chars(tmp_path: Path):
    """Regression for the MAX_PATH bug: a folder+filename combo whose full
    path exceeds Windows' classic 260-char limit must still be detected as
    an existing file. On non-Windows OSes this exercises the same code path
    with no special-casing needed, since those filesystems don't share the
    limit."""
    folder = tmp_path / ("conference-proceedings-" + "x" * 150)
    _mkdir_over_260(folder)
    long_name = "y" * 200 + ".jpg"
    f = folder / long_name
    _write_bytes_over_260(f, b"\xff\xd8\xff\xe0fake-jpeg")
    assert len(str(f)) > 260  # sanity-check the scenario this test targets

    assert _is_file(f) is True


def test_parse_book_folder_finds_cover_with_short_path(tmp_path: Path):
    folder = tmp_path / "17107-sample"
    _write_book(folder, BASE_BOOK)

    record = parse_book_folder(folder)

    assert isinstance(record, BookRecord)
    assert record.cover_src == folder / "cover.jpg"
    assert record.warnings == []


def test_parse_book_folder_finds_cover_with_long_path_over_260_chars(tmp_path: Path):
    """Regression for the bug found during Milestone 0 review: a real cover
    image sitting next to book.json was reported as missing purely because
    the full path (long backup-folder name + long original filename)
    exceeded 260 characters on Windows."""
    folder = tmp_path / ("17724-international-conference-" + "a" * 120)
    long_cover_name = "INTERNATIONAL-CONFERENCE-COVER-" + "b" * 150 + ".jpg"
    data = {**BASE_BOOK, "assets": [long_cover_name]}
    _write_book(folder, data, cover_name=None)
    _write_bytes_over_260(folder / long_cover_name, b"\xff\xd8\xff\xe0fake-jpeg")
    assert len(str(folder / long_cover_name)) > 260  # sanity-check the scenario

    record = parse_book_folder(folder)

    assert isinstance(record, BookRecord)
    assert record.cover_src == folder / long_cover_name
    assert record.warnings == []


def test_find_duplicates_by_source_id_and_slug(tmp_path: Path):
    f1 = tmp_path / "a"
    f2 = tmp_path / "b"
    _write_book(f1, BASE_BOOK)
    _write_book(f2, {**BASE_BOOK})  # same id + slug, different folder
    r1 = parse_book_folder(f1)
    r2 = parse_book_folder(f2)
    assert isinstance(r1, BookRecord) and isinstance(r2, BookRecord)

    dupes = find_duplicates([r1, r2])

    assert any(key.startswith("source_id=") for key in dupes)
    assert any(key.startswith("slug=") for key in dupes)


@requires_db
@pytest.mark.asyncio
async def test_run_import_dry_run_does_not_write(tmp_path: Path, session_factory, monkeypatch):
    import app.scripts.import_books as import_books

    monkeypatch.setattr(import_books, "SessionLocal", session_factory)
    _write_book(tmp_path / "17107-sample", BASE_BOOK)
    cover_dest = tmp_path / "covers-out"

    report = await run_import(tmp_path, cover_dest, apply=False)

    assert report.applied is False
    assert report.inserted == ["17107 a-sample-conference-proceedings"]
    assert not cover_dest.exists()

    async with session_factory() as session:
        from sqlalchemy import select

        from app.models import Book

        rows = (await session.execute(select(Book))).scalars().all()
        assert rows == []


@requires_db
@pytest.mark.asyncio
async def test_run_import_apply_then_reimport_preserves_stock_quantity(
    tmp_path: Path, session_factory, monkeypatch
):
    import app.scripts.import_books as import_books

    monkeypatch.setattr(import_books, "SessionLocal", session_factory)
    _write_book(tmp_path / "17107-sample", BASE_BOOK)
    cover_dest = tmp_path / "covers-out"

    first = await run_import(tmp_path, cover_dest, apply=True)
    assert first.inserted == ["17107 a-sample-conference-proceedings"]
    assert (cover_dest / "a-sample-conference-proceedings.jpg").exists()

    from sqlalchemy import select

    from app.models import Book

    async with session_factory() as session:
        book = (await session.execute(select(Book).where(Book.source_id == 17107))).scalar_one()
        book.stock_quantity = 25
        await session.commit()

    second = await run_import(tmp_path, cover_dest, apply=True)
    assert second.updated == ["17107 a-sample-conference-proceedings"]
    assert second.inserted == []

    async with session_factory() as session:
        rows = (await session.execute(select(Book))).scalars().all()
        assert len(rows) == 1
        assert rows[0].stock_quantity == 25  # untouched by the re-import
