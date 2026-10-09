#!/usr/bin/env bash
# e2e-verify.sh — self-verify the mobile flows on a deployed school server.
#
# Runs entirely inside the deployment containers, so NO host toolchain is
# required (no node/python on the server):
#   - seeding runs in the BACKEND container   (python + psycopg2 + passlib +
#     the app package for bcrypt; DATABASE_URL already in its environment)
#   - the node suites run in the FRONTEND container (Next standalone ships
#     node with global fetch; backend reachable as http://backend:8000 over
#     the compose network — no TLS/self-signed issues)
#
# Usage:
#   bash deploy/e2e-verify.sh                       # school stack defaults
#   bash deploy/e2e-verify.sh --env-file .env.vps   # explicit env file
#   bash deploy/e2e-verify.sh --strict              # exit 1 on any failure
#   bash deploy/e2e-verify.sh --suite portals       # run a single suite
#   bash deploy/e2e-verify.sh --open-attendance-window  # run the backend with
#       the attendance window open (00:00-23:59) for the run, so the attendance
#       suite exercises its POSITIVE path (no manual compose edits + restore)
#   bash deploy/e2e-verify.sh --keep             # start the stack if it is down,
#       run the suites, and LEAVE it running (inspect afterwards)
#   bash deploy/e2e-verify.sh --teardown         # start the stack if it is down,
#       run the suites, then stop it again — restores the PRE-RUN state and
#       never stops a stack that was already running
#
# Exit codes: 0 all suites passed (attendance window-skip counts as pass);
# 1 one or more suites failed; 2 environment/precondition failure.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_FILE="docker-compose.vps.yml"
ENV_FILE=".env.vps"
STRICT=0
ONLY_SUITE=""
OPEN_WINDOW=0
KEEP=0
TEARDOWN=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file) ENV_FILE="$2"; shift 2 ;;
    --compose)  COMPOSE_FILE="$2"; shift 2 ;;
    --strict)   STRICT=1; shift ;;
    --suite)    ONLY_SUITE="$2"; shift 2 ;;
    --open-attendance-window) OPEN_WINDOW=1; shift ;;
    --keep)     KEEP=1; shift ;;
    --teardown) TEARDOWN=1; shift ;;
    -h|--help)  grep '^#' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1 (see --help)"; exit 2 ;;
  esac
done

if (( KEEP && TEARDOWN )); then
  echo "--keep and --teardown are mutually exclusive (see --help)"
  exit 2
fi

say()  { printf '\n\033[1;36m== %s ==\033[0m\n' "$*"; }
ok()   { printf '  \033[0;32mPASS\033[0m %s\n' "$*"; }
bad()  { printf '  \033[0;31mFAIL\033[0m %s\n' "$*"; }
skip() { printf '  \033[0;33mSKIP\033[0m %s\n' "$*"; }
fail_count() { echo "FAILURES: ${#FAILURES[@]}"; }
FAILURES=()

compose() { docker compose -f "$SCRIPT_DIR/$COMPOSE_FILE" --env-file "$SCRIPT_DIR/$ENV_FILE" "$@"; }

# Poll until the backend container reports healthy (backend startup is slow —
# the first /health/live can take ~6-10s; default budget 120s).
wait_backend_healthy() {
  local deadline=$((SECONDS + ${1:-120}))
  local cid
  cid="$(compose ps -q backend 2>/dev/null)"
  until [[ -n "$cid" && "$(docker inspect "$cid" --format '{{.State.Health.Status}}' 2>/dev/null)" == "healthy" ]]; do
    (( SECONDS > deadline )) && return 1
    sleep 3
    cid="$(compose ps -q backend 2>/dev/null)"
  done
  return 0
}

# NOTE on Git Bash: never disable MSYS path conversion globally — it breaks
# the -f/--env-file HOST paths. Instead, container paths are passed via
# `sh -c "cd /dir && ..."` (mid-string slashes are never converted; this is
# equally valid on Linux), so no leading-slash argument ever reaches MSYS.

# ── locate the E2E suite ─────────────────────────────────────────────────────
say "Locate E2E suite"
E2E_DIR="${ZENOVA_E2E_DIR:-}"
if [[ -z "$E2E_DIR" && -f "$REPO_ROOT/mobile-app/scripts/e2e/run-all.mjs" ]]; then
  E2E_DIR="$REPO_ROOT/mobile-app/scripts/e2e"
elif [[ -z "$E2E_DIR" && -f "$SCRIPT_DIR/e2e-suite/run-all.mjs" ]]; then
  E2E_DIR="$SCRIPT_DIR/e2e-suite"   # release packages may ship a copy here
fi
if [[ -n "$E2E_DIR" && -f "$E2E_DIR/portals.mjs" ]]; then
  ok "suite found: $E2E_DIR"
else
  echo "  E2E suite not found (looked in \$ZENOVA_E2E_DIR, $REPO_ROOT/mobile-app/scripts/e2e, $SCRIPT_DIR/e2e-suite)."
  echo "  Ship the mobile-app/scripts/e2e directory with the deployment bundle to enable self-verification."
  exit 2
fi
SEED_USERS="$REPO_ROOT/scripts/seed-e2e-users.py"
SEED_TEACHER="$REPO_ROOT/scripts/seed-teacher-e2e.py"
for f in "$SEED_USERS" "$SEED_TEACHER" "$E2E_DIR/cleanup-attendance.py"; do
  [[ -f "$f" ]] || { echo "  missing $f"; exit 2; }
done

# ── stack lifecycle (optional --keep / --teardown) ──────────────────────────
# With --keep or --teardown the script is self-contained: it starts the vps
# stack if it is down, runs the suites, then either leaves it running (--keep)
# or restores the PRE-RUN running state (--teardown — never stops a stack that
# was already up). The single EXIT trap runs BOTH cleanups (stack teardown +
# attendance-window restore) on success or failure.
WINDOW_OVERRIDE=""
svc_running() {
  local cid; cid="$(compose ps -q "$1" 2>/dev/null)"
  [[ -n "$cid" ]] && docker inspect "$cid" --format '{{.State.Running}}' 2>/dev/null | grep -q true
}

if (( KEEP == 1 || TEARDOWN == 1 )); then
  STACK_WAS_UP=()
  for svc in db redis backend frontend; do
    svc_running "$svc" && STACK_WAS_UP+=("$svc")
  done
fi

ensure_stack() {
  if svc_running backend && svc_running frontend; then return 0; fi
  say "Start vps stack (--keep/--teardown requested)"
  # --no-build: a plain `up` re-evaluates build: and can trigger a multi-minute
  # rebuild — the stack must come up from existing images or fail fast.
  if ! compose up -d --no-build db redis backend frontend >/dev/null 2>&1; then
    echo "  could not start the stack from existing images (build first, or run without --keep/--teardown)"
    exit 2
  fi
  if wait_backend_healthy 300; then
    ok "stack up and backend healthy"
  else
    bad "backend not healthy after stack start"
    exit 2
  fi
}

restore_stack() {
  (( TEARDOWN == 1 )) || return 0
  local to_stop=()
  for svc in db redis backend frontend; do
    case " ${STACK_WAS_UP[*]:-} " in
      *" $svc "*) ;;                                # was up before — leave it
      *) svc_running "$svc" && to_stop+=("$svc") ;; # we started it — stop it
    esac
  done
  if (( ${#to_stop[@]} )); then
    say "Teardown stack (restore pre-run state)"
    compose stop "${to_stop[@]}" >/dev/null 2>&1
    ok "stopped: ${to_stop[*]}"
  fi
}

restore_backend() {
  if [[ -n "$WINDOW_OVERRIDE" ]]; then
    say "Restore backend config (attendance window)"
    rm -f "$WINDOW_OVERRIDE"
    WINDOW_OVERRIDE=""
    compose up -d backend >/dev/null 2>&1
    if wait_backend_healthy 180; then
      ok "backend restored to original config and healthy"
    else
      bad "backend not healthy after restore (check docker compose -f $COMPOSE_FILE ps)"
    fi
  fi
}

cleanup() { restore_stack; restore_backend; }
trap cleanup EXIT

if (( KEEP == 1 || TEARDOWN == 1 )); then
  ensure_stack
fi

# ── containers ───────────────────────────────────────────────────────────────
say "Containers"
BE_CID="$(compose ps -q backend 2>/dev/null)"
FE_CID="$(compose ps -q frontend 2>/dev/null)"
if [[ -n "$BE_CID" ]] && docker inspect "$BE_CID" --format '{{.State.Running}}' 2>/dev/null | grep -q true; then
  ok "backend container running"
else
  echo "  backend container not running — is the stack up? (docker compose -f $COMPOSE_FILE ps)"
  exit 2
fi
if [[ -n "$FE_CID" ]] && docker inspect "$FE_CID" --format '{{.State.Running}}' 2>/dev/null | grep -q true; then
  ok "frontend container running"
else
  echo "  frontend container not running — node suites cannot run."
  exit 2
fi

# node with global fetch (node >= 18) inside the frontend container
if compose exec -T frontend node -e "process.exit(typeof fetch === 'function' ? 0 : 1)" 2>/dev/null; then
  ok "frontend node has fetch"
else
  echo "  frontend container node lacks global fetch (needs node >= 18) — cannot run suites."
  exit 2
fi

# ── attendance window override (optional) ────────────────────────────────────
# The attendance window (ATTENDANCE_WINDOW_START/END env vars, read by the
# backend via pydantic Settings) gates /attendance/bulk server-side. With
# --open-attendance-window, a TEMP compose override file recreates the backend
# with the window open so the attendance suite exercises its positive path —
# no manual compose edits. The trap restores the ORIGINAL backend config on
# exit (success or failure), so the server ends the run as it started.
if [[ $OPEN_WINDOW == 1 ]]; then
  say "Attendance window override"
  WINDOW_OVERRIDE="$(mktemp "${TMPDIR:-/tmp}/e2v-window-override-XXXXXX.yml")"
  cat > "$WINDOW_OVERRIDE" <<'YAML'
services:
  backend:
    environment:
      ATTENDANCE_WINDOW_START: "00:00"
      ATTENDANCE_WINDOW_END: "23:59"
YAML
  if docker compose -f "$SCRIPT_DIR/$COMPOSE_FILE" -f "$WINDOW_OVERRIDE" --env-file "$SCRIPT_DIR/$ENV_FILE" up -d backend >/dev/null 2>&1; then
    ok "backend recreated with attendance window open (00:00-23:59)"
  else
    bad "could not recreate backend with window override"
    exit 2
  fi
  if wait_backend_healthy 180; then
    ok "backend healthy"
  else
    bad "backend not healthy after window override"
    exit 2
  fi
  BE_CID="$(compose ps -q backend 2>/dev/null)"   # recreate changed the container id
fi

# ── seed inside the backend container ────────────────────────────────────────
say "Seed E2E data (backend container)"
docker cp "$SEED_USERS"   "$BE_CID:/tmp/seed-e2e-users.py"   >/dev/null
docker cp "$SEED_TEACHER" "$BE_CID:/tmp/seed-teacher-e2e.py" >/dev/null
docker cp "$E2E_DIR/cleanup-attendance.py" "$BE_CID:/tmp/cleanup-attendance.py" >/dev/null

if compose exec -T backend sh -c "cd /tmp && python seed-e2e-users.py" > /tmp/e2v-users.out 2>/tmp/e2v-users.err; then
  ok "role users seeded"
else
  bad "seed-e2e-users failed:"; tail -5 /tmp/e2v-users.err | sed 's/^/    /'
  [[ $STRICT == 1 ]] && exit 1
fi

if compose exec -T backend sh -c "cd /tmp && python seed-teacher-e2e.py" > /tmp/e2v-teacher.out 2>/tmp/e2v-teacher.err; then
  ok "teacher data seeded"
else
  bad "seed-teacher-e2e failed:"; tail -5 /tmp/e2v-teacher.err | sed 's/^/    /'
  [[ $STRICT == 1 ]] && exit 1
fi

# last JSON line of the teacher seed = ids for the teacher/attendance suites
SEED_IDS_JSON="$(grep -E '^\{' /tmp/e2v-teacher.out | tail -1)"
if [[ -n "$SEED_IDS_JSON" ]]; then
  echo "$SEED_IDS_JSON" > /tmp/e2v-seed-ids.json
  ok "seed ids captured"
else
  bad "could not capture seed ids from teacher seed output"
  [[ $STRICT == 1 ]] && exit 1
fi

compose exec -T backend sh -c "cd /tmp && python cleanup-attendance.py" >/dev/null 2>&1 \
  && ok "attendance residue cleaned" \
  || skip "attendance cleanup (non-fatal)"

# ── copy suites into the frontend container ──────────────────────────────────
say "Deploy suites to frontend container"
docker cp "$E2E_DIR/." "$FE_CID:/tmp/e2e/" >/dev/null \
  && ok "suite files copied" \
  || { echo "  docker cp into frontend container failed"; exit 2; }
if [[ -f /tmp/e2v-seed-ids.json ]]; then
  docker cp /tmp/e2v-seed-ids.json "$FE_CID:/tmp/e2e/.seed-ids.json" >/dev/null \
    && ok "seed ids copied"
else
  bad "no seed ids file — teacher/attendance suites will fail"
fi

# ── run suites ───────────────────────────────────────────────────────────────
say "Run E2E suites (frontend container -> http://backend:8000/api/v1)"
SUITES=()
if [[ -n "$ONLY_SUITE" ]]; then
  SUITES=("$ONLY_SUITE")
else
  SUITES=(portals mfa teacher attendance)
fi

# login rate limit is per source IP and shared across suites (5/300s) — clear
# the bucket between suites so the run isn't rate-limited by its own traffic.
REDIS_PASSWORD="$(grep -E '^REDIS_PASSWORD=' "$SCRIPT_DIR/$ENV_FILE" 2>/dev/null | head -1 | cut -d= -f2- | tr -d '\"'"'"'' )"
clear_rate_limit() {
  [[ -n "$REDIS_PASSWORD" ]] || return 0
  compose exec -T redis sh -c "redis-cli -a '$REDIS_PASSWORD' --scan --pattern 'ratelimit:*' 2>/dev/null | xargs -r redis-cli -a '$REDIS_PASSWORD' DEL >/dev/null 2>&1" 2>/dev/null
  return 0
}

for suite in "${SUITES[@]}"; do
  echo "--- $suite ---"
  set +e
  compose exec -T \
    -e E2E_BASE_URL="http://backend:8000/api/v1" \
    frontend sh -c "cd /tmp/e2e && node $suite.mjs"
  rc=$?
  set -e
  if (( rc == 0 )); then
    ok "$suite"
  else
    bad "$suite (exit $rc)"
    FAILURES+=("$suite")
  fi
  clear_rate_limit
done

# ── summary ──────────────────────────────────────────────────────────────────
say "Summary"
fail_count
if (( ${#FAILURES[@]} )); then
  printf '  - %s\n' "${FAILURES[@]}"
  exit 1
fi
echo "Mobile flows verified on the deployed stack."
exit 0
