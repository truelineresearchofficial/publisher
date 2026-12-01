#!/bin/sh
# Migrate, then serve. Single worker: in-memory rate limiting stays consistent.
#
# --forwarded-allow-ips is read from TRUSTED_PROXY_IPS (defaults to the
# loopback address if unset). It was previously hardcoded to "*", which
# meant uvicorn trusted an X-Forwarded-For header from *any* peer able to
# reach the container on the Docker network — not just the host Nginx — so
# anything else on that network could forge a client IP and bypass
# rate limiting / poison source_ip in the audit log and submissions table.
# See DEPLOY.md "Reverse proxy trust" for how to set this correctly in prod.
set -e
alembic upgrade head
exec uvicorn app.main:app \
  --host 0.0.0.0 --port 8000 \
  --workers 1 \
  --proxy-headers --forwarded-allow-ips="${TRUSTED_PROXY_IPS:-127.0.0.1}"
