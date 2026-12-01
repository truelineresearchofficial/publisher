"""Runtime configuration, sourced from environment / .env."""
from __future__ import annotations

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Portable default so a local (non-Docker) run on any OS writes somewhere
# sane inside the repo. The Docker image overrides this via the `UPLOAD_DIR`
# env var set directly in docker-compose.yml (not the shared .env, which a
# local run reads too) to its volume-backed absolute container path instead.
_DEFAULT_UPLOAD_DIR = str(Path(__file__).resolve().parent.parent / "var" / "uploads" / "covers")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # identity (for logs / sheet ownership)
    site_name: str = "publisher"
    app_env: str = "development"
    log_level: str = "INFO"

    # database
    database_url: str = "postgresql+asyncpg://trl:trl@localhost:5432/trueline_publisher"

    # google sheets
    sheets_sync_enabled: bool = True
    google_sa_json_path: str = "/run/secrets/google_sa.json"
    sheets_doc_id: str = ""
    reconciler_interval_seconds: int = 60
    sync_max_attempts: int = 8

    # anti-abuse
    rate_limit_default: str = "120/minute"
    rate_limit_submit: str = "10/minute"
    rate_limit_newsletter: str = "5/minute"
    rate_limit_checkout: str = "10/minute"
    rate_limit_registration: str = "5/minute"
    max_body_bytes: int = 32_768
    trusted_proxy_ips: str = "127.0.0.1"

    # admin-uploaded cover images
    upload_dir: str = _DEFAULT_UPLOAD_DIR
    max_cover_upload_bytes: int = 5_000_000

    # admin auth
    rate_limit_admin_login: str = "5/minute"
    admin_session_cookie_name: str = "tlp_admin_session"
    admin_session_ttl_minutes: int = 60
    admin_login_max_attempts: int = 5
    admin_login_lockout_minutes: int = 15


settings = Settings()
