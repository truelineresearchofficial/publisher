#!/usr/bin/env bash
# Restore a Trueline Publisher PostgreSQL backup created by backup-db.sh (or
# the CI deploy job's pre-deploy dump, same format). DESTRUCTIVE — drops and
# recreates the target database. Requires typing the project name to confirm.
#
# Usage: ./scripts/restore-db.sh /var/backups/trueline-publisher/db-20261119-120000.dump
set -euo pipefail

DUMP_FILE="${1:?Usage: $0 <path-to-dump-file>}"
[ -f "$DUMP_FILE" ] || { echo "ERROR: $DUMP_FILE not found" >&2; exit 1; }

PROJECT="${COMPOSE_PROJECT:-trueline-publisher}"

echo "This will DROP AND RECREATE the '${PROJECT}' database from:"
echo "  $DUMP_FILE"
echo "Everything currently in the database will be lost unless you already"
echo "have a separate backup of the current state (run backup-db.sh first"
echo "if you're not sure)."
echo
read -r -p "Type the project name (${PROJECT}) to confirm: " CONFIRM
if [ "$CONFIRM" != "$PROJECT" ]; then
  echo "Confirmation did not match — aborting. Nothing was touched."
  exit 1
fi

echo "Stopping the api so nothing writes during restore..."
docker compose stop api

echo "Dropping and recreating the database..."
docker compose exec -T db sh -c '
  set -e
  psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS \"$POSTGRES_DB\";"
  psql -U "$POSTGRES_USER" -d postgres -c "CREATE DATABASE \"$POSTGRES_DB\";"
'

echo "Restoring from dump (this can take a while for a large database)..."
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' < "$DUMP_FILE"

echo "Bringing the api back up (also applies any pending migrations)..."
docker compose up -d api

cat <<'EOF'

Restore complete. Verify with:
  curl -s http://127.0.0.1:${API_PORT:-8101}/api/health
  docker compose exec db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -c "select count(*) from books; select count(*) from orders;"

If the restored data isn't what you expected, STOP — do not run this script
again from a different dump without taking a fresh backup of the current
(now-restored) state first.
EOF
