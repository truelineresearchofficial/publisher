# DEPLOY — Trueline Publishers (first-time server setup)

Target: **contabo-damu** (45.136.17.109, Ubuntu 24.04, Nginx + Docker).
Domain: **truelinepublishers.yazhl.dpdns.org**. Ports (loopback): api `8101`,
frontend `8111`, postgres `5446`. Install path: `/var/www/tools/trueline-publisher`.

The flow is identical to the Research repo — only the names/ports/domain differ.

---

## 0. DNS

`truelinepublishers.yazhl.dpdns.org → 45.136.17.109`. Verify with `dig +short`.

## 1. GitHub repo (org `truelineresearchofficial`, repo `publisher`)

Local push over **SSH**; server pulls via **PAT over HTTPS** (§2).

```bash
git init
git config user.name  "Damu"
git config user.email "damu.tealorca@gmail.com"
git add -A
git commit -m "feat: forms backend + dockerised stack + CI/CD"
git branch -M main
git remote add origin git@github.com:truelineresearchofficial/publisher.git
git push -u origin main
```

## 2. Fine-grained PAT (server-side `git pull` only — NOT a CI secret)

Fine-grained token, owner **truelineresearchofficial**, repo `publisher`,
**Contents: Read-only**, 90-day expiry.

```bash
sudo install -d -o $USER -g $USER /var/www/tools
cd /var/www/tools
git config --global credential.helper store
git clone https://<PAT>@github.com/truelineresearchofficial/publisher.git trueline-publisher
chmod 600 ~/.git-credentials
```

(If both Trueline repos share the box, the global `credential.helper store` +
`~/.git-credentials` already holds both tokens.)

## 3. SSH deploy key + GitHub secrets

Reuse the same approach as Research (a separate key is fine, or reuse the deploy
key if the same deploy user serves both). Secrets on the `trueline-publisher` repo:
`DEPLOY_HOST=45.136.17.109`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` (private), optional
`DEPLOY_SSH_PORT`. PAT is **not** a secret.

## 4. Secrets + env

```bash
cd /var/www/tools/trueline-publisher/backend
cp .env.example .env
#  - POSTGRES_PASSWORD = openssl rand -hex 24 (mirror it inside DATABASE_URL)
#  - SHEETS_DOC_ID = the Publisher Google Sheet id
chmod 600 .env
install -d -m 700 secrets
nano secrets/google_sa.json && chmod 600 secrets/google_sa.json
```

Share the **Publisher** Sheet doc with the service-account email (Editor). The
SA may be the same one used for Research — just share both docs with it; each
backend targets its own `SHEETS_DOC_ID`.

## 5. Backups dir

```bash
sudo install -d -m 700 -o $USER /var/backups/trueline-publisher
```

## 6. First build + run

```bash
cd /var/www/tools/trueline-publisher
docker compose up -d --build
curl -s http://127.0.0.1:8101/api/health     # {"status":"ok"}
```

## 7. Host Nginx vhost + TLS

Same vhost as Research with these substitutions:
`server_name truelinepublishers.yazhl.dpdns.org;`, `/api/ -> 127.0.0.1:8101`,
`/ -> 127.0.0.1:8111`, cert path under `…/truelinepublishers.yazhl.dpdns.org/`.

```bash
sudo certbot certonly --webroot -w /var/www/certbot -d truelinepublishers.yazhl.dpdns.org
sudo nginx -t && sudo systemctl reload nginx
```

**The vhost MUST include these directives** (the app containers only ever see
plain HTTP on the loopback interface — HSTS and the forwarded-proto header
belong at this layer, not in the containers):

```nginx
# Inside the `server { listen 443 ssl; ... }` block, alongside the existing
# proxy_pass directives for /api/ and /:
add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-For $remote_addr;   # overwrite, do NOT append
proxy_set_header Host $host;
# client_max_body_size must stay above backend's max_cover_upload_bytes
# (5_000_000) plus multipart overhead, or nginx's own 1m default 413s a
# valid cover upload before the app's own correct check ever runs — put
# this inside the /api/ location (or the server block).
client_max_body_size 6291456;

# Plain-HTTP server block: redirect everything to HTTPS, don't proxy it.
server {
    listen 80;
    server_name truelinepublishers.yazhl.dpdns.org;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 301 https://$host$request_uri; }
}
```

`proxy_set_header X-Forwarded-For $remote_addr;` (not
`$proxy_add_x_forwarded_for`) matters here: it **overwrites** any
`X-Forwarded-For` the client sent rather than appending to it, so a client
can't prepend a spoofed IP ahead of nginx's own and have it mistaken for the
real one downstream.

### Reverse proxy trust (`TRUSTED_PROXY_IPS`)

The API trusts `X-Forwarded-For` (for rate limiting, and for the `source_ip`
recorded on submissions/orders/admin sessions) only from the peer(s) listed
in `TRUSTED_PROXY_IPS` — set in `backend/.env`. Because the `api` container
is reached through Docker's published-port NAT, the peer uvicorn actually
sees is **not** `127.0.0.1` — it's the Docker bridge gateway. Determine it
on the server after `docker compose up -d` has run once:

```bash
docker network inspect trueline-publisher_default \
  --format '{{(index .IPAM.Config 0).Gateway}}'
# e.g. 172.18.0.1 — put exactly this in backend/.env:
#   TRUSTED_PROXY_IPS=172.18.0.1
```

Then `docker compose up -d api` to pick it up. If this is left at the
default (`127.0.0.1`), rate limiting and source-IP logging will silently
stop working correctly (uvicorn won't trust the forwarded header from the
real gateway address and will fall back to seeing every request as coming
from the Docker bridge itself) — **verify this is set correctly before
go-live**, not after.

### Security headers verification

After the vhost is live, confirm headers actually reach the browser (they're
set at three layers — host Nginx for HSTS, the frontend container's Nginx
for the SPA, and FastAPI middleware for the API — verify all three):

```bash
curl -sI https://truelinepublishers.yazhl.dpdns.org/ | grep -iE "strict-transport|x-content-type|x-frame|referrer-policy|content-security-policy"
curl -sI https://truelinepublishers.yazhl.dpdns.org/api/health | grep -iE "x-content-type|x-frame|referrer-policy"
```

The frontend ships `Content-Security-Policy-Report-Only` (not enforced yet —
see `frontend/nginx/default.conf` for why). Open the live site in a browser
with devtools open and click through every page; if the console shows zero
CSP violations after a full click-through, promote it to a real
`Content-Security-Policy` header and redeploy.

## 8. Smoke test

```bash
curl -s https://truelinepublishers.yazhl.dpdns.org/api/health
# submit each form on the live site; rows land in Postgres and in the Sheet tabs
# Contact / Submit / Reviewer / Newsletter within ~60s.
docker compose exec db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c "select form_type,variant,email,synced from submissions order by created_at desc limit 8;"
```

Verify the manuscript `/submit` form: article type + the originality checkbox are
required; a deep-link refresh on `/journals/the-journal` returns 200 (SPA fallback).

## 9. Day-2 operations: backups, restore, rollback

### Automatic backups

Every push to `main`/`dev` that triggers a deploy (`.github/workflows/ci.yml`,
`deploy` job) already takes a `pg_dump` of the live database into
`/var/backups/<project>/db-<timestamp>.dump` **before** pulling new code or
rebuilding, and keeps the last 10. It also tags the outgoing `api` image as
`:rollback` before rebuilding. This happens unconditionally on every deploy —
no action needed, but it only protects you across *deploys*, not between them.

### On-demand / scheduled backups

For backups between deploys (recommended: a nightly cron job), use
`scripts/backup-db.sh` from the repo root on the server:

```bash
cd /var/www/tools/trueline-publisher   # or /var/www/publisher-prod for prod
./scripts/backup-db.sh
# writes /var/backups/trueline-publisher/db-<timestamp>.dump, keeps last 10
```

Cron example (2am daily):
```
0 2 * * * cd /var/www/publisher-prod && ./scripts/backup-db.sh >> /var/log/trueline-publisher-backup.log 2>&1
```

Verified working end-to-end against a live database during the Milestone 5
audit: produces a valid `pg_dump` custom-format archive (`pg_restore --list`
confirmed all 8 tables present — `books`, `orders`, `order_items`,
`submissions`, `admins`, `admin_sessions`, `audit_logs`, `alembic_version`).

### Restore

**Destructive** — drops and recreates the database. Requires typing the
project name to confirm; refuses to proceed otherwise.

```bash
cd /var/www/tools/trueline-publisher
./scripts/restore-db.sh /var/backups/trueline-publisher/db-20261119-020000.dump
```

This stops the `api` container (so nothing writes mid-restore), drops +
recreates the database, `pg_restore`s the dump, then brings `api` back up
(which re-runs `alembic upgrade head` — harmless if the schema already
matches). Take a *fresh* backup of the current state before restoring an
older one, in case the restore target turns out to be wrong.

### Rollback (bad deploy, schema is fine — just revert code)

```bash
cd /var/www/tools/trueline-publisher   # or the prod dir
git log --oneline -5                    # find the last-known-good commit
git checkout <good-sha> -- .
docker compose up -d --no-deps api frontend
# or, if the previous image is still tagged (same-deploy rollback only):
docker tag trueline-publisher-api:rollback trueline-publisher-api:latest
docker compose up -d --no-deps api
```

### Rollback (bad deploy, migration needs undoing too)

Only if the new migration is actually broken — most migrations in this repo
are additive (`CREATE TABLE`) and don't need reverting just because the code
built on top of them had a bug; reverting the code (above) is usually enough.
If the migration itself must be undone:

```bash
docker compose exec api alembic downgrade -1   # one revision back
# then roll back the code as above
```

Every migration in `backend/migrations/versions/` has a `downgrade()`;
verified by inspection — none are irreversible. Note: the live server at
`truelinepublishers.yazhl.dpdns.org` is currently running the pre-Milestone-0
forms-only version of this app — none of the Milestone 0–5 work (books,
cart/checkout, admin, audit log) has been deployed there yet, so migrations
`0002`–`0005` have only ever run against local/CI databases so far.

### First restore/rollback on a fresh environment

Do a full backup → restore → verify cycle once, on a non-production
environment, before relying on these scripts for a real incident. This audit
tested `backup-db.sh` for real (see above) but deliberately did **not** run
`restore-db.sh` against the only database that exists right now, since it's
destructive and there was nothing to practice-restore *to*.

## 10. Pre-go-live checklist

Everything below should be true before pointing DNS at this server or
enabling public access — see the Milestone 5 production-readiness report for
what's already verified vs. what's still an operator action:

- [ ] `backend/.env` has a strong, unique `POSTGRES_PASSWORD` (never the
      `.env.example` placeholder)
- [ ] `APP_ENV=production` in `backend/.env` (gates the admin cookie's
      `Secure` flag — if this is wrong, the admin session cookie ships
      without `Secure` even over real HTTPS)
- [ ] `TRUSTED_PROXY_IPS` set to the actual Docker bridge gateway (§7 above),
      not left at the `127.0.0.1` default
- [ ] Host Nginx vhost has the HSTS header and the forwarded-header
      directives from §7, and HTTP→HTTPS redirect is in place
- [ ] `backend/secrets/google_sa.json` present, `chmod 600`, and the sheet
      shared with that service account
- [ ] `/var/backups/trueline-publisher` exists and a cron backup is scheduled
- [ ] No admin account exists until you create one yourself:
      `docker compose exec api python -m app.scripts.create_admin`
      (interactive prompt — never pass the password as an argument)
- [ ] All 48 books still have `stock_quantity = 0` until real inventory is
      entered via `/admin/books` — checkout will correctly reject every order
      until that happens, which is expected
- [ ] CI is green on the commit being deployed (`ruff`, `pytest`, `tsc`,
      `vitest`, `vite build` — see workflow for exact steps)

## 11. Update the server profile

Record ports `8101/8111/5446`, the vhost, the backup path, and the
`TRUSTED_PROXY_IPS` value you determined in
`.claude/deployment-knowledge/server-profiles/contabo-damu.md`.
