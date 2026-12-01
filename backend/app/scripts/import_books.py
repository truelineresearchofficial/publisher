"""Book catalogue importer.

Recursively scans a WooCommerce-export backup directory (one folder per
product, each containing `book.json` + media files), upserts rows into the
`books` table keyed by the original WooCommerce `source_id`, copies the
resolved cover image into `frontend/public/books/`, and writes a
human-readable + JSON import report.

Safe by default: the import is a **preview** unless `--apply` is passed. Even
in preview mode the script reads the real database to classify each book as
"would insert" / "would update" against current rows — it just never writes.
Re-running with `--apply` is a repeatable upsert by `source_id`: existing rows
are updated in place and `stock_quantity` is deliberately excluded from the
update set, since the source export has no real quantity — it starts at 0 on
first insert and is admin-owned from then on.

Usage (from backend/, with the project's venv active):
    python -m app.scripts.import_books                 # dry run, default backup dir
    python -m app.scripts.import_books --apply          # actually import
    python -m app.scripts.import_books --backup-dir "D:\\some\\other\\export" --apply
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import shutil
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.db import SessionLocal
from app.models import Book

DEFAULT_BACKUP_DIR = Path(
    r"C:\Users\ACER\Downloads\trueline-publisher-recovered-books"
    r"\trueline-publisher-recovered-books"
)
# backend/app/scripts/import_books.py -> backend/app/scripts -> backend/app -> backend -> repo root
DEFAULT_COVER_DEST = Path(__file__).resolve().parents[3] / "frontend" / "public" / "books"
SKIP_DIRS = {"_catalogue-metadata", "_unattached-media"}
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
VALID_STOCK_STATUSES = {"instock", "outofstock", "onbackorder"}


@dataclass
class BookRecord:
    source_id: int
    title: str
    slug: str
    folder: Path
    is_published: bool
    author: str | None
    isbn: str | None
    isbn_match_confidence: str
    sku: str | None
    language: str | None
    description_html: str | None
    price: Decimal | None
    regular_price: Decimal | None
    stock_status: str
    total_sales: int
    published_at: date | None
    source_url: str | None
    cover_src: Path | None
    warnings: list[str] = field(default_factory=list)


@dataclass
class SkippedFolder:
    folder: Path
    reason: str


def _clean(value) -> str | None:
    """Collapse "" / None / non-str junk from the export into None."""
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value or None


def _parse_price(value) -> tuple[Decimal | None, str | None]:
    text = _clean(value)
    if text is None:
        return None, None
    try:
        return Decimal(text), None
    except InvalidOperation:
        return None, f"unparseable price {value!r}"


def _parse_int(value, default: int = 0) -> int:
    text = _clean(value)
    if text is None:
        return default
    try:
        return int(float(text))
    except ValueError:
        return default


def _parse_date(value) -> date | None:
    text = _clean(value)
    if not text:
        return None
    try:
        return datetime.strptime(text[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def _normalize_isbn_match(raw) -> str:
    text = (_clean(raw) or "none").lower()
    if text.startswith("exact"):
        return "exact"
    if text.startswith("fuzzy"):
        return "fuzzy"
    return "none"


def _win_extended_path(path: Path) -> str:
    """Windows `\\\\?\\` extended-length form of `path`, bypassing the classic
    260-char MAX_PATH limit. No-op (returns `str(path)`) on other OSes, and
    on Windows for paths already short/prefixed — safe to call unconditionally."""
    raw = str(path if path.is_absolute() else path.resolve())
    if os.name != "nt" or raw.startswith("\\\\?\\"):
        return raw
    return "\\\\?\\UNC\\" + raw[2:] if raw.startswith("\\\\") else "\\\\?\\" + raw


def _is_file(path: Path) -> bool:
    """`Path.is_file()`, with a fallback for Windows paths over 260 chars.

    Windows' classic MAX_PATH limit makes `is_file()` report `False` for a
    file that genuinely exists once the full path passes ~260 characters
    (common here: a long backup-folder name plus a long original filename).
    """
    if path.is_file():
        return True
    if os.name != "nt":
        return False
    return os.path.isfile(_win_extended_path(path))


def _find_cover(folder: Path, assets: list) -> Path | None:
    """First asset that is an actual image file on disk. Order matters: some
    folders list a stray PDF before the real cover (e.g. cover artwork bound
    to the wrong product) — image-extension filtering skips those."""
    for name in assets or []:
        if not isinstance(name, str):
            continue
        candidate = folder / name
        if candidate.suffix.lower() in IMAGE_EXTS and _is_file(candidate):
            return candidate
    return None


def discover_book_folders(backup_dir: Path) -> list[Path]:
    if not backup_dir.is_dir():
        raise FileNotFoundError(f"backup directory not found: {backup_dir}")
    folders = []
    for child in sorted(backup_dir.iterdir()):
        if not child.is_dir() or child.name in SKIP_DIRS:
            continue
        if (child / "book.json").is_file():
            folders.append(child)
    return folders


def parse_book_folder(folder: Path) -> BookRecord | SkippedFolder:
    try:
        data = json.loads((folder / "book.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return SkippedFolder(folder, f"unreadable book.json: {exc}")

    source_id = data.get("id")
    title = _clean(data.get("title"))
    slug = _clean(data.get("slug"))
    if not isinstance(source_id, int) or not title or not slug:
        return SkippedFolder(folder, "missing required field (id/title/slug)")

    warnings: list[str] = []

    price, price_warning = _parse_price(data.get("price"))
    if price_warning:
        warnings.append(price_warning)
    regular_price, regular_warning = _parse_price(data.get("regular_price"))
    if regular_warning:
        warnings.append(regular_warning)

    isbn = _clean(data.get("isbn"))
    isbn_match_confidence = _normalize_isbn_match(data.get("isbn_match"))
    if isbn_match_confidence == "fuzzy":
        warnings.append("isbn fuzzy-matched — spot-check")
    elif isbn_match_confidence == "none":
        warnings.append("no isbn recovered")

    stock_status = _clean(data.get("stock_status")) or "outofstock"
    if stock_status not in VALID_STOCK_STATUSES:
        warnings.append(f"unrecognised stock_status {stock_status!r}, defaulting to outofstock")
        stock_status = "outofstock"

    cover_src = _find_cover(folder, data.get("assets") or [])
    if cover_src is None:
        warnings.append("no usable cover image found")

    return BookRecord(
        source_id=source_id,
        title=title,
        slug=slug,
        folder=folder,
        is_published=_clean(data.get("status")) == "publish",
        author=_clean(data.get("author")),
        isbn=isbn,
        isbn_match_confidence=isbn_match_confidence,
        sku=_clean(data.get("sku")),
        language=_clean(data.get("language")),
        description_html=_clean(data.get("description_html")),
        price=price,
        regular_price=regular_price,
        stock_status=stock_status,
        total_sales=_parse_int(data.get("total_sales")),
        published_at=_parse_date(data.get("published")),
        source_url=_clean(data.get("url")),
        cover_src=cover_src,
        warnings=warnings,
    )


def find_duplicates(records: list[BookRecord]) -> dict[str, list[BookRecord]]:
    """Group records that collide on source_id or slug. Any record caught in
    a collision is excluded from import — ambiguous data is surfaced for a
    human to resolve, never guessed at."""
    dupes: dict[str, list[BookRecord]] = {}
    by_source_id: dict[int, list[BookRecord]] = {}
    by_slug: dict[str, list[BookRecord]] = {}
    for r in records:
        by_source_id.setdefault(r.source_id, []).append(r)
        by_slug.setdefault(r.slug, []).append(r)
    for key, group in by_source_id.items():
        if len(group) > 1:
            dupes[f"source_id={key}"] = group
    for key, group in by_slug.items():
        if len(group) > 1:
            dupes[f"slug={key}"] = group
    return dupes


def cover_dest_name(record: BookRecord) -> str | None:
    if record.cover_src is None:
        return None
    return f"{record.slug}{record.cover_src.suffix.lower()}"


def _book_values(record: BookRecord, cover_path: str | None) -> dict:
    return dict(
        source_id=record.source_id,
        title=record.title,
        slug=record.slug,
        author=record.author,
        isbn=record.isbn,
        isbn_match_confidence=record.isbn_match_confidence,
        sku=record.sku,
        language=record.language,
        description_html=record.description_html,
        price=record.price,
        regular_price=record.regular_price,
        stock_status=record.stock_status,
        total_sales=record.total_sales,
        cover_image_path=cover_path,
        published_at=record.published_at,
        is_published=record.is_published,
        source_url=record.source_url,
    )


async def upsert_book(session, record: BookRecord, cover_path: str | None) -> None:
    """Insert or update by source_id. `stock_quantity` is set only on first
    insert (default 0) and is never part of the update set, so re-imports
    can't clobber an admin's manually configured stock."""
    insert_values = {**_book_values(record, cover_path), "stock_quantity": 0}
    update_values = {**_book_values(record, cover_path), "updated_at": func.now()}

    stmt = (
        pg_insert(Book)
        .values(**insert_values)
        .on_conflict_do_update(index_elements=["source_id"], set_=update_values)
    )
    await session.execute(stmt)


@dataclass
class ImportReport:
    backup_dir: str
    applied: bool
    inserted: list[str] = field(default_factory=list)
    updated: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)
    duplicates: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
    would_import: list[str] = field(default_factory=list)
    db_unreachable: bool = False

    def as_dict(self) -> dict:
        return {
            "backup_dir": self.backup_dir,
            "applied": self.applied,
            "db_unreachable": self.db_unreachable,
            "counts": {
                "inserted": len(self.inserted),
                "updated": len(self.updated),
                "would_import": len(self.would_import),
                "skipped": len(self.skipped),
                "duplicate_groups": len(self.duplicates),
            },
            "inserted": self.inserted,
            "updated": self.updated,
            "would_import": self.would_import,
            "skipped": self.skipped,
            "duplicates": self.duplicates,
            "warnings": self.warnings,
            "notes": self.notes,
        }

    def render(self) -> str:
        lines = [
            f"Book import report — {'APPLIED' if self.applied else 'DRY RUN (preview only)'}",
            f"backup dir: {self.backup_dir}",
            "",
        ]
        if self.db_unreachable:
            lines.append(
                "database unreachable — showing raw candidates only, "
                "no insert/update classification"
            )
            lines.append(f"candidate books:  {len(self.would_import)}")
        else:
            lines.append(f"would insert / inserted: {len(self.inserted)}")
            lines.append(f"would update / updated:  {len(self.updated)}")
        lines.append(f"skipped:                 {len(self.skipped)}")
        lines.append(f"duplicate groups:        {len(self.duplicates)}")
        for label, items in (
            ("Notes", self.notes),
            ("Skipped", self.skipped),
            ("Duplicates", self.duplicates),
            ("Warnings", self.warnings),
        ):
            if items:
                lines.append("")
                lines.append(f"{label}:")
                lines.extend(f"  - {item}" for item in items)
        return "\n".join(lines)


async def run_import(backup_dir: Path, cover_dest: Path, apply: bool) -> ImportReport:
    report = ImportReport(backup_dir=str(backup_dir), applied=apply)

    folders = discover_book_folders(backup_dir)
    records: list[BookRecord] = []
    for folder in folders:
        parsed = parse_book_folder(folder)
        if isinstance(parsed, SkippedFolder):
            report.skipped.append(f"{parsed.folder.name}: {parsed.reason}")
        else:
            records.append(parsed)

    dupes = find_duplicates(records)
    for key, group in dupes.items():
        report.duplicates.append(f"{key}: {[r.folder.name for r in group]}")
    duplicate_slugs = {r.slug for group in dupes.values() for r in group}
    records = [r for r in records if r.slug not in duplicate_slugs]

    for record in records:
        for w in record.warnings:
            report.warnings.append(f"{record.slug}: {w}")

    zero_stock_count = len(records)
    if zero_stock_count:
        report.notes.append(
            f"{zero_stock_count} book(s) will have stock_quantity=0 on first insert — "
            "the source export has no real quantity; set actual stock via admin before "
            "relying on it to block overselling"
        )

    if apply:
        # Applying must fail loudly if the DB isn't reachable — never a silent no-op.
        async with SessionLocal() as session:
            existing_ids = set(
                (await session.execute(select(Book.source_id))).scalars().all()
            )
            cover_dest.mkdir(parents=True, exist_ok=True)
            for record in records:
                label = f"{record.source_id} {record.slug}"
                will_update = record.source_id in existing_ids
                cover_name = cover_dest_name(record)
                cover_path = f"/books/{cover_name}" if cover_name else None
                if cover_name and record.cover_src:
                    shutil.copy2(_win_extended_path(record.cover_src), cover_dest / cover_name)
                await upsert_book(session, record, cover_path)
                (report.updated if will_update else report.inserted).append(label)
            await session.commit()
        return report

    # Dry run: DB read is best-effort — a preview should still work with no DB at all.
    try:
        async with SessionLocal() as session:
            existing_ids = set(
                (await session.execute(select(Book.source_id))).scalars().all()
            )
    except Exception:  # noqa: BLE001 - any connection/driver error degrades gracefully
        report.db_unreachable = True
        report.would_import = [f"{r.source_id} {r.slug}" for r in records]
        return report

    for record in records:
        label = f"{record.source_id} {record.slug}"
        (report.updated if record.source_id in existing_ids else report.inserted).append(label)

    return report


def parse_args(argv=None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Import the recovered book catalogue.")
    parser.add_argument("--backup-dir", type=Path, default=DEFAULT_BACKUP_DIR)
    parser.add_argument("--cover-dest", type=Path, default=DEFAULT_COVER_DEST)
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Actually write to the database and copy covers. Default is dry-run preview.",
    )
    parser.add_argument("--report-path", type=Path, default=None)
    return parser.parse_args(argv)


async def main_async(argv=None) -> ImportReport:
    args = parse_args(argv)
    report = await run_import(args.backup_dir, args.cover_dest, args.apply)
    print(report.render())
    report_path = args.report_path or (
        Path(__file__).resolve().parent
        / f"import_report_{'apply' if args.apply else 'dryrun'}.json"
    )
    report_path.write_text(json.dumps(report.as_dict(), indent=2), encoding="utf-8")
    print(f"\nfull report written to {report_path}")
    return report


def main(argv=None) -> None:
    asyncio.run(main_async(argv))


if __name__ == "__main__":
    main()
