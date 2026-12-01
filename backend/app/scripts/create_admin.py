"""Create or reset the single admin account.

Never embeds a credential in source: username and password are always
supplied interactively (password input is hidden via `getpass`, never
accepted as a CLI argument, so it can't leak into shell history or a
process list). Only the Argon2id hash is ever persisted.

Usage (from backend/, with the project's venv active):
    python -m app.scripts.create_admin
    python -m app.scripts.create_admin --username ops@truelinepublisher.in
"""
from __future__ import annotations

import argparse
import asyncio
import getpass

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Admin
from app.services.auth import hash_password

MIN_PASSWORD_LENGTH = 12


def _prompt_password() -> str:
    while True:
        password = getpass.getpass("Password (input hidden): ")
        if len(password) < MIN_PASSWORD_LENGTH:
            print(f"Password must be at least {MIN_PASSWORD_LENGTH} characters.")
            continue
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            print("Passwords did not match — try again.")
            continue
        return password


async def main_async(username: str | None) -> None:
    username = (username or input("Admin username: ")).strip()
    if not username:
        raise SystemExit("Username cannot be empty.")
    password = _prompt_password()

    async with SessionLocal() as session:
        existing = (
            await session.execute(select(Admin).where(Admin.username == username))
        ).scalar_one_or_none()
        if existing is not None:
            existing.password_hash = hash_password(password)
            existing.failed_login_attempts = 0
            existing.locked_until = None
            await session.commit()
            print(f"Password updated for existing admin '{username}'.")
            return

        admin = Admin(username=username, password_hash=hash_password(password))
        session.add(admin)
        await session.commit()
        print(f"Admin '{username}' created.")


def parse_args(argv=None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Create or reset the admin account.")
    parser.add_argument("--username", default=None, help="Admin username (prompted if omitted).")
    return parser.parse_args(argv)


def main(argv=None) -> None:
    args = parse_args(argv)
    asyncio.run(main_async(args.username))


if __name__ == "__main__":
    main()
