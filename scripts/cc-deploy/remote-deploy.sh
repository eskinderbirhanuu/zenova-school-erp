#!/usr/bin/env bash
# ZENOVA Control Center — REMOTE deploy step (runs on machine U).
#
# Called by scripts/deploy-cc.sh over SSH. Everything here is idempotent and
# never prints a secret.
#
#   SHA=<full sha>           commit being deployed (fetched from GitHub)
#   FE_ARTIFACT=<tar.gz>     frontend build artifact shipped from the PC
#                            (npm on U is too slow to build in place)
#   REHEARSE=1               also do the rollback rehearsal (old tag -> health -> forward)
#   APPLY_CADDY=1            also install the Caddy template (a backup is kept)
set -euo pipefail

: "${SHA:?SHA is required}"
SHORT="${SHA:0:7}"
BUILD_TIME="${BUILD_TIME:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}"
CC_VERSION="${CC_VERSION:-1.2.0}"
REPO="https://github.com/eskinderbirhanuu/zenova-school-erp.git"
SRC_ROOT="$HOME/zenova-src"
SRC="$SRC_ROOT/$SHORT"
DEPLOY="$HOME/zenova-deploy"
COMPOSE="$DEPLOY/docker-compose.yml"
BACKUPS="$HOME/backups"
REHEARSE="${REHEARSE:-0}"
APPLY_CADDY="${APPLY_CADDY:-0}"
PORT_RANGE="${CC_CANDIDATE_PORT:-28001}"

echo "=== CC deploy $SHORT ($SHA) at $BUILD_TIME ==="

# ── 1. Source: fetch the exact commit from GitHub ─────────────────────────
if [ ! -d "$SRC/.git" ]; then
  mkdir -p "$SRC"
  git -C "$SRC" init -q
  git -C "$SRC" remote add origin "$REPO" 2>/dev/null || git -C "$SRC" remote set-url origin "$REPO"
fi
git -C "$SRC" fetch -q --depth 1 origin "$SHA"
git -C "$SRC" checkout -q FETCH_HEAD
echo "source: $(git -C "$SRC" rev-parse HEAD) in $SRC"

# ── 2. Backup the CC database + restore test ──────────────────────────────
mkdir -p "$BACKUPS"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP="$BACKUPS/cc-db-$TS.sql.gz"
docker exec zenova-u-cc-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | gzip > "$BACKUP"
echo "backup: $BACKUP ($(du -h "$BACKUP" | cut -f1))"

docker exec zenova-u-cc-db sh -c '
  set -e
  psql -U "$POSTGRES_USER" -d postgres -q -c "DROP DATABASE IF EXISTS cc_restore_test"
  psql -U "$POSTGRES_USER" -d postgres -q -c "CREATE DATABASE cc_restore_test"
'
gunzip -c "$BACKUP" | docker exec -i zenova-u-cc-db sh -c 'psql -U "$POSTGRES_USER" -d cc_restore_test -q' >/dev/null
RESTORED="$(docker exec zenova-u-cc-db sh -c 'psql -U "$POSTGRES_USER" -d cc_restore_test -Atc "select count(*) from staff_users"')"
echo "restore test: staff_users rows in scratch copy = $RESTORED"
docker exec zenova-u-cc-db sh -c 'psql -U "$POSTGRES_USER" -d postgres -q -c "DROP DATABASE IF EXISTS cc_restore_test"'

# ── 3. Build images from the fetched source ───────────────────────────────
BE_IMAGE="control-center-backend:cc-$SHORT"
FE_IMAGE="control-center-frontend:cc-$SHORT"

docker build -q \
  --build-arg GIT_SHA="$SHA" \
  --build-arg BUILD_TIME="$BUILD_TIME" \
  -t "$BE_IMAGE" "$SRC/control-center/backend"
echo "built $BE_IMAGE"

if [ -n "${FE_ARTIFACT:-}" ] && [ -f "$FE_ARTIFACT" ]; then
  FE_CTX="$HOME/cc-fe-ctx-$SHORT"
  rm -rf "$FE_CTX" && mkdir -p "$FE_CTX"
  tar -xzf "$FE_ARTIFACT" -C "$FE_CTX"
  cat > "$FE_CTX/Dockerfile" <<'DOCKERFILE'
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3001 HOSTNAME=0.0.0.0
COPY standalone ./
COPY static ./.next/static
COPY public ./public
RUN addgroup -S zenova && adduser -S -G zenova zenova \
    && mkdir -p /app/.next/cache && chown zenova:zenova /app/.next /app/.next/cache
USER zenova
EXPOSE 3001
CMD ["node", "server.js"]
DOCKERFILE
  docker build -q \
    --build-arg GIT_SHA="$SHA" --build-arg BUILD_TIME="$BUILD_TIME" --build-arg CC_VERSION="$CC_VERSION" \
    -t "$FE_IMAGE" "$FE_CTX"
  echo "built $FE_IMAGE from shipped artifact"
fi

# Guard: the shipped frontend must carry the relative API base and no Windows path
# (a Windows path means the bundle was built with a mangled NEXT_PUBLIC_API_URL).
if docker run --rm --entrypoint sh "$FE_IMAGE" -c 'grep -rqs "resources/git" .next/static/chunks && exit 1; grep -rqs "/api/v1" .next/static/chunks || exit 1; exit 0' >/dev/null; then
  echo "frontend api base guard ok"
else
  echo "FAIL: $FE_IMAGE has a bad or missing API base — rebuild the frontend bundle"
  exit 1
fi

# ── 4. Candidate stack (own ports, prefix zenova-ct-) ─────────────────────
LIVE_BE_ENV="$(mktemp)"
# Copy the live env without the build identity: --env-file would override the
# new image's GIT_SHA/BUILD_TIME and the candidate would report the old SHA.
docker inspect zenova-u-cc-backend --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -vE '^(GIT_SHA|BUILD_TIME)=' > "$LIVE_BE_ENV"
docker rm -f zenova-ct-candidate-backend >/dev/null 2>&1 || true
docker run -d --name zenova-ct-candidate-backend --network zenova-u_default \
  -p "127.0.0.1:$PORT_RANGE:8001" --env-file "$LIVE_BE_ENV" "$BE_IMAGE" >/dev/null
rm -f "$LIVE_BE_ENV"
docker rm -f zenova-ct-candidate-frontend >/dev/null 2>&1 || true
docker run -d --name zenova-ct-candidate-frontend --network zenova-u_default \
  -p "127.0.0.1:$((PORT_RANGE + 1)):3001" "$FE_IMAGE" >/dev/null

ok=0
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$PORT_RANGE/api/v1/version" >/dev/null 2>&1 \
     && curl -fsS "http://127.0.0.1:$((PORT_RANGE + 1))/" >/dev/null 2>&1; then ok=1; break; fi
  sleep 2
done
if [ "$ok" != "1" ]; then
  echo "CANDIDATE FAILED: no answer on $PORT_RANGE / $((PORT_RANGE + 1))"
  docker logs --tail 30 zenova-ct-candidate-backend || true
  docker logs --tail 30 zenova-ct-candidate-frontend || true
  docker rm -f zenova-ct-candidate-backend zenova-ct-candidate-frontend >/dev/null 2>&1 || true
  exit 1
fi
C_VERSION="$(curl -fsS "http://127.0.0.1:$PORT_RANGE/api/v1/version")"
C_HTML_CC="$(curl -fsS -D - -o /dev/null "http://127.0.0.1:$((PORT_RANGE + 1))/" | tr -d '\r' | grep -i '^cache-control' || true)"
echo "candidate version: $C_VERSION"
echo "candidate html cache: ${C_HTML_CC:-<none>}"
docker rm -f zenova-ct-candidate-backend zenova-ct-candidate-frontend >/dev/null 2>&1 || true

# ── 5. Switch the live compose to the new tags (previous tags kept) ───────
PREV_BE="$(grep -m1 'control-center-backend:' "$COMPOSE" | awk '{print $2}' | cut -d: -f2)"
PREV_FE="$(grep -m1 'control-center-frontend:' "$COMPOSE" | awk '{print $2}' | cut -d: -f2)"
echo "previous tags: backend=$PREV_BE frontend=$PREV_FE"
cp "$COMPOSE" "$BACKUPS/docker-compose.yml.$TS.bak"
echo "$PREV_BE" > "$DEPLOY/.cc-previous-backend-tag"
echo "$PREV_FE" > "$DEPLOY/.cc-previous-frontend-tag"
sed -i "s|image: control-center-backend:.*|image: $BE_IMAGE|" "$COMPOSE"
sed -i "s|image: control-center-frontend:.*|image: $FE_IMAGE|" "$COMPOSE"
(cd "$DEPLOY" && docker compose up -d cc-backend cc-frontend)

for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:8001/api/v1/version" >/dev/null 2>&1; then break; fi
  sleep 2
done

# ── 6. Verify the live server ─────────────────────────────────────────────
LIVE_VERSION="$(curl -fsS http://127.0.0.1:8001/api/v1/version)"
echo "live version: $LIVE_VERSION"
case "$LIVE_VERSION" in
  *"$SHA"*) echo "OK: live SHA matches $SHORT" ;;
  *) echo "FAIL: live version does not carry $SHA"; exit 1 ;;
esac
curl -fsS http://127.0.0.1:8001/api/v1/health/live >/dev/null && echo "health live ok"
# The frontend answers a moment after the backend; wait for it before reading a header.
for _ in $(seq 1 20); do
  if curl -fsS -o /dev/null http://127.0.0.1:3001/ 2>/dev/null; then break; fi
  sleep 2
done
LIVE_HTML_CC="$(curl -sS -D - -o /dev/null http://127.0.0.1:3001/ | tr -d '\r' | grep -i '^cache-control' || true)"
echo "live html cache-control: ${LIVE_HTML_CC:-<none>}"
CHUNKS="$(docker exec zenova-u-cc-frontend sh -c 'grep -rl "team/director" .next/static/chunks 2>/dev/null | head -3' || true)"
echo "chunks with team/director: ${CHUNKS:-<none found in static chunks>}"
docker exec zenova-u-cc-frontend sh -c 'grep -rlo "Teams hub\|teamsHub" .next 2>/dev/null | head -3' || true
# Licence authority routes go through Caddy to the licence server (unchanged by this deploy).
LIC_PING="$(curl -sS -k -m 10 -o /dev/null -w '%{http_code}' https://www.control.zenova.test/api/v1/license/ping || true)"
echo "licence ping via Caddy: HTTP ${LIC_PING:-000}"
TRACEBACKS="$(docker logs --since 2m zenova-u-cc-backend 2>&1 | grep -ci traceback || true)"
echo "backend tracebacks in last 2m: ${TRACEBACKS:-0}"

# ── 7. Caddy (optional) ───────────────────────────────────────────────────
if [ "$APPLY_CADDY" = "1" ] && [ -f "$SRC/deploy/u/Caddyfile.template" ]; then
  cp "$DEPLOY/caddy/Caddyfile" "$BACKUPS/Caddyfile.$TS.bak"
  cp "$SRC/deploy/u/Caddyfile.template" "$DEPLOY/caddy/Caddyfile"
  docker exec zenova-u-caddy caddy reload --config /etc/caddy/Caddyfile 2>&1 | tail -2 || true
  echo "caddy template applied (backup $BACKUPS/Caddyfile.$TS.bak)"
else
  echo "caddy: not changed (diff against deploy/u/Caddyfile.template is reported by the local script)"
fi

# ── 8. Rollback rehearsal (optional) ──────────────────────────────────────
if [ "$REHEARSE" = "1" ] && [ -n "$PREV_BE" ]; then
  echo "rehearsal: switching back to backend:$PREV_BE frontend:$PREV_FE"
  sed -i "s|image: control-center-backend:.*|image: control-center-backend:$PREV_BE|" "$COMPOSE"
  sed -i "s|image: control-center-frontend:.*|image: control-center-frontend:$PREV_FE|" "$COMPOSE"
  (cd "$DEPLOY" && docker compose up -d cc-backend cc-frontend)
  for _ in $(seq 1 30); do curl -fsS http://127.0.0.1:8001/api/v1/health/live >/dev/null 2>&1 && break; sleep 2; done
  curl -fsS http://127.0.0.1:8001/api/v1/health/live >/dev/null && echo "rollback rehearsal: old build healthy"
  sed -i "s|image: control-center-backend:.*|image: $BE_IMAGE|" "$COMPOSE"
  sed -i "s|image: control-center-frontend:.*|image: $FE_IMAGE|" "$COMPOSE"
  (cd "$DEPLOY" && docker compose up -d cc-backend cc-frontend)
  for _ in $(seq 1 30); do curl -fsS http://127.0.0.1:8001/api/v1/health/live >/dev/null 2>&1 && break; sleep 2; done
  curl -fsS http://127.0.0.1:8001/api/v1/version | grep -q "$SHA" && echo "rehearsal: forward again on $SHORT"
fi

{
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) sha=$SHA backend=$BE_IMAGE frontend=$FE_IMAGE prev_backend=$PREV_BE prev_frontend=$PREV_FE build_time=$BUILD_TIME"
} >> "$DEPLOY/cc-deploy.log"

echo "=== DONE: $SHORT live ==="
