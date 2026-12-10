#!/usr/bin/env bash
# ZENOVA School Server — FCM push credentials setup (Gap N2).
#
# Copies a Firebase service-account JSON into the deployment env file,
# enables the push feature flag, restarts the backend and verifies the
# push flag is live. Run this ON the school server, next to
# docker-compose.vps.yml and .env.vps (the deploy/ directory layout).
#
# Usage:
#   bash setup-fcm.sh /path/to/zenova-firebase-service-account.json
#   bash setup-fcm.sh creds.json --project-id my-firebase-project
#   bash setup-fcm.sh creds.json --env-file /home/p/deploy/.env.vps
#   bash setup-fcm.sh creds.json --no-rollback   # keep failed env for debugging
#   bash setup-fcm.sh creds.json --dry-run       # validate + print plan, touch nothing
#
# Rollback: .env.vps is backed up before any change. If the backend fails
# its health check (or the push flag is not reported live) after the
# restart, the env backup is restored and the backend is recreated with
# the previous env, restoring pre-change state. The backup file is kept
# either way. Use --no-rollback to keep the failed env in place instead.
#
# Prerequisites (see docs/APU_PUSH_FCM_SETUP.md):
#   - Firebase project with an Android app registered (package com.zenova.apu)
#   - Service-account key downloaded from Project settings → Service accounts
#   - The APK on phones must be built with that project's google-services.json

set -euo pipefail

CREDS_FILE=""
PROJECT_ID=""
ENV_FILE=".env.vps"
COMPOSE_FILE="docker-compose.vps.yml"
SERVICE="backend"
NO_ROLLBACK=0
DRY_RUN=0

usage() { grep '^#' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help) usage 0 ;;
    --project-id) PROJECT_ID="${2:?}"; shift 2 ;;
    --env-file) ENV_FILE="${2:?}"; shift 2 ;;
    --no-rollback) NO_ROLLBACK=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --compose) COMPOSE_FILE="${2:?}"; shift 2 ;;
    --service) SERVICE="${2:?}"; shift 2 ;;
    -*) echo "Unknown flag: $1" >&2; usage 1 ;;
    *)
      if [[ -z "$CREDS_FILE" ]]; then CREDS_FILE="$1"; shift
      else echo "Unexpected argument: $1" >&2; usage 1; fi
      ;;
  esac
done

if [[ -z "$CREDS_FILE" ]]; then
  echo "ERROR: path to the Firebase service-account JSON is required." >&2
  usage 1
fi
if [[ ! -f "$CREDS_FILE" ]]; then
  echo "ERROR: credentials file not found: $CREDS_FILE" >&2
  exit 1
fi
if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "ERROR: compose file not found: $COMPOSE_FILE (run from the deploy directory)" >&2
  exit 1
fi
if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: env file not found: $ENV_FILE" >&2
  exit 1
fi
if [[ "$CREDS_FILE" == "$ENV_FILE" ]]; then
  echo "ERROR: refusing to use the env file as credentials input" >&2
  exit 1
fi

# --- 1. Validate + compact the service-account JSON ------------------------
# Tries python3 → node → jq; a tool that resolves but fails to run (e.g. the
# Windows Store python stub) is skipped in favor of the next candidate.
COMPACT_JSON=""
_validate_py() {
  python3 - "$1" <<'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    creds = json.load(f)
for key in ("type", "project_id", "private_key", "client_email"):
    if key not in creds or not creds[key]:
        sys.exit(f"missing/empty '{key}' — is this a service-account key?")
if creds.get("type") != "service_account":
    sys.exit(f"expected type=service_account, got {creds.get('type')!r}")
print(json.dumps(creds, separators=(",", ":")))
PYEOF
}
_validate_node() {
  node -e '
    const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    for (const k of ["type","project_id","private_key","client_email"])
      if (!c[k]) { console.error("missing/empty " + k); process.exit(1); }
    if (c.type !== "service_account") { console.error("bad type"); process.exit(1); }
    process.stdout.write(JSON.stringify(c));
  ' "$1"
}
_validate_jq() {
  for key in type project_id private_key client_email; do
    jq -e --arg k "$key" '.[$k] != null and .[$k] != ""' "$1" >/dev/null \
      || return 1
  done
  [[ "$(jq -r .type "$1")" == "service_account" ]] || return 1
  jq -c . "$1"
}

for attempt in _validate_py _validate_node _validate_jq; do
  if command -v "${attempt#_validate_}" >/dev/null 2>&1; then
    COMPACT_JSON="$("$attempt" "$CREDS_FILE")" && [[ -n "$COMPACT_JSON" ]] && break
    echo "note: ${attempt#_validate_} unavailable or failed; trying next tool..." >&2
    COMPACT_JSON=""
  fi
done

if [[ -z "$COMPACT_JSON" ]]; then
  echo "ERROR: failed to validate/compact the credentials JSON" >&2
  exit 1
fi
if [[ "$COMPACT_JSON" == *$'\n'* ]]; then
  echo "ERROR: compacted JSON still contains newlines" >&2
  exit 1
fi

if [[ -z "$PROJECT_ID" ]]; then
  if command -v python3 >/dev/null 2>&1 && PROJECT_ID="$(python3 -c "import json,sys; print(json.loads(sys.argv[1])['project_id'])" "$COMPACT_JSON" 2>/dev/null)" && [[ -n "$PROJECT_ID" ]]; then
    :
  elif command -v jq >/dev/null 2>&1 && PROJECT_ID="$(jq -r .project_id <<<"$COMPACT_JSON" 2>/dev/null)" && [[ -n "$PROJECT_ID" ]]; then
    :
  else
    PROJECT_ID="$(node -e "process.stdout.write(JSON.parse(process.argv[1]).project_id)" "$COMPACT_JSON")"
  fi
fi
echo "Firebase project: $PROJECT_ID"

# Value must be a single dotenv line; single quotes are safe here — a service
# account JSON contains no single quotes (base64 key, emails, URLs only).
if [[ "$COMPACT_JSON" == *"'"* ]]; then
  echo "ERROR: credentials contain a single quote — cannot embed safely; remove it from the JSON" >&2
  exit 1
fi

# --- 1b. Dry run: validate + print the plan, touch nothing -------------------
# Snapshot the backend's health (read-only) — also used for rollback context.
_backend_state() {
  local cid
  cid="$(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps -q "$SERVICE" 2>/dev/null || true)"
  if [[ -z "$cid" ]]; then echo "absent"; return; fi
  local st
  st="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" 2>/dev/null || echo unknown)"
  echo "${st:-unknown}"
}

if [[ "$DRY_RUN" == "1" ]]; then
  CURRENT="$(grep -nE '^[[:space:]]*(FEATURE_PUSH|FCM_PROJECT_ID|FCM_CREDENTIALS_JSON)=' "$ENV_FILE" || true)"
  echo ""
  echo "=== DRY RUN — no changes were made ==="
  echo "Credentials:  OK (type=service_account, project: $PROJECT_ID, ${#COMPACT_JSON} bytes compacted)"
  echo "Env file:     $ENV_FILE"
  echo "Compose:      $COMPOSE_FILE (service: $SERVICE)"
  echo "Backend:      $(_backend_state)"
  echo ""
  echo "Planned changes:"
  echo "  1. Backup $ENV_FILE → ${ENV_FILE}.bak.<timestamp>"
  if [[ -n "$CURRENT" ]]; then
    echo "  2. Remove existing line(s) (secrets redacted):"
    while IFS= read -r line; do
      if [[ "$line" == *FCM_CREDENTIALS_JSON* ]]; then
        echo "       line ${line%%:*}: FCM_CREDENTIALS_JSON=<redacted>"
      else
        echo "       $line"
      fi
    done <<< "$CURRENT"
  else
    echo "  2. No existing FEATURE_PUSH/FCM_* lines to remove (fresh setup)."
  fi
  echo "  3. Append:"
  echo "       FEATURE_PUSH=true"
  echo "       FCM_PROJECT_ID=$PROJECT_ID"
  echo "       FCM_CREDENTIALS_JSON='<service-account JSON, redacted>'"
  echo "  4. Recreate the $SERVICE container, wait for health (up to 150s), then"
  echo "     verify /api/v1/config/features reports push:true. On failure: restore"
  echo "     the backup and recreate with the previous env (unless --no-rollback)."
  echo "=== end of plan (dry run) ==="
  exit 0
fi

# --- 2. Write the env file (with backup) ------------------------------------
BACKUP="${ENV_FILE}.bak.$(date +%Y%m%d_%H%M%S)"
cp "$ENV_FILE" "$BACKUP"
echo "Backed up env file → $BACKUP"

# Snapshot the backend's health BEFORE touching anything, so a later
# rollback can tell the operator whether the container was healthy to
# begin with (rollback cannot fix a pre-existing failure).
PRE_HEALTH="$(_backend_state)"
echo "Backend health before change: $PRE_HEALTH"

# Restores the env backup and recreates the backend with it, i.e. the
# exact state from before setup-fcm.sh ran. Best-effort: never exits
# non-zero itself (the caller's error is what matters), keeps $BACKUP.
rollback() {
  echo ""
  echo "=== ROLLBACK: $1 ===" >&2
  if [[ ! -f "$BACKUP" ]]; then
    echo "ROLLBACK ERROR: backup $BACKUP missing — restore $ENV_FILE manually." >&2
    return 0
  fi
  if ! cp "$BACKUP" "$ENV_FILE"; then
    echo "ROLLBACK ERROR: could not restore $ENV_FILE from $BACKUP." >&2
    return 0
  fi
  echo "Restored $ENV_FILE from $BACKUP"
  echo "Recreating $SERVICE with the previous env..."
  if ! docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d "$SERVICE"; then
    echo "ROLLBACK ERROR: compose up failed — check: docker compose -f $COMPOSE_FILE logs $SERVICE" >&2
    return 0
  fi
  echo -n "Waiting for backend health after rollback "
  for _ in $(seq 1 30); do
    [[ "$(_backend_state)" == "healthy" ]] && { echo ""; echo "Rollback complete: backend healthy with previous env."; return 0; }
    echo -n "."; sleep 5
  done
  echo ""
  if [[ "$PRE_HEALTH" != "healthy" ]]; then
    echo "Rollback applied; backend still not healthy (it was '$PRE_HEALTH' BEFORE this change —"
    echo "the failure likely predates setup-fcm.sh). Check: docker compose -f $COMPOSE_FILE logs $SERVICE" >&2
  else
    echo "WARNING: backend not healthy after rollback — check: docker compose -f $COMPOSE_FILE logs $SERVICE" >&2
  fi
}

TMP_ENV="$(mktemp)"
# Drop any previous push config, keep everything else, then append fresh values.
grep -vE '^[[:space:]]*(FEATURE_PUSH|FCM_PROJECT_ID|FCM_CREDENTIALS_JSON)=' "$ENV_FILE" > "$TMP_ENV" || true
{
  echo ""
  echo "# === FCM push channel (managed by setup-fcm.sh $(date '+%Y-%m-%d %H:%M')) ==="
  echo "FEATURE_PUSH=true"
  echo "FCM_PROJECT_ID=$PROJECT_ID"
  echo "FCM_CREDENTIALS_JSON='$COMPACT_JSON'"
} >> "$TMP_ENV"
mv "$TMP_ENV" "$ENV_FILE"
echo "Wrote $ENV_FILE (FEATURE_PUSH=true, FCM_PROJECT_ID=$PROJECT_ID)"

# --- 3. Recreate the backend with the new env --------------------------------
echo "Recreating $SERVICE container..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d "$SERVICE"

# --- 4. Wait for health, then verify the feature flag ------------------------
echo -n "Waiting for backend health "
HEALTHY=0
for _ in $(seq 1 30); do
  STATE="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' \
    "$(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps -q "$SERVICE")" 2>/dev/null || echo unknown)"
  if [[ "$STATE" == "healthy" ]]; then HEALTHY=1; break; fi
  echo -n "."
  sleep 5
done
echo ""
if [[ "$HEALTHY" != "1" ]]; then
  echo "ERROR: backend not healthy after 150s — check: docker compose -f $COMPOSE_FILE logs $SERVICE" >&2
  if [[ "$NO_ROLLBACK" == "1" ]]; then
    echo "--no-rollback set: keeping the failed env in place ($ENV_FILE; backup at $BACKUP)." >&2
  else
    rollback "backend failed its health check after the env change"
  fi
  exit 1
fi
echo "Backend healthy."

FEATURES="$(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T "$SERVICE" \
  curl -sf http://localhost:8000/api/v1/config/features || true)"
echo "GET /api/v1/config/features → ${FEATURES:-<request failed>}"
if [[ "$FEATURES" == *'"push": true'* || "$FEATURES" == *'"push":true'* ]]; then
  echo "OK: push channel is ENABLED on this school server."
  echo "Next: install the APK built with this Firebase project's google-services.json,"
  echo "sign in on the device, then trigger a notification (e.g. post an announcement)."
else
  echo "ERROR: push flag not reported as enabled — check backend logs:" >&2
  echo "  docker compose -f $COMPOSE_FILE logs --tail 50 $SERVICE" >&2
  if [[ "$NO_ROLLBACK" == "1" ]]; then
    echo "--no-rollback set: keeping the failed env in place ($ENV_FILE; backup at $BACKUP)." >&2
  else
    # Backend is healthy, but the feature didn't take — restore the
    # previous env + backend state so the server is exactly as before.
    rollback "push flag not live after restart (backend healthy, FEATURE_PUSH not applied)"
  fi
  exit 1
fi
