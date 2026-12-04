"""FastAPI app: ingest endpoint, consistent error envelope, Sheets reconciler."""
from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from uuid import uuid4

import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIASGIMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import settings
from app.limiter import limiter
from app.logging import configure_logging
from app.routers import (
    admin,
    admin_audit,
    admin_books,
    admin_orders,
    admin_registrations,
    books,
    health,
    orders,
    registrations,
    sitemap,
    submissions,
)
from app.services.reconciler import reconciler_loop

configure_logging(settings.log_level)
log = structlog.get_logger()


def _envelope(
    request: Request, status: int, code: str, message: str, fields: list | None = None
) -> JSONResponse:
    body = {
        "error": {
            "code": code,
            "message": message,
            "fields": fields or [],
            "request_id": getattr(request.state, "request_id", None),
        }
    }
    return JSONResponse(status_code=status, content=body)


@asynccontextmanager
async def lifespan(app: FastAPI):
    stop = asyncio.Event()
    task = asyncio.create_task(reconciler_loop(stop))
    log.info("startup", site=settings.site_name, env=settings.app_env)
    try:
        yield
    finally:
        stop.set()
        await task


app = FastAPI(title="Trueline Publishers — forms API", lifespan=lifespan)
app.state.limiter = limiter
# Required for `limiter`'s `default_limits` to apply to routes that have no
# route-specific `@limiter.limit(...)` of their own (e.g. GET /v1/books, the
# whole admin API) — without this middleware, default_limits is silently a
# no-op and only explicitly decorated routes are ever rate-limited.
#
# Specifically the ASGI variant, not `SlowAPIMiddleware`: slowapi's
# `BaseHTTPMiddleware`-based `SlowAPIMiddleware` can't await an async
# exception handler and silently falls back to slowapi's own flat-string
# 429 body instead of ours (`on_rate_limited` below) — verified by curling
# a 429 against each and comparing response bodies. `SlowAPIASGIMiddleware`
# awaits it correctly, so 429s stay inside the app's one error envelope
# shape documented in CLAUDE.md, matching decorated routes like /admin/login.
app.add_middleware(SlowAPIASGIMiddleware)


# ---- middleware ----------------------------------------------------------
@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("x-request-id") or f"req_{uuid4().hex[:16]}"
    request.state.request_id = request_id
    structlog.contextvars.bind_contextvars(request_id=request_id)

    # Hard body-size guard (defence in depth; nginx also caps). The cover
    # upload is the one route that legitimately carries a multi-MB body —
    # applying the tiny JSON-form limit to it rejected every real image
    # before the route's own (correct) `max_cover_upload_bytes` check ever
    # ran. Still a hard ceiling either way, just the right one per route.
    is_cover_upload = request.url.path.startswith("/api/v1/admin/books/") and (
        request.url.path.endswith("/cover")
    )
    limit = settings.max_cover_upload_bytes if is_cover_upload else settings.max_body_bytes
    cl = request.headers.get("content-length")
    if cl and cl.isdigit() and int(cl) > limit:
        return _envelope(request, 413, "payload_too_large", "Request body is too large.")

    try:
        response = await call_next(request)
    finally:
        structlog.contextvars.clear_contextvars()
    response.headers["X-Request-ID"] = request_id
    return response


@app.middleware("http")
async def security_headers(request: Request, call_next):
    """API responses are JSON, never HTML, but these cost nothing and close
    off a few browser-side footguns (MIME-sniffing, framing, leaking the
    admin cookie's host via Referer on an outbound link). HSTS belongs at
    the TLS-terminating host Nginx, not here — see DEPLOY.md."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = (
        "geolocation=(), camera=(), microphone=(), payment=()"
    )
    return response


# ---- error envelope handlers --------------------------------------------
@app.exception_handler(RequestValidationError)
async def on_validation_error(request: Request, exc: RequestValidationError):
    fields = []
    for e in exc.errors():
        loc = [str(p) for p in e["loc"] if p != "body"]
        fields.append({"loc": ".".join(loc), "msg": e["msg"]})
    return _envelope(
        request, 422, "validation_error", "One or more fields are invalid.", fields
    )


@app.exception_handler(RateLimitExceeded)
async def on_rate_limited(request: Request, exc: RateLimitExceeded):
    return _envelope(
        request, 429, "rate_limited", "Too many requests. Please try again shortly."
    )


@app.exception_handler(StarletteHTTPException)
async def on_http_error(request: Request, exc: StarletteHTTPException):
    code = {
        400: "bad_request",
        404: "not_found",
        409: "conflict",
        413: "payload_too_large",
    }.get(exc.status_code, "error")
    return _envelope(request, exc.status_code, code, str(exc.detail))


@app.exception_handler(Exception)
async def on_unhandled(request: Request, exc: Exception):
    log.error("unhandled_error", error=f"{type(exc).__name__}: {exc}")
    return _envelope(request, 500, "internal", "Something went wrong. Please try again.")


# ---- routes --------------------------------------------------------------
app.include_router(health.router, prefix="/api")
app.include_router(submissions.router, prefix="/api/v1")
app.include_router(books.router, prefix="/api/v1")
app.include_router(orders.router, prefix="/api/v1")
app.include_router(registrations.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(admin_books.router, prefix="/api/v1")
app.include_router(admin_orders.router, prefix="/api/v1")
app.include_router(admin_audit.router, prefix="/api/v1")
app.include_router(admin_registrations.router, prefix="/api/v1")
# No /api prefix — this needs to live at the literal root path a crawler
# expects (/sitemap.xml). frontend/nginx/default.conf proxies that exact
# path to this container the same way it already proxies /api/.
app.include_router(sitemap.router)

# Admin-uploaded cover images — public, unauthenticated (cover art must be
# visible on the storefront), served directly by the API so this needs no
# Nginx change: both the dev and prod Nginx already route all of /api/* to
# this container. `check_dir=False` so a fresh container without any uploads
# yet doesn't fail at startup — the upload endpoint creates the directory.
app.mount(
    "/api/uploads/covers",
    StaticFiles(directory=settings.upload_dir, check_dir=False),
    name="covers",
)
