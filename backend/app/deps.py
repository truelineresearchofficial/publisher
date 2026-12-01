"""Shared FastAPI dependencies. `require_admin` is the single real
access-control boundary for every admin route: it resolves the admin
strictly from the server-validated session cookie, never from anything
else in the request."""
from __future__ import annotations

from fastapi import Cookie, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import get_db
from app.models import Admin
from app.services.auth import get_admin_for_session


async def require_admin(
    db: AsyncSession = Depends(get_db),
    session_token: str | None = Cookie(default=None, alias=settings.admin_session_cookie_name),
) -> Admin:
    if not session_token:
        raise HTTPException(401, "Not authenticated.")
    admin = await get_admin_for_session(db, session_token)
    if admin is None:
        raise HTTPException(401, "Session expired or invalid. Please log in again.")
    return admin
