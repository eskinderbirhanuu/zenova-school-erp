#!/usr/bin/env bash
# Restore a ZENOVA database backup — command line, for a technician on the server.
#
#   scripts/restore-backup.sh <backup-filename>
#   scripts/restore-backup.sh --list
#
# Use this when the web UI cannot be reached (that is the usual reason a restore
# is needed). It does what the API does, in the same order:
#   1. take a safety snapshot of the CURRENT database;
#   2. restore the chosen file;
#   3. print a health summary (the backend must be restarted afterwards).
#
# Environment:
#   ENV_FILE   deploy/.env.vps            (compose variables)
#   COMPOSE    deploy/docker-compose.vps.yml
#   SERVICE    backend                    (compose service to run inside)
#
# The script never deletes a backup and never guesses a filename.
set -euo pipefail

ENV_FILE=${ENV_FILE:-deploy/.env.vps}
COMPOSE=${COMPOSE:-deploy/docker-compose.vps.yml}
SERVICE=${SERVICE:-backend}

usage() {
  sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
}

[ $# -ge 1 ] || usage
[ -f "$ENV_FILE" ] || { echo "env file not found: $ENV_FILE" >&2; exit 2; }

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE" "$@"
}

if [ "$1" = "--list" ]; then
  compose exec -T "$SERVICE" python - <<'PY'
from app.services import backup_service
rows = backup_service.list_backups()
if not rows:
    print("No backups found in", backup_service.BACKUP_DIR)
for row in rows:
    print(f"{row['filename']:<48} {row.get('size_display', '?'):>10}  {row.get('created_at', '')}")
PY
  exit 0
fi

FILENAME=$1
# Same rule the API applies: a plain file name in the backup directory, nothing else.
case "$FILENAME" in
  */*|*..*) echo "Refusing filename outside the backup directory: $FILENAME" >&2; exit 2 ;;
esac
case "$FILENAME" in
  zenova_*.sql|zenova_*.sql.age|zenova_*.sql.gpg) ;;
  *) echo "Not a ZENOVA backup filename: $FILENAME" >&2; exit 2 ;;
esac

echo "==> Checking the backup exists"
compose exec -T "$SERVICE" python - "$FILENAME" <<'PY'
import os, sys
from app.services import backup_service
name = os.path.basename(sys.argv[1])
path = os.path.join(backup_service.BACKUP_DIR, name)
if not os.path.exists(path):
    print(f"Backup not found: {path}", file=sys.stderr)
    raise SystemExit(1)
print(f"Found {path} ({os.path.getsize(path)} bytes)")
PY

echo "==> Taking a safety snapshot of the current database"
compose exec -T "$SERVICE" python - <<'PY'
from app.services import backup_service
entry = backup_service.create_backup()
print("Safety snapshot:", entry["filename"])
PY

echo "==> Restoring $FILENAME"
compose exec -T "$SERVICE" python - "$FILENAME" <<'PY'
import os, sys
from app.services import backup_service
result = backup_service.restore_backup(os.path.basename(sys.argv[1]))
print("Restored:", result["restored_from"], "at", result["restored_at"])
PY

echo "==> Restarting the backend so it reconnects to the restored schema"
compose restart "$SERVICE"

echo
echo "Restore finished. Next:"
echo "  1. open the school login page and sign in;"
echo "  2. check the class list and one recent payment;"
echo "  3. keep the safety snapshot until the school confirms the data is right."
