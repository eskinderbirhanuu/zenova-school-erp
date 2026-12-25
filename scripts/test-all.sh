#!/usr/bin/env bash
# test-all.sh — run backend, frontend, and mobile test suites in one shot.
#
# Usage:
#   bash scripts/test-all.sh                  # all three apps
#   bash scripts/test-all.sh backend mobile   # subset
#   npm run test:all                          # same as full run
#
# Runs EVERY requested suite even if an earlier one fails, prints a
# per-app PASS/FAIL summary, and exits 1 if any suite failed.
# Exit codes from piped commands are preserved via `set -o pipefail`.
set -u -o pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Which apps to run (default: all three)
declare -a APPS=()
for arg in "$@"; do
  case "$arg" in
    backend|frontend|mobile) APPS+=("$arg") ;;
    -h|--help)
      echo "Usage: bash scripts/test-all.sh [backend] [frontend] [mobile]"
      exit 0
      ;;
    *)
      echo "Unknown app: $arg (expected: backend | frontend | mobile)" >&2
      exit 2
      ;;
  esac
done
if [ ${#APPS[@]} -eq 0 ]; then
  APPS=(backend frontend mobile)
fi

RESULTS=()
FAILED=0

# Backend python: prefer the repo's local venvs, fall back to PATH.
# Override with TEST_ALL_BACKEND_PYTHON (mirrors the E2E runner's E2E_PYTHON).
BACKEND_PYTHON="${TEST_ALL_BACKEND_PYTHON:-python}"
for candidate in "$REPO_ROOT/backend/.venv312/Scripts/python.exe" \
                 "$REPO_ROOT/backend/.venv312/bin/python" \
                 "$REPO_ROOT/backend/.venv/Scripts/python.exe" \
                 "$REPO_ROOT/backend/.venv/bin/python"; do
  if [ -x "$candidate" ] && [ -z "${TEST_ALL_BACKEND_PYTHON:-}" ]; then
    BACKEND_PYTHON="$candidate"
    break
  fi
done

run_suite() {
  local app="$1"; shift
  local dir="$1"; shift
  echo ""
  echo "================================================================"
  echo "==> [$app] $*"
  echo "================================================================"
  (
    cd "$dir" || exit 1
    "$@"
  )
  local status=$?
  if [ "$status" -eq 0 ]; then
    RESULTS+=("PASS  $app")
  else
    RESULTS+=("FAIL  $app  (exit $status)")
    FAILED=1
  fi
  return 0  # keep running remaining suites
}

for app in "${APPS[@]}"; do
  case "$app" in
    backend)
      run_suite backend "$REPO_ROOT/backend" \
        "$BACKEND_PYTHON" -m pytest -q --tb=short
      ;;
    frontend)
      run_suite frontend "$REPO_ROOT/frontend" \
        npm test
      ;;
    mobile)
      run_suite mobile "$REPO_ROOT/mobile-app" \
        npm test
      ;;
  esac
done

echo ""
echo "================================================================"
echo "==> Summary"
echo "================================================================"
printf '%s\n' "${RESULTS[@]}"

if [ "$FAILED" -ne 0 ]; then
  echo "RESULT: FAILED (one or more suites failed)"
  exit 1
fi
echo "RESULT: PASSED (all suites green)"
exit 0
