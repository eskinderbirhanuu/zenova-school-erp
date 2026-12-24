#!/usr/bin/env bash
# ZENOVA opencode lane — one-screen verification.
# Usage: scripts/opencode/verify.sh [--full] [--base <commit>]
#   default : license-relevant suites only (fast, ~2 min)
#   --full  : also run every suite (baseline: backend 5 failed/975 passed, cc 2 failed/114 passed)
# Full log: docs/ai-notes/opencode/TEST_EVIDENCE/verify_last.log
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT" || exit 2
PY="${PYTHON:-python}"
command -v "$PY" >/dev/null 2>&1 || PY=python3
BASE="66a754b"
FULL=0
while [ $# -gt 0 ]; do
  case "$1" in
    --full) FULL=1 ;;
    --base) shift; BASE="${1:-66a754b}" ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
  shift
done
LOG="docs/ai-notes/opencode/TEST_EVIDENCE/verify_last.log"
mkdir -p "$(dirname "$LOG")"
: > "$LOG"
PASS=0; FAIL=0; declare -a ROWS=()
row() { ROWS+=("$(printf '%-11s %-5s %s' "$1" "$2" "$3")"); if [ "$2" = "PASS" ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); fi; }

# run_pytest <label> <dir> <report-pass-anyway:0|1> <tests...>
run_pytest() {
  local label="$1" dir="$2" tolerant="$3"; shift 3
  local tmp; tmp="$(mktemp)"
  ( cd "$dir" && "$PY" -m pytest "$@" -q --tb=short -p no:cacheprovider ) > "$tmp" 2>&1
  local line; line="$(grep -E '^[0-9]+ (passed|failed|error)|^=+ .*(passed|failed|error)' "$tmp" | tail -1)"
  [ -z "$line" ] && line="$(tail -1 "$tmp")"
  printf '%s\n' "--- $label ---" "$line" >> "$LOG"
  tail -25 "$tmp" >> "$LOG"; echo >> "$LOG"
  if [ "$tolerant" = "1" ] && echo "$line" | grep -qE '[0-9]+ passed'; then
    row "$label" "PASS" "$line"
  elif echo "$line" | grep -qE '[0-9]+ passed' && ! echo "$line" | grep -qE '[0-9]+ (failed|error)'; then
    row "$label" "PASS" "$line"
  else
    row "$label" "FAIL" "$line"
  fi
  rm -f "$tmp"
}

# 1. worktree state
branch="$(git branch --show-current 2>/dev/null)"
dirty="$(git status --porcelain 2>/dev/null | wc -l | tr -d ' ')"
row "branch" "PASS" "$branch (base $BASE; $dirty changed/untracked)"

# 2. alembic: exactly one head (backend)
heads="$(cd backend && "$PY" -m alembic heads 2>/dev/null | grep -c '(head)' || true)"
if [ "$heads" = "1" ]; then row "alembic" "PASS" "1 head"; else row "alembic" "FAIL" "heads=$heads (want 1)"; fi

# 3. lint: ruff only on .py files changed since base (pre-existing baseline = 447 repo-wide errors, not ours)
mapfile -t changed < <(git diff --name-only "$BASE" 2>/dev/null; git ls-files --others --exclude-standard 2>/dev/null)
py_changed=(); for f in "${changed[@]:-}"; do case "$f" in *.py) [ -f "$f" ] && py_changed+=("$f") ;; esac; done
if [ "${#py_changed[@]}" -eq 0 ]; then
  row "lint" "PASS" "no changed .py files"
elif "$PY" -m ruff check "${py_changed[@]}" >>"$LOG" 2>&1; then
  row "lint" "PASS" "${#py_changed[@]} changed .py file(s) clean"
else
  row "lint" "FAIL" "ruff issues in changed .py files (see $LOG)"
fi

# 4. secret scan (tracked + untracked; prints paths only, never values)
hits="$(git grep -I -l -E 'BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY' -- . 2>/dev/null | grep -v '^docs/SECURITY_FINDINGS.md$' || true)"
untracked_keys="$(find . -type f \( -name '*.pem' -o -name '*.key' -o -name '*.p12' -o -name '*.jks' \) -not -path './.git/*' -not -path '*/node_modules/*' -not -path '*/.next/*' -not -path '*/__pycache__/*' 2>/dev/null | head -5)"
env_tracked="$(git ls-files | grep -E '(^|/)\.env$' || true)"
if [ -n "$hits" ] || [ -n "$untracked_keys" ] || [ -n "$env_tracked" ]; then
  row "secrets" "FAIL" "found key material / .env: ${hits:-} ${untracked_keys:-} ${env_tracked:-}"
else
  row "secrets" "PASS" "no private-key material or tracked .env in worktree"
fi

# 5. backend license suite
run_pytest "lic-tests" "backend" 0 \
  tests/test_license.py tests/test_license_scenarios.py tests/test_license_features.py \
  tests/test_license_authority.py tests/test_license_authority_client.py \
  tests/test_heartbeat_payload.py tests/test_heartbeat_service_control_center.py \
  tests/test_heartbeat_verification_hardening.py tests/test_authority_urls_failover.py \
  tests/test_id_card_license_gate.py

# 6. license-server suite
run_pytest "lic-server" "license-server" 0 tests

# 7. control-center license/security tests
run_pytest "cc-tests" "control-center/backend" 0 \
  tests/test_license_features.py tests/test_license_patch_and_verify_fields.py \
  tests/test_license_validation.py tests/test_integration_license_server.py \
  tests/test_security_apu.py tests/test_login_security.py tests/test_totp_mfa.py
# test_audit_and_lifecycle is run alone: combined with the files above it fails on
# shared test state (pre-existing test-isolation flake, passes standalone and in full run).
run_pytest "cc-audit" "control-center/backend" 0 tests/test_audit_and_lifecycle.py

# 8. optional full suites
if [ "$FULL" = "1" ]; then
  for pair in "full-be:backend" "full-cc:control-center/backend"; do
    lbl="${pair%%:*}"; dir="${pair##*:}"
    line="$( cd "$dir" && "$PY" -m pytest tests -q --tb=no -p no:cacheprovider 2>&1 | tail -1 )"
    printf '%s\n' "--- $lbl ---" "$line" >> "$LOG"
    ROWS+=("$(printf '%-11s %-5s %s' "$lbl" "INFO" "$line")")
  done
fi

echo "================ ZENOVA opencode verify ================"
printf '%s\n' "${ROWS[@]}"
echo "-------------------------------------------------------"
if [ "$FAIL" -eq 0 ]; then echo "RESULT: GREEN — PASS=$PASS FAIL=0"; else echo "RESULT: RED — PASS=$PASS FAIL=$FAIL"; fi
[ "$FAIL" -eq 0 ]
