#!/usr/bin/env bash
# ZENOVA Deployment Script
# Usage:
#   ./deploy/deploy.sh school    # Deploy School ERP (customer VPS)
#   ./deploy/deploy.sh cc        # Deploy Control Center (admin VPS)
#   ./deploy/deploy.sh license   # Deploy License Server (cloud API)
set -euo pipefail

MODE="${1:-school}"

case "$MODE" in
  school)
    COMPOSE_FILE="docker-compose.vps.yml"
    ENV_FILE=".env.vps"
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
    exit 1
    ;;
esac

cd "$(dirname "$0")"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: Create $ENV_FILE from the relevant .env.example first"
  exit 1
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

if [ "$MODE" = "school" ]; then
  echo "--- Loading pre-built images ---"
  for img in zenova-backend-*.tar.gz zenova-frontend-*.tar.gz; do
    [ -f "$img" ] && docker load < "$img"
  done
fi

echo "--- Starting services ---"
# Use --force-recreate to ensure containers are recreated when image content changes (same tag)
# Use --env-file to load environment variables for ${VAR:?} interpolation in compose file
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --force-recreate

if [ "$MODE" = "school" ] || [ "$MODE" = "cc" ]; then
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
if [ "$MODE" = "school" ]; then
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
if [ "$MODE" = "school" ] && [ "${SKIP_E2E:-0}" != "1" ]; then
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
