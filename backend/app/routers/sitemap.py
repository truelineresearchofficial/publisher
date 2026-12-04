"""GET /sitemap.xml — dynamic XML sitemap.

Registered on `app` directly (no `/api` prefix) so it can be reached at the
literal root path a crawler expects; `frontend/nginx/default.conf` proxies
`/sitemap.xml` to this route the same way it already proxies `/api/`.

Static pages carry no `<lastmod>` — there is no real "last modified" date
tracked anywhere for them, and inventing one would violate the project's
own "never invent a modification date" rule. Book URLs use their real
`published_at`/`updated_at` from Postgres.
"""
from __future__ import annotations

from datetime import date, datetime
from urllib.parse import quote
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.models import Book

router = APIRouter()

SITE_URL = "https://www.truelinepublisher.in"

# Every static, public, crawlable route in the SPA (App.tsx) that isn't
# admin/login/cart/checkout/register/not-found. Author-service and
# institution-highlight sub-routes are enumerated explicitly since their
# slugs live in frontend TypeScript data files, not the database.
STATIC_PATHS = [
    "/",
    "/about",
    "/editorial-standards",
    "/indexing",
    "/books",
    "/bookstore",
    "/author-services",
    "/author-services/book-publication",
    "/author-services/research-development",
    "/author-services/manuscript-editing",
    "/author-services/simulation-data-analysis",
    "/author-services/publication-support",
    "/author-services/conference-organization",
    "/author-services/industry-reports",
    "/institutions",
    "/institutions/international-conferences",
    "/institutions/research-publications",
    "/institutions/student-research-guidance",
    "/institutions/faculty-development",
    "/institutions/accreditation-ranking",
    "/institutions/innovation-ipr",
    "/institutions/centre-of-excellence",
    "/institutions/research-impact",
    "/institutions/industry-collaboration",
    "/contact",
    "/terms",
    "/privacy",
]


def _url_entry(path: str, lastmod: date | datetime | None = None) -> str:
    loc = escape(f"{SITE_URL}{path}")
    if lastmod is None:
        return f"  <url>\n    <loc>{loc}</loc>\n  </url>\n"
    # `datetime` is a subclass of `date` — check it first, or every
    # `updated_at` (a DateTime) would wrongly take the plain-date branch's
    # sibling and print full microsecond precision instead of YYYY-MM-DD.
    value = lastmod.date().isoformat() if isinstance(lastmod, datetime) else lastmod.isoformat()
    return f"  <url>\n    <loc>{loc}</loc>\n    <lastmod>{value}</lastmod>\n  </url>\n"


@router.get("/sitemap.xml")
async def sitemap(db: AsyncSession = Depends(get_db)) -> Response:
    rows = (
        await db.execute(
            select(Book.slug, Book.published_at, Book.updated_at).where(
                Book.is_published.is_(True)
            )
        )
    ).all()

    parts = ['<?xml version="1.0" encoding="UTF-8"?>\n']
    parts.append('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')

    for path in STATIC_PATHS:
        parts.append(_url_entry(path))

    for slug, published_at, updated_at in rows:
        # Matches the frontend's own encodeURIComponent(slug) in every Link
        # to a book page (see Bookstore.tsx) — a handful of slugs are
        # themselves literal percent-encoded bytes (Tamil titles recovered
        # from the WooCommerce export) and must be re-encoded the same way
        # here or the emitted URL wouldn't match a real crawlable link.
        encoded_slug = quote(slug, safe="")
        parts.append(_url_entry(f"/bookstore/{encoded_slug}", published_at or updated_at))

    parts.append("</urlset>\n")

    return Response(content="".join(parts), media_type="application/xml")
