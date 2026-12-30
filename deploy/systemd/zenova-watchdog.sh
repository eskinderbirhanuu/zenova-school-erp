#!/usr/bin/env bash
# ZENOVA health watchdog.
# If the stack's health endpoint fails three checks in a row (2 minutes apart),
# bring the compose project back up. Logs one line per attempt; never prints
# secrets. Usage: zenova-watchdog.sh [HEALTH_URL] [PROJECT_DIR] [ENV_FILE] [COMPOSE_FILE ...]
# Set ZENOVA_WATCHDOG_INSECURE_TLS=1 to skip TLS verification for a local https URL.
set -u
HEALTH_URL="${1:-http://127.0.0.1/api/v1/health/live}"
PROJECT_DIR="${2:-/home/p/zenova-1.1.0}"
ENV_FILE="${3:-.env}"
shift $(( $# < 3 ? $# : 3 ))
CURL_TLS=""
[ "${ZENOVA_WATCHDOG_INSECURE_TLS:-0}" = "1" ] && CURL_TLS="-k"
COMPOSE_FILES=""
for f in "$@"; do COMPOSE_FILES="$COMPOSE_FILES -f $f"; done
STATE_FILE="/run/zenova-watchdog.fail"
LOG_FILE="/var/log/zenova-watchdog.log"
umask 077

fail=0
[ -f "$STATE_FILE" ] && fail=$(cat "$STATE_FILE" 2>/dev/null || echo 0)

if curl $CURL_TLS -fsS --max-time 8 "$HEALTH_URL" >/dev/null 2>&1; then
  echo 0 > "$STATE_FILE"
  exit 0
fi

fail=$((fail + 1))
echo "$fail" > "$STATE_FILE"
logger -t zenova-watchdog "health check failed ($fail/3) for $HEALTH_URL"

if [ "$fail" -ge 3 ]; then
  cd "$PROJECT_DIR" 2>/dev/null || exit 1
  /usr/bin/docker compose $COMPOSE_FILES --env-file "$ENV_FILE" up -d >>"$LOG_FILE" 2>&1 || true
  logger -t zenova-watchdog "recovery attempted in $PROJECT_DIR"
  echo 0 > "$STATE_FILE"
fi
