#!/usr/bin/env bash
# §10.29/§10.30 — Local CI dry-run for .github/workflows/journey-smoke.yml
#
# Replays the workflow step-for-step against an ISOLATED scratch stack
# (compose project "zenova-ci"): compose up → health wait → seed → pytest →
# journey smoke → down -v. The live development stack (backend-api-1 etc.) is
# never touched. Exit code 0 = CI would be green.
#
# Beyond the workflow (§10.30): the production frontend image is built and
# boot-probed, closing the gap that a broken Next.js build would slip through
# CI unnoticed (the workflow exercises the backend only).
#
# Usage:  bash ci/run-journey-smoke-dry-run.sh
set -u

PROJ="zenova-ci"
CF="ci/docker-compose.ci.yml"
YELLOW='\033[1;33m'; RED='\033[0;31m'; GREEN='\033[0;32m'; NC='\033[0m'
step() { echo -e "\n${YELLOW}[dry-run] $*${NC}"; }
fail() { echo -e "${RED}[dry-run] FAILED: $*${NC}"; exit 1; }

cleanup() {
  echo -e "\n${YELLOW}[dry-run] teardown: docker compose -p $PROJ down -v${NC}"
  docker compose -p "$PROJ" -f "$CF" down -v --remove-orphans >/dev/null 2>&1
  echo "[dry-run] scratch stack and volumes removed. Live stack untouched."
}
trap cleanup EXIT

# 0 — freshness guard (CI gets this free from a fresh checkout; locally the
# cached image can silently lag the repo, which would make the dry-run lie).
# Only the BACKEND image needs this: it is consumed as-is and never built by
# this script. The frontend image is layer-rebuilt every run (step 2), so its
# tag can never go stale.
step "0/9 freshness guard: cached backend image must be newer than guarded sources"
GUARD=$(ls -t backend/app/services/procurement_service.py backend/app/services/parent_payment_service.py backend/app/api/v1/endpoints/procurement.py backend/scripts/smoke_journeys.py 2>/dev/null | head -1)
if [ -z "$GUARD" ]; then fail "guarded source files not found — run from repo root"; fi
IMG_AGE=$(docker inspect -f '{{.Created}}' zenova-ci-image:latest 2>/dev/null || true)
[ -n "$IMG_AGE" ] || fail "zenova-ci-image:latest missing — build it first:
  docker build -t zenova-ci-image:latest ./backend"
echo "newest guarded file  : $GUARD ($(stat -c '%y' "$GUARD" | cut -d. -f1))"
echo "zenova-ci-image built: $IMG_AGE"
if [ "$(date -d "$IMG_AGE" +%s 2>/dev/null || echo 0)" -lt "$(stat -c '%Y' "$GUARD" 2>/dev/null || echo 0)" ]; then
  fail "zenova-ci-image:latest is older than $GUARD — rebuild first:
  docker build -t zenova-ci-image:latest ./backend"
fi
echo "image is fresh relative to guarded sources"

# 1 — compose env (workflow step "Create .env for compose")
step "1/9 compose env"
mkdir -p ci
cat > ci/ci.env <<'EOF'
SECRET_KEY=ci-journey-smoke-secret-key-not-for-production
ENVIRONMENT=development
EOF
echo "ci/ci.env written (scratch, gitignored values only)"

# 2 — BEYOND THE WORKFLOW (§10.30): build the production frontend image.
# Unconditional layer rebuild: when nothing changed every layer cache-hits
# (seconds); when frontend/ changed, `npm run build` actually re-runs — which
# is the whole point. CI-parity note: GitHub Actions would get this from a
# docker build step; the workflow currently has none.
step "2/9 build production frontend image (zenova-ci-frontend:latest)"
if ! docker compose -p "$PROJ" -f "$CF" build frontend > ci/frontend-build.log 2>&1; then
  tail -n 40 ci/frontend-build.log
  fail "frontend image build failed — a Next.js build breakage would slip through CI (this is the §10.29 gap)"
fi
echo "frontend image built OK (log: ci/frontend-build.log)"

# 3 — boot db + redis + backend + frontend (workflow: docker compose up -d --build db redis backend)
step "3/9 boot scratch stack (project: $PROJ)"
docker compose -p "$PROJ" -f "$CF" up -d db redis backend frontend || fail "compose up"

# 4 — wait for backend health (workflow: 60 × 5s curl inside the container)
step "4/9 wait for backend health"
ok=""
for i in $(seq 1 60); do
  if docker compose -p "$PROJ" -f "$CF" exec -T backend \
      curl -fsS http://localhost:8000/api/v1/health/ 2>/dev/null | grep -q '"status":"ok"'; then
    echo "backend healthy after $i attempt(s)"
    ok=1; break
  fi
  sleep 5
done
[ -n "$ok" ] || { docker compose -p "$PROJ" -f "$CF" logs backend --tail=300; fail "backend did not become healthy in time"; }

# 5 — BEYOND THE WORKFLOW (§10.30): prove the standalone Next.js server boots
# and serves the login page from inside the container (runner stage installs
# wget for exactly this kind of probe). No host port needed.
step "5/9 frontend boot probe (GET /login inside the container)"
ok=""
for i in $(seq 1 30); do
  BODY=$(docker compose -p "$PROJ" -f "$CF" exec -T frontend \
    wget -qO- http://localhost:3000/login 2>/dev/null || true)
  if echo "$BODY" | grep -qi '<!doctype html\|<html'; then
    echo "frontend serves /login after $i attempt(s) ($(echo -n "$BODY" | wc -c) bytes of HTML)"
    ok=1; break
  fi
  sleep 2
done
[ -n "$ok" ] || { docker compose -p "$PROJ" -f "$CF" logs frontend --tail=100; fail "frontend container did not serve /login in time"; }

# 6 — seed demo school (workflow: seed_local_demo.py)
step "6/9 seed demo school (ETA-DEMO)"
docker compose -p "$PROJ" -f "$CF" exec -T backend \
  sh -c "cd /app && PYTHONPATH=/app python scripts/seed_local_demo.py" || fail "seed_local_demo.py"

# 7 — pytest suite (workflow: license fingerprint failures allowlisted)
step "7/9 pytest suite"
docker compose -p "$PROJ" -f "$CF" exec -T backend \
  sh -c "cd /app && python -m pytest tests/ -q" > ci/pytest-output.txt 2>&1
FAILED=$(grep -E '^FAILED' ci/pytest-output.txt | grep -vE '^FAILED tests/test_license.py::TestFingerprintBinding' || true)
if [ -n "$FAILED" ]; then
  echo "$FAILED"
  tail -n 25 ci/pytest-output.txt
  fail "pytest has unexpected failures (CI gate: FAILED lines minus license allowlist)"
fi
echo "pytest: $(grep -oE '[0-9]+ passed[^,)]*' ci/pytest-output.txt | tail -1)"

# 8 — journey smoke suite incl. S13 residue self-check
step "8/9 journey smoke suite"
docker compose -p "$PROJ" -f "$CF" exec -T backend \
  sh -c "cd /app && PYTHONPATH=/app python scripts/smoke_journeys.py" | tee ci/smoke-output.txt
RESULT=$(grep 'SMOKE RESULT' ci/smoke-output.txt || true)
echo "$RESULT"
if ! echo "$RESULT" | grep -qE '^SMOKE RESULT: ([0-9]+)/\1 passed'; then
  # bash grep -E has no backreference — do the N==N comparison explicitly:
  PASSED=$(echo "$RESULT" | sed -E 's/^SMOKE RESULT: ([0-9]+)\/([0-9]+) passed.*/\1/')
  TOTAL=$(echo "$RESULT"  | sed -E 's/^SMOKE RESULT: ([0-9]+)\/([0-9]+) passed.*/\2/')
  [ -n "$PASSED" ] && [ "$PASSED" = "$TOTAL" ] || fail "smoke result line missing or not all checks passed"
fi
grep -q 'FAIL \[' ci/smoke-output.txt && fail "smoke failures detected (FAIL lines present)"

echo -e "\n${GREEN}=============================================================${NC}"
echo -e "${GREEN}[dry-run] PASS — journey-smoke.yml would be green${NC}"
echo -e "${GREEN}  parity: compose up → health wait → seed → pytest → smoke → down -v${NC}"
echo -e "${GREEN}  extra:  production frontend image built + boot-probed (§10.30)${NC}"
echo -e "${GREEN}=============================================================${NC}"
