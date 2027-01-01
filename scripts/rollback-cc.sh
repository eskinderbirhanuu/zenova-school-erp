#!/usr/bin/env bash
# ZENOVA Control Center — one-command rollback on machine U.
#
#   scripts/rollback-cc.sh <tag> [--host <ssh-alias>]
#
# <tag> is the image tag to go back to (for example final-20261230). Both the
# backend and the frontend image tags are kept on U, so a rollback is a compose
# repoint plus a health check.
set -euo pipefail

cd "$(dirname "$0")/.."

TAG=""; HOST="${CC_SSH_HOST:-}"
while [ $# -gt 0 ]; do
  case "$1" in
    --host) HOST="$2"; shift 2 ;;
    -*) echo "unknown option: $1" >&2; exit 2 ;;
    *) TAG="$1"; shift ;;
  esac
done
[ -n "$TAG" ] || { echo "usage: scripts/rollback-cc.sh <tag>" >&2; exit 2; }

SSH_ARGS=()
SSH_CFG="${CC_SSH_CONFIG:-}"
if [ -z "$SSH_CFG" ]; then
  if [ -f .ssh-config.local ]; then
    SSH_CFG=.ssh-config.local
  else
    COMMON="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)"
    if [ -n "$COMMON" ] && [ -f "$(dirname "$COMMON")/.ssh-config.local" ]; then
      SSH_CFG="$(dirname "$COMMON")/.ssh-config.local"
    fi
  fi
fi
if [ -n "$SSH_CFG" ]; then SSH_ARGS=(-F "$SSH_CFG"); fi
if [ -z "$HOST" ]; then
  if ssh "${SSH_ARGS[@]}" -o BatchMode=yes -o ConnectTimeout=5 u true 2>/dev/null; then HOST=u; else HOST=zenova-u; fi
fi
ssh_run() { ssh "${SSH_ARGS[@]}" -o BatchMode=yes "$HOST" "$@"; }

ssh_run "TAG='$TAG' bash -s" <<'REMOTE'
set -euo pipefail
DEPLOY="$HOME/zenova-deploy"
COMPOSE="$DEPLOY/docker-compose.yml"
BE="control-center-backend:$TAG"
FE="control-center-frontend:$TAG"
docker image inspect "$BE" >/dev/null 2>&1 || { echo "backend image $BE is not on this machine"; exit 1; }
docker image inspect "$FE" >/dev/null 2>&1 || { echo "frontend image $FE is not on this machine"; exit 1; }
cp "$COMPOSE" "$DEPLOY/docker-compose.yml.rollback-$(date -u +%Y%m%dT%H%M%SZ).bak"
sed -i "s|image: control-center-backend:.*|image: $BE|" "$COMPOSE"
sed -i "s|image: control-center-frontend:.*|image: $FE|" "$COMPOSE"
(cd "$DEPLOY" && docker compose up -d cc-backend cc-frontend)
for _ in $(seq 1 30); do
  curl -fsS http://127.0.0.1:8001/api/v1/health/live >/dev/null 2>&1 && break
  sleep 2
done
curl -fsS http://127.0.0.1:8001/api/v1/health/live >/dev/null && echo "rollback ok: $TAG is live"
curl -sS http://127.0.0.1:8001/api/v1/version || true
echo
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) ROLLBACK to $TAG" >> "$DEPLOY/cc-deploy.log"
REMOTE
