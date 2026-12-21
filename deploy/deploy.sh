#!/usr/bin/env bash
# ZENOVA Deployment Script
# Usage:
#   ./deploy/deploy.sh school          # Deploy School ERP (customer VPS) — the ONLY production mode
#   ./deploy/deploy.sh school-two-ip   # TEST ONLY: school side of a two-IP host (.env.school)
#   ./deploy/deploy.sh org             # TEST ONLY: org side of a two-IP host (.env.org)
#   ./deploy/deploy.sh cc              # Deploy Control Center (admin VPS)
#   ./deploy/deploy.sh license         # Deploy License Server (cloud API)
#
# Production is always ONE stack on ONE IP (`school`). The two two-IP modes are
# test-only scaffolding gated behind ZENOVA_TWO_IP=1 and belong on a separate
# test machine — see deploy/two-ip-setup.sh + ZENOVA_TWO_IP_SETUP_PLAN.md.
set -euo pipefail

MODE="${1:-school}"

# Machine role guard (Round 3): the repo ships one deploy script for both
# machines. School modes belong on S (school server); org/cc/license belong on
# U (Control Center). Marker: /etc/zenova-role (root), ~/.zenova-role bootstrap.
# ZENOVA_ALLOW_UNMARKED=1 is a test/CI escape hatch (never set it on a server).
{
  _zg="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/scripts/machine/zenova_guard.sh"
  case "$MODE" in
    school|school-two-ip) _zwant=S ;;
    org|cc|license)      _zwant=U ;;
    *)                   _zwant="" ;;
  esac
  if [ -n "$_zwant" ]; then
    if [ -r "$_zg" ]; then
      # shellcheck source=../scripts/machine/zenova_guard.sh
      . "$_zg"
      if ! zenova_require_role "$_zwant"; then
        [ "${ZENOVA_ALLOW_UNMARKED:-0}" = "1" ] && [ -z "$(zenova_current_role)" ] || exit 3
      fi
    else
      echo "ERROR: deploy/scripts/machine/zenova_guard.sh missing; cannot verify machine role" >&2; exit 3
    fi
  fi
}

case "$MODE" in
  school)
    COMPOSE_FILE="docker-compose.vps.yml"
    ENV_FILE=".env.vps"
    ;;
  school-two-ip)
    # School side of a one-host/two-IP setup — the org side runs alongside via
    # `org` mode or two-ip-setup.sh. Same school compose file, separate env
    # file (NGINX_BIND_IP pins nginx to the school interface IP).
    COMPOSE_FILE="docker-compose.vps.yml"
    ENV_FILE=".env.school"
    ;;
  org)
    COMPOSE_FILE="docker-compose.org.yml"
    ENV_FILE=".env.org"
    ;;
  cc)
    COMPOSE_FILE="docker-compose.cc.yml"
    ENV_FILE=".env.cc"
    ;;
  license)
    COMPOSE_FILE="../license-server/docker-compose.yml"
    ENV_FILE=".env.license"
    ;;
  *)
    echo "Usage: $0 {school|cc|license}"
    echo "       $0 {school-two-ip|org}   # TEST ONLY, requires ZENOVA_TWO_IP=1"
    exit 1
    ;;
esac

# ---------------------------------------------------------------------------
# Two-IP modes are TEST-ONLY scaffolding (deploy/two-ip-setup.sh,
# ZENOVA_TWO_IP_SETUP_PLAN.md). A production server deploys ONE stack on ONE IP
# with `deploy.sh school`, so these modes refuse to run without an explicit
# opt-in — a production host must never drift into a two-IP layout.
# ---------------------------------------------------------------------------
if [ "$MODE" = "school-two-ip" ] || [ "$MODE" = "org" ]; then
  if [ "${ZENOVA_TWO_IP:-0}" != "1" ]; then
    echo "REFUSING: '$MODE' is the test-only two-IP path, not a production deploy." >&2
    echo "  Production (one stack, one IP): $0 school" >&2
    echo "  Two-IP TEST host only:          ZENOVA_TWO_IP=1 $0 $MODE" >&2
    echo "  Test-host setup/validation:     ZENOVA_TWO_IP=1 bash $(dirname "$0")/two-ip-setup.sh" >&2
    exit 2
  fi
  echo "WARN: '$MODE' is the TEST-ONLY two-IP path (ZENOVA_TWO_IP=1 is set)." >&2
  echo "      A production server runs '$0 school'." >&2
fi

cd "$(dirname "$0")"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: Create $ENV_FILE from the relevant .env.example first"
  exit 1
fi

# DOMAIN is defined in the env file but the cert generation below reads the
# shell — pull it in (without eval-ing the file) if not already exported.
if [ -z "${DOMAIN:-}" ] && [ -f "$ENV_FILE" ]; then
  DOMAIN="$(grep -E '^DOMAIN=' "$ENV_FILE" | head -1 | cut -d= -f2- || true)"
  export DOMAIN
fi

# ---------------------------------------------------------------------------
# Single-IP guard: docker-compose.vps.yml reads NGINX_BIND_IP for its nginx port
# mapping. Unset (the default) nginx binds 0.0.0.0 and serves every interface —
# the production layout. A non-empty NGINX_BIND_IP pins nginx to one address,
# which is the two-IP TEST layout, so warn (fail under STRICT_SINGLE_IP=1).
# ---------------------------------------------------------------------------
if [ "$MODE" = "school" ]; then
  BOUND_IP="$(grep -E '^NGINX_BIND_IP=' "$ENV_FILE" 2>/dev/null | head -1 | cut -d= -f2- | sed -e 's/[[:space:]]//g' -e 's/"//g' || true)"
  if [ -n "$BOUND_IP" ]; then
    echo "WARN: $ENV_FILE sets NGINX_BIND_IP=$BOUND_IP — nginx will serve only that address." >&2
    echo "      That is the two-IP TEST layout. On a single-IP server remove the line" >&2
    echo "      (the default 0.0.0.0 serves every interface). STRICT_SINGLE_IP=1 fails instead." >&2
    if [ "${STRICT_SINGLE_IP:-0}" = "1" ]; then
      echo "FAIL: STRICT_SINGLE_IP=1 with NGINX_BIND_IP set — refusing this deploy." >&2
      exit 2
    fi
  else
    echo "OK: single-IP production layout (nginx binds 0.0.0.0)."
  fi
fi

echo "=== Deploying ZENOVA ($MODE) ==="

if [ "$MODE" != "license" ]; then
  mkdir -p ssl backups

  SSL_COUNTRY="${SSL_COUNTRY:-ET}"
  if [ ! -f ssl/fullchain.pem ]; then
    echo "--- Generating self-signed cert (replace with Let's Encrypt later) ---"
    docker run --rm -v "$PWD/ssl:/certs" alpine:3.20 sh -c "
      apk add openssl
      openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
        -keyout /certs/privkey.pem \
        -out /certs/fullchain.pem \
        -subj '/CN=${DOMAIN}/O=ZENOVA/C=${SSL_COUNTRY}'
    "
  fi
fi

if [ "$MODE" = "school" ] || [ "$MODE" = "school-two-ip" ] || [ "$MODE" = "org" ]; then
  echo "--- Loading pre-built images ---"
  for img in zenova-backend-*.tar.gz zenova-frontend-*.tar.gz; do
    [ -f "$img" ] && docker load < "$img"
  done
fi

echo "--- Starting services ---"
# Use --force-recreate to ensure containers are recreated when image content changes (same tag)
# Use --env-file to load environment variables for ${VAR:?} interpolation in compose file
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --force-recreate

if [ "$MODE" != "license" ]; then
  echo "--- Waiting for DB ---"
  sleep 5
  docker compose -f "$COMPOSE_FILE" exec -T db pg_isready -U "${DB_USER:-zenova}"

  echo "--- Running migrations ---"
  docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T backend alembic upgrade head || echo "WARN: Migration exit code $?"
fi

# Health check: FCM push channel (school servers only — the CC backend has no
# push relay). Reads the push env AS THE CONTAINER SEES IT (an $ENV_FILE value
# the compose file does not pass through is invisible here — the exact failure
# mode this check exists to catch). FEATURE_PUSH=true without credentials is
# not fatal — tokens still register, in-app/WS notifications still work — but
# FCM delivery silently no-ops, so WARN instead of fail.
if [ "$MODE" = "school" ] || [ "$MODE" = "school-two-ip" ]; then
  echo ""
  echo "--- Health check: FCM push channel ---"
  FCM_STATE="$(docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T backend sh -c '
    if [ "${FEATURE_PUSH:-}" != "true" ]; then echo disabled; exit 0; fi
    m=""
    [ -z "${FCM_PROJECT_ID:-}" ] && m="FCM_PROJECT_ID"
    [ -z "${FCM_CREDENTIALS_JSON:-}" ] && m="${m:+$m }FCM_CREDENTIALS_JSON"
    if [ -n "$m" ]; then echo "missing $m"; else echo ok; fi' 2>/dev/null || echo unreachable)"
  case "$FCM_STATE" in
    ok)
      echo "OK: push enabled, FCM credentials present in the backend container." ;;
    disabled)
      echo "Note: FEATURE_PUSH is not enabled (push channel off; devices fall back to in-app/WS notifications only)."
      echo "      To enable later: bash deploy/setup-fcm.sh <service-account.json> (--dry-run first to preview)." ;;
    missing\ *)
      echo "WARN: FEATURE_PUSH=true but missing in the backend container: ${FCM_STATE#missing }" >&2
      echo "      Push tokens will register but FCM delivery silently no-ops." >&2
      echo "      Fix: bash deploy/setup-fcm.sh <service-account.json>  (run from the deploy directory)" >&2
      if grep -qE '^FCM_(PROJECT_ID|CREDENTIALS_JSON)=' "$ENV_FILE" 2>/dev/null; then
        echo "      Note: $ENV_FILE defines the FCM vars above but the backend container does not see them —"
        echo "      the compose file is not passing them through; update it." >&2
      fi ;;
    *)
      echo "WARN: could not read push env from the backend container (is it up? Check: docker compose -f $COMPOSE_FILE logs backend)." >&2 ;;
  esac
fi

# Self-verify the mobile flows on school deploys: seeds run inside the
# backend container, node suites inside the frontend container — no host
# toolchain needed. Failures WARN by default (a fresh pre-installer server
# may legitimately lack license context); E2E_STRICT=1 makes them fail the
# deploy. SKIP_E2E=1 disables entirely.
if { [ "$MODE" = "school" ] || [ "$MODE" = "school-two-ip" ]; } && [ "${SKIP_E2E:-0}" != "1" ]; then
  echo ""
  echo "--- Mobile E2E self-verification ---"
  if bash "$(dirname "$0")/e2e-verify.sh" --env-file "$ENV_FILE" --compose "$COMPOSE_FILE"; then
    echo "--- Mobile E2E: PASS ---"
  else
    rc=$?
    if [ "${E2E_STRICT:-0}" = "1" ]; then
      echo "--- Mobile E2E: FAIL (strict mode — failing deploy) ---"
      exit "$rc"
    fi
    echo "--- Mobile E2E: FAIL (warn-only; set E2E_STRICT=1 to fail the deploy) ---"
  fi
fi

echo ""
echo "=== Deploy complete! ==="
echo ""
echo "To view logs:  docker compose -f $COMPOSE_FILE --env-file $ENV_FILE logs -f"
echo "To stop:       docker compose -f $COMPOSE_FILE --env-file $ENV_FILE down"
