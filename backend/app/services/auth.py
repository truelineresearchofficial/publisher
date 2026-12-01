"""Admin authentication: Argon2id password hashing + server-side, revocable
sessions.

The session cookie carries only a random opaque token (`secrets.token_urlsafe`,
256 bits). The DB never stores that token — only its SHA-256 hash — so a
database leak alone can't be replayed as a live session (same reasoning as
hashing passwords, just for bearer tokens instead). Sessions expire on a
sliding window: `get_admin_for_session` pushes `expires_at` forward on every
authenticated request, so idle sessions actually time out.
"""
from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import Admin, AdminSession

_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def authenticate(db: AsyncSession, username: str, password: str) -> Admin | None:
    """Verify credentials, enforcing lockout after repeated failures.

    Always does the same amount of work (a password hash verify) whether or
    not the username exists, via a dummy hash — keeps timing from leaking
    which part of the login was wrong, on top of the generic error message.
    """
    admin = (
        await db.execute(select(Admin).where(Admin.username == username))
    ).scalar_one_or_none()

    now = datetime.now(UTC)
    if admin is not None and admin.locked_until is not None and admin.locked_until > now:
        return None

    if admin is None:
        # Burn roughly the same time as a real verify so login timing doesn't
        # reveal whether the username exists.
        verify_password(password, _hasher.hash(secrets.token_hex(16)))
        return None

    if not verify_password(password, admin.password_hash):
        admin.failed_login_attempts += 1
        if admin.failed_login_attempts >= settings.admin_login_max_attempts:
            admin.locked_until = now + timedelta(minutes=settings.admin_login_lockout_minutes)
        await db.commit()
        return None

    admin.failed_login_attempts = 0
    admin.locked_until = None
    admin.last_login_at = now
    await db.commit()
    return admin


async def create_session(
    db: AsyncSession, admin: Admin, source_ip: str | None, user_agent: str | None
) -> str:
    token = secrets.token_urlsafe(32)
    session = AdminSession(
        admin_id=admin.id,
        token_hash=_hash_token(token),
        expires_at=datetime.now(UTC) + timedelta(minutes=settings.admin_session_ttl_minutes),
        source_ip=source_ip,
        user_agent=user_agent,
    )
    db.add(session)
    await db.commit()
    return token


async def get_admin_for_session(db: AsyncSession, token: str) -> Admin | None:
    """Validate a raw session token, sliding its expiry forward if valid.
    Returns None for a missing, unknown, or expired session."""
    session = (
        await db.execute(
            select(AdminSession).where(AdminSession.token_hash == _hash_token(token))
        )
    ).scalar_one_or_none()
    if session is None:
        return None

    now = datetime.now(UTC)
    if session.expires_at < now:
        await db.execute(delete(AdminSession).where(AdminSession.id == session.id))
        await db.commit()
        return None

    session.expires_at = now + timedelta(minutes=settings.admin_session_ttl_minutes)
    admin = await db.get(Admin, session.admin_id)
    await db.commit()
    return admin


async def revoke_session(db: AsyncSession, token: str) -> None:
    await db.execute(delete(AdminSession).where(AdminSession.token_hash == _hash_token(token)))
    await db.commit()
