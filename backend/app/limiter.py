"""Shared slowapi limiter (in-memory; correct only with a single worker)."""
from __future__ import annotations

from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import settings

# In-memory storage is consistent because the API runs `uvicorn --workers 1`
# (see entrypoint.sh). Scaling workers later REQUIRES moving this to Redis.
#
# `default_limits` applies to every route that has no route-specific
# `@limiter.limit(...)` of its own — e.g. the public book catalogue and the
# admin inventory/order/audit endpoints had no rate limit at all before this
# (Milestone 5 finding). It's deliberately generous: a floor against blunt
# scraping/abuse, not a replacement for the tighter per-endpoint limits on
# login/checkout/submissions.
limiter = Limiter(key_func=get_remote_address, default_limits=[settings.rate_limit_default])
