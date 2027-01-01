#!/usr/bin/env bash
# Start the SCREENING candidate stack on machine U (own DB, own network, own ports).
#
#   bash ~/cc-screens/candidate-up.sh <image-tag-sha7>
#
# Containers (all prefixed zenova-ct-):
#   zenova-ct-db         postgres:16-alpine, volume zenova-ct-db-data (the LIVE database is not touched)
#   zenova-ct-backend    control-center-backend:cc-<sha>
#   zenova-ct-frontend   control-center-frontend:cc-<sha>
#   zenova-ct-proxy      caddy:2-alpine, publishes 127.0.0.1:28000 -> 8080
set -euo pipefail

SHA7="${1:?usage: candidate-up.sh <sha7>}"
DIR="$HOME/cc-screens"
NET="zenova-ct-net"
BE="control-center-backend:cc-$SHA7"
FE="control-center-frontend:cc-$SHA7"
mkdir -p "$DIR"

if ! docker network inspect "$NET" >/dev/null 2>&1; then
  docker network create "$NET" >/dev/null
fi

# Candidate database (own volume; a fresh throwaway database).
if [ ! -f "$DIR/db.env" ]; then
  DB_PW="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"
  cat > "$DIR/db.env" <<ENV
POSTGRES_USER=ccscreen
POSTGRES_PASSWORD=$DB_PW
POSTGRES_DB=cc_screens
ENV
  chmod 600 "$DIR/db.env"
fi
# shellcheck disable=SC1091
. "$DIR/db.env"

docker rm -f zenova-ct-db zenova-ct-backend zenova-ct-frontend zenova-ct-proxy >/dev/null 2>&1 || true
docker run -d --name zenova-ct-db --network "$NET" --env-file "$DIR/db.env" \
  -v zenova-ct-db-data:/var/lib/postgresql/data postgres:16-alpine >/dev/null
for _ in $(seq 1 30); do
  if docker exec zenova-ct-db sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >/dev/null 2>&1; then break; fi
  sleep 1
done
echo "db ready"

# Candidate backend env = live env without the build identity and with the candidate DB.
docker inspect zenova-u-cc-backend --format '{{range .Config.Env}}{{println .}}{{end}}' \
  | grep -vE '^(DATABASE_URL|GIT_SHA|BUILD_TIME)=' > "$DIR/be.env"
echo "DATABASE_URL=postgresql://$POSTGRES_USER:$POSTGRES_PASSWORD@zenova-ct-db:5432/$POSTGRES_DB" >> "$DIR/be.env"
chmod 600 "$DIR/be.env"

docker run -d --name zenova-ct-backend --network "$NET" --env-file "$DIR/be.env" "$BE" >/dev/null
docker run -d --name zenova-ct-frontend --network "$NET" "$FE" >/dev/null
docker run -d --name zenova-ct-proxy --network "$NET" \
  -p 127.0.0.1:28000:8080 \
  -v "$DIR/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2-alpine >/dev/null

ok=0
for _ in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:28000/api/v1/version >/dev/null 2>&1 \
     && curl -fsS -o /dev/null http://127.0.0.1:28000/ 2>/dev/null; then ok=1; break; fi
  sleep 2
done
if [ "$ok" != "1" ]; then
  echo "candidate stack did not answer"
  docker logs --tail 25 zenova-ct-backend || true
  docker logs --tail 25 zenova-ct-frontend || true
  exit 1
fi
echo "candidate version: $(curl -fsS http://127.0.0.1:28000/api/v1/version)"
docker ps --format '{{.Names}} {{.Image}} {{.Status}}' | grep zenova-ct-
