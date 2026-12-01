#!/usr/bin/env bash
# Ad-hoc PostgreSQL backup for Trueline Publisher. Run from the repo root on
# the server (anywhere docker-compose.yml is visible). Writes a timestamped
# pg_dump custom-format archive to /var/backups/<project>/ — the same
# directory and format the CI deploy job already dumps to before every
# deploy (.github/workflows/ci.yml). Use this one for on-demand or cron use
# (e.g. a nightly cron entry) between deploys.
set -euo pipefail

PROJECT="${COMPOSE_PROJECT:-trueline-publisher}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/${PROJECT}}"
KEEP="${BACKUP_KEEP:-10}"
TS=$(date +%Y%m%d-%H%M%S)
OUT="${BACKUP_DIR}/db-${TS}.dump"

mkdir -p "$BACKUP_DIR"

echo "Backing up ${PROJECT} database -> ${OUT}"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc -Z6 "$POSTGRES_DB"' > "$OUT"

if [ ! -s "$OUT" ]; then
  echo "ERROR: backup file is empty — removing it and failing." >&2
  rm -f "$OUT"
  exit 1
fi

# Sanity-check: a valid pg_dump custom-format archive starts with "PGDMP".
if ! head -c5 "$OUT" | grep -q "PGDMP"; then
  echo "ERROR: $OUT doesn't look like a pg_dump custom archive — removing it and failing." >&2
  rm -f "$OUT"
  exit 1
fi

# Retention: keep only the most recent $KEEP dumps.
ls -t "${BACKUP_DIR}"/db-*.dump 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm

SIZE=$(du -h "$OUT" | cut -f1)
echo "Backup complete: $OUT ($SIZE)"
