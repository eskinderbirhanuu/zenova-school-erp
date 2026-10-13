#!/usr/bin/env bash
# restart-dev-stack.sh — restart the whole ZENOVA local dev stack and
# health-check it end to end.
#
#   1. Docker Desktop (started if the engine isn't reachable)
#   2. Containers: backend db+redis, control-center, license-server
#   3. Backend uvicorn on :8000 (previous listener killed first)
#   4. Health checks: containers, HTTP endpoints, DB + Redis probes
#
# Usage:
#   bash scripts/restart-dev-stack.sh            # full restart + health check
#   bash scripts/restart-dev-stack.sh --health   # health checks only, no restart
#
# Env overrides:
#   BACKEND_PORT (8000)  CC_API_PORT (8001)  CC_UI_PORT (3001)
#   LICENSE_PORT (8002)  DB_PORT (5432)      REDIS_PORT (6379)
#   SKIP_UVICORN=1       skip starting uvicorn
#   SKIP_CC=1            skip the control-center compose project
#   SKIP_LICENSE=1       skip the license-server compose project
#   SKIP_E2E_SEED=1      skip seeding the Playwright E2E identity graph
#   LOGIN_RATE_LIMIT (100) / MFA_LOGIN_RATE_LIMIT (100): E2E specs share one
#     login bucket (default 5/300s) — raising it is what makes the full
#     Playwright suite pass against this stack (CI does the same in e2e.yml).
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BACKEND_PORT="${BACKEND_PORT:-8000}"
CC_API_PORT="${CC_API_PORT:-8001}"
CC_UI_PORT="${CC_UI_PORT:-3001}"
LICENSE_PORT="${LICENSE_PORT:-8002}"
DB_PORT="${DB_PORT:-5432}"
REDIS_PORT="${REDIS_PORT:-6379}"

UVICORN_LOG="${UVICORN_LOG:-/tmp/uvicorn-dev.log}"
DOCKER_DESKTOP="/c/Program Files/Docker/Docker/Docker Desktop.exe"
FAILURES=()

# --health: only run the health-check section (steps 1+4), no restarts
HEALTH_ONLY=0
[[ "${1:-}" == "--health" ]] && HEALTH_ONLY=1

say()  { printf '\n\033[1;36m== %s ==\033[0m\n' "$*"; }
ok()   { printf '  \033[0;32mPASS\033[0m %s\n' "$*"; }
bad()  { printf '  \033[0;31mFAIL\033[0m %s\n' "$*"; FAILURES+=("$*"); }
skip() { printf '  \033[0;33mSKIP\033[0m %s\n' "$*"; }
fail_count() { echo "FAILURES: ${#FAILURES[@]}"; }

# ── helpers ──────────────────────────────────────────────────────────────────
# Every docker call is bounded — a wedged daemon/pipe must fail the step, not
# hang the whole script.
docker_engine_up() { timeout 20 docker info >/dev/null 2>&1; }

# Fast probe for the engine-wait loop. `docker info` costs ~9s even against a
# HEALTHY engine (8.7s measured), so the old iteration-bounded loop —
# 180 × (20s timeout + 1s sleep) — ran up to ~60 min despite its "180s" label.
# `docker version --format` still requires the daemon but measures ~1.8s.
docker_engine_probe() { timeout 5 docker version --format '{{.Server.Version}}' >/dev/null 2>&1; }

wait_http() { # url timeout_seconds -> 0 if 2xx/3xx/401/403/404/422 (server is up)
  local url="$1" timeout="${2:-60}" code
  local -a codes=(200 204 301 302 307 308 401 403 404 422)
  for ((i=0; i<timeout; i++)); do
    code=$(curl -s -o /dev/null -w '%{http_code}' -m 2 "$url" 2>/dev/null || echo 000)
    for c in "${codes[@]}"; do
      [[ "$code" == "$c" ]] && return 0
    done
    sleep 1
  done
  return 1
}

compose_up() { # dir skip_flag_name [services...] -> bring that project's containers up
  local dir="$1" flag="${2:-}" name log out; shift 2; name="$(basename "$dir")"
  if [[ -n "$flag" && -n "${!flag:-}" ]]; then skip "$name (skipped via $flag)"; return 0; fi
  log="/tmp/compose-$name.log"
  # Restart strategy: `compose start` (no image checks, no builds — instant)
  # falling back to `up -d --no-build` (creates only truly missing containers).
  # Plain `up -d` re-evaluates `build:` services and can trigger a full image
  # rebuild; --no-build makes that impossible.
  if (cd "$dir" && timeout 120 docker compose start "$@" >>"$log" 2>&1); then
    ok "$name: started existing containers"
  else
    echo "  $name: no existing containers (or start failed) — creating via up --no-build..."
    if ! (cd "$dir" && timeout 300 docker compose up -d --no-build "$@" >"$log" 2>&1); then
      echo "  compose failed for $name (log: $log):"; tail -8 "$log" | sed 's/^/    /'
      return 1
    fi
  fi
}

# ── 1) Docker Desktop ────────────────────────────────────────────────────────
say "1. Docker Desktop"
if docker_engine_up; then
  ok "engine reachable"
else
  echo "  engine not reachable — starting Docker Desktop (detached)..."
  if [[ -x "$DOCKER_DESKTOP" ]]; then
    # Start-Process fully detaches from this shell's process tree; a plain
    # `"$DOCKER_DESKTOP" &` dies with the calling command on Windows.
    powershell -NoProfile -Command "Start-Process 'C:\Program Files\Docker\Docker\Docker Desktop.exe'"
  else
    bad "Docker Desktop not found at $DOCKER_DESKTOP"; fail_count; exit 1
  fi
  # Wall-clock deadline, not iteration count — each probe can block up to its
  # timeout, so only a SECONDS-based bound guarantees the wait actually ends.
  ENGINE_WAIT_SECONDS="${ENGINE_WAIT_SECONDS:-180}"
  ok "Docker Desktop launched — waiting for engine (up to ${ENGINE_WAIT_SECONDS}s)"
  start=$SECONDS
  up=0
  while (( SECONDS - start < ENGINE_WAIT_SECONDS )); do
    if docker_engine_probe; then up=1; break; fi
    sleep 2
  done
  if [[ $up == 1 ]]; then ok "engine ready after ~$((SECONDS - start))s"; else bad "engine never came up in ${ENGINE_WAIT_SECONDS}s"; fail_count; exit 1; fi
fi

# ── 2) Containers ────────────────────────────────────────────────────────────
if (( HEALTH_ONLY )); then
  say "2. Docker containers (health-only mode — skipping start)"
else
say "2. Docker containers"
compose_up "$ROOT/license-server" SKIP_LICENSE || bad "license-server compose up"
compose_up "$ROOT/control-center" SKIP_CC || bad "control-center compose up"
compose_up "$ROOT/backend" "" db redis || bad "backend compose up"

# wait for container health (docker healthcheck status)
wait_containers() {
  local deadline=$((SECONDS + 90)) name st
  while (( SECONDS < deadline )); do
    st=$(timeout 20 docker ps --format '{{.Names}} {{.Status}}' 2>/dev/null)
    local all_ok=1
    for c in backend-db-1 backend-redis-1; do
      echo "$st" | grep -q "^$c .*healthy\|^$c .*Up" || all_ok=0
    done
    if [[ -z "${SKIP_CC:-}" ]]; then
      for c in control-center-db-1 control-center-backend-1 control-center-frontend-1; do
        echo "$st" | grep -q "^$c .*healthy\|^$c .*Up" || all_ok=0
      done
    fi
    if [[ -z "${SKIP_LICENSE:-}" ]]; then
      echo "$st" | grep -q "^zenova-license-server .*healthy\|^zenova-license-server .*Up" || all_ok=0
    fi
    (( all_ok )) && return 0
    sleep 3
  done
  return 1
}
if wait_containers; then ok "containers up/healthy"; else bad "one or more containers not healthy"; docker ps --format '  {{.Names}}  {{.Status}}' | sed 's/^/    /'; fi
fi

# ── 3) Backend uvicorn on :8000 ──────────────────────────────────────────────
say "3. Backend uvicorn (:$BACKEND_PORT)${HEALTH_ONLY:+ (health-only mode — skipping start)}"
if (( ! HEALTH_ONLY )); then
if [[ -n "${SKIP_UVICORN:-}" ]]; then
  skip "uvicorn (SKIP_UVICORN=1)"
else
  # kill any previous listener on the port (the REAL PID from netstat)
  old_pids=$(netstat -ano | grep ":$BACKEND_PORT" | grep LISTENING | awk '{print $5}' | sort -u)
  for pid in $old_pids; do
    echo "  killing previous uvicorn pid $pid"
    taskkill //F //PID "$pid" >/dev/null 2>&1
  done
  [[ -n "$old_pids" ]] && sleep 2

  PY="$ROOT/.venv312/Scripts/python.exe"
  [[ -x "$PY" ]] || PY=python
  echo "  starting uvicorn with $($PY --version 2>&1) (log: $UVICORN_LOG)"
  # detached via powershell so uvicorn survives this script's exit; paths
  # must be converted to Windows form (MSYS /c/... is invalid in PowerShell).
  # LOGIN_RATE_LIMIT/MFA_LOGIN_RATE_LIMIT are inherited by the detached child
  # (all E2E logins share one source-IP bucket; default 5/300s breaks the
  # Playwright suite — mirrors CI's e2e.yml).
  export LOGIN_RATE_LIMIT="${LOGIN_RATE_LIMIT:-100}" MFA_LOGIN_RATE_LIMIT="${MFA_LOGIN_RATE_LIMIT:-100}"
  WPY=$(cygpath -w "$PY") WDIR=$(cygpath -w "$ROOT/backend")
  WLOG=$(cygpath -w "$UVICORN_LOG") WLOGERR=$(cygpath -w "$UVICORN_LOG.err")
  powershell -NoProfile -Command "Start-Process -FilePath '$WPY' -ArgumentList '-m','uvicorn','app.main:app','--host','0.0.0.0','--port','$BACKEND_PORT' -WorkingDirectory '$WDIR' -RedirectStandardOutput '$WLOG' -RedirectStandardError '$WLOGERR' -WindowStyle Hidden"

  if wait_http "http://localhost:$BACKEND_PORT/api/v1/health/live" 60; then
    ok "uvicorn live: $(curl -s -m 3 http://localhost:$BACKEND_PORT/api/v1/health/live)"
  else
    bad "uvicorn did not answer /api/v1/health/live — last log lines:"
    tail -5 "$UVICORN_LOG" "$UVICORN_LOG.err" 2>/dev/null | sed 's/^/    /'
  fi
fi
fi

# ── 3b) Seed the Playwright E2E identity graph ───────────────────────────────
# parent.spec.ts (and CI's e2e.yml) expect roleparent@zenova.app + the
# DSTU0001-0004 students + INV-2025-0000x invoices. seed-e2e-users.py is
# idempotent/additive — cheap on re-runs, repairs a wiped DB.
say "3b. E2E seed (Playwright identity graph)"
if (( HEALTH_ONLY )); then
  skip "E2E seed (health-only mode)"
elif [[ -n "${SKIP_E2E_SEED:-}" ]]; then
  skip "E2E seed (SKIP_E2E_SEED=1)"
elif [[ -n "${SKIP_UVICORN:-}" ]]; then
  skip "E2E seed (SKIP_UVICORN=1 — no fresh backend to seed for)"
else
  PY="$ROOT/.venv312/Scripts/python.exe"
  [[ -x "$PY" ]] || PY=python
  SEED_LOG="/tmp/e2e-seed.log"
  if timeout 120 "$PY" scripts/seed-e2e-users.py >"$SEED_LOG" 2>&1; then
    ok "E2E identity graph seeded (last line: $(tail -1 "$SEED_LOG" | head -c 120))"
  else
    bad "seed-e2e-users.py failed (log: $SEED_LOG):"
    tail -8 "$SEED_LOG" | sed 's/^/    /'
  fi
fi

# ── 4) Health checks ─────────────────────────────────────────────────────────
say "4. Health checks"

# HTTP endpoints (401/403/404/422 still prove the server is up)
declare -A ENDPOINTS=(
  ["backend live"]="http://localhost:$BACKEND_PORT/api/v1/health/live"
  ["backend ready"]="http://localhost:$BACKEND_PORT/api/v1/health/ready"
  ["cc live"]="http://localhost:$CC_API_PORT/api/v1/health/live"
  ["cc frontend"]="http://localhost:$CC_UI_PORT/"
  ["license ping"]="http://localhost:$LICENSE_PORT/api/v1/license/ping"
)
for name in "backend live" "backend ready" "cc live" "cc frontend" "license ping"; do
  [[ "$name" == cc* && -n "${SKIP_CC:-}" ]] && { skip "$name"; continue; }
  [[ "$name" == license* && -n "${SKIP_LICENSE:-}" ]] && { skip "$name"; continue; }
  url="${ENDPOINTS[$name]}"
  code=$(curl -s -o /dev/null -w '%{http_code}' -m 5 "$url" 2>/dev/null || echo 000)
  case "$code" in 200|204|301|302|307|308|401|403|404|422) ok "$name -> $code"; ;; *) bad "$name -> $code ($url)"; ;; esac
done

# container-level probes
declare -A CONTAINERS=( ["backend db"]="backend-db-1" ["backend redis"]="backend-redis-1" )
[[ -z "${SKIP_CC:-}" ]] && CONTAINERS+=( ["cc db"]="control-center-db-1" ["cc backend"]="control-center-backend-1" ["cc frontend"]="control-center-frontend-1" )
[[ -z "${SKIP_LICENSE:-}" ]] && CONTAINERS+=( ["license server"]="zenova-license-server" )
for name in "${!CONTAINERS[@]}"; do
  c="${CONTAINERS[$name]}"
  status=$(timeout 20 docker inspect "$c" --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' 2>/dev/null || echo "missing")
  case "$status" in healthy|running) ok "$name ($c): $status"; ;; *) bad "$name ($c): $status"; ;; esac
done

# db + redis deep probes from the host
if out=$(timeout 20 docker exec backend-db-1 pg_isready -U zenova_user -d zenova_db 2>/dev/null); then
  ok "backend db probe: $out"
else bad "backend db probe failed"; fi
if out=$(timeout 20 docker exec backend-redis-1 redis-cli ping 2>/dev/null); then
  ok "backend redis probe: $out"
else bad "backend redis probe failed"; fi
if [[ -z "${SKIP_LICENSE:-}" ]] && out=$(curl -s -m 5 "http://localhost:$LICENSE_PORT/api/v1/license/ping" 2>/dev/null); then
  ok "license ping body: $out"
fi

# ── summary ──────────────────────────────────────────────────────────────────
say "Summary"
fail_count
if (( ${#FAILURES[@]} )); then
  printf '  - %s\n' "${FAILURES[@]}"
  exit 1
fi
echo "All green. Stack is up: backend :$BACKEND_PORT, cc :$CC_API_PORT/:$CC_UI_PORT, license :$LICENSE_PORT"
