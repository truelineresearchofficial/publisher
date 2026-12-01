"""Admin auth + read-only dashboard. Every route except /login requires a
valid session via `require_admin` — the real access-control boundary lives
here, server-side; the frontend's own login-gate is a UX convenience only.

(No `from __future__ import annotations`, same reasoning as submissions.py
and orders.py — kept consistent for any `Body(...)` endpoint.)
"""
import structlog
from fastapi import APIRouter, Body, Cookie, Depends, HTTPException, Request, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.deps import require_admin
from app.limiter import limiter
from app.logging import hash_email
from app.models import Book, CustomerRegistration, Order
from app.schemas.admin import (
    AdminDashboardSummary,
    AdminLoginRequest,
    AdminOrderSummary,
    AdminOut,
)
from app.services.auth import authenticate, create_session, revoke_session

router = APIRouter()
log = structlog.get_logger()

RECENT_ORDERS_LIMIT = 20


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.admin_session_cookie_name,
        value=token,
        httponly=True,
        secure=settings.app_env == "production",
        samesite="strict",
        max_age=settings.admin_session_ttl_minutes * 60,
        path="/",
    )


@router.post("/admin/login", response_model=AdminOut)
@limiter.limit(settings.rate_limit_admin_login)
async def admin_login(
    request: Request,
    response: Response,
    payload: AdminLoginRequest = Body(...),
    db: AsyncSession = Depends(get_db),
) -> AdminOut:
    admin = await authenticate(db, payload.username, payload.password)
    if admin is None:
        # Username is typically an email; hash it rather than logging PII in
        # cleartext, same convention as submissions.py's hash_email() use.
        log.info("admin_login_failed", username_hash=hash_email(payload.username))
        raise HTTPException(401, "Invalid username or password.")

    source_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    token = await create_session(db, admin, source_ip, user_agent)
    _set_session_cookie(response, token)

    log.info("admin_login_success", admin_id=str(admin.id))
    return AdminOut.model_validate(admin)


@router.post("/admin/logout", status_code=204)
async def admin_logout(
    response: Response,
    db: AsyncSession = Depends(get_db),
    session_token: str | None = Cookie(default=None, alias=settings.admin_session_cookie_name),
) -> None:
    if session_token:
        await revoke_session(db, session_token)
    response.delete_cookie(settings.admin_session_cookie_name, path="/")


@router.get("/admin/me", response_model=AdminOut)
async def admin_me(admin=Depends(require_admin)) -> AdminOut:
    return AdminOut.model_validate(admin)


@router.get("/admin/dashboard", response_model=AdminDashboardSummary)
async def admin_dashboard(
    db: AsyncSession = Depends(get_db), admin=Depends(require_admin)
) -> AdminDashboardSummary:
    total_books = (await db.execute(select(func.count()).select_from(Book))).scalar_one()
    published_books = (
        await db.execute(select(func.count()).select_from(Book).where(Book.is_published.is_(True)))
    ).scalar_one()
    out_of_stock_books = (
        await db.execute(
            select(func.count()).select_from(Book).where(Book.stock_status == "outofstock")
        )
    ).scalar_one()
    total_orders = (await db.execute(select(func.count()).select_from(Order))).scalar_one()
    awaiting_payment = (
        await db.execute(
            select(func.count()).select_from(Order).where(Order.status == "AWAITING_PAYMENT")
        )
    ).scalar_one()
    total_customers = (
        await db.execute(select(func.count()).select_from(CustomerRegistration))
    ).scalar_one()

    async def _registration_count(status: str) -> int:
        return (
            await db.execute(
                select(func.count())
                .select_from(CustomerRegistration)
                .where(CustomerRegistration.status == status)
            )
        ).scalar_one()

    recent = (
        (
            await db.execute(
                select(Order).order_by(Order.created_at.desc()).limit(RECENT_ORDERS_LIMIT)
            )
        )
        .scalars()
        .all()
    )

    return AdminDashboardSummary(
        total_books=total_books,
        published_books=published_books,
        unpublished_books=total_books - published_books,
        out_of_stock_books=out_of_stock_books,
        total_orders=total_orders,
        orders_awaiting_payment=awaiting_payment,
        total_customers=total_customers,
        pending_registrations=await _registration_count("pending"),
        in_progress_registrations=await _registration_count("in_progress"),
        approved_registrations=await _registration_count("approved"),
        rejected_registrations=await _registration_count("rejected"),
        recent_orders=[AdminOrderSummary.model_validate(o) for o in recent],
    )
