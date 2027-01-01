#!/usr/bin/env bash
# ZENOVA Control Center — deploy a commit to machine U from Git.
#
#   scripts/deploy-cc.sh [--sha <commit>] [--rehearse] [--apply-caddy] [--skip-frontend-build] [--host <ssh-alias>]
#
# What runs:
#   1. the frontend is built here (npm is too slow on U) into a standalone bundle;
#   2. the bundle + the remote script are copied to U;
#   3. on U: fetch the exact commit from GitHub, back up the CC DB and restore it
#      into a scratch DB, build the images tagged cc-<sha7>, check a candidate
#      stack on ports 28xxx, switch the live compose, verify the live SHA, the
#      cache headers and the built chunks, optionally rehearse the rollback.
#
# One-command rollback: scripts/rollback-cc.sh <tag>   (e.g. final-20261230)
set -euo pipefail

cd "$(dirname "$0")/.."

SHA=""; HOST="${CC_SSH_HOST:-}"; REHEARSE=0; APPLY_CADDY=0; SKIP_FE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --sha) SHA="$2"; shift 2 ;;
    --host) HOST="$2"; shift 2 ;;
    --rehearse) REHEARSE=1; shift ;;
    --apply-caddy) APPLY_CADDY=1; shift ;;
    --skip-frontend-build) SKIP_FE=1; shift ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done

[ -n "$SHA" ] || SHA="$(git rev-parse HEAD)"
SHORT="${SHA:0:7}"
HEAD_SHA="$(git rev-parse HEAD)"
if [ "$HEAD_SHA" != "$SHA" ]; then
  echo "note: deploying $SHORT while local HEAD is ${HEAD_SHA:0:7}" >&2
fi
if [ -n "$(git status --porcelain -- control-center scripts deploy)" ]; then
  echo "WARNING: control-center / scripts / deploy have uncommitted changes; they are NOT deploys (U fetches from Git)." >&2
fi

# SSH alias: zenova-u (owner) or u (from the git-ignored .ssh-config.local).
SSH_ARGS=()
SSH_CFG="${CC_SSH_CONFIG:-}"
if [ -z "$SSH_CFG" ]; then
  if [ -f .ssh-config.local ]; then
    SSH_CFG=.ssh-config.local
  else
    # A worktree does not carry the git-ignored file: look in the main checkout.
    COMMON="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)"
    if [ -n "$COMMON" ] && [ -f "$(dirname "$COMMON")/.ssh-config.local" ]; then
      SSH_CFG="$(dirname "$COMMON")/.ssh-config.local"
    fi
  fi
fi
if [ -n "$SSH_CFG" ]; then
  SSH_ARGS=(-F "$SSH_CFG")
fi
if [ -z "$HOST" ]; then
  if ssh "${SSH_ARGS[@]}" -o BatchMode=yes -o ConnectTimeout=5 u true 2>/dev/null; then
    HOST=u
  else
    HOST=zenova-u
  fi
fi
ssh_run() { ssh "${SSH_ARGS[@]}" -o BatchMode=yes "$HOST" "$@"; }
scp_run() { scp "${SSH_ARGS[@]}" -o BatchMode=yes "$@"; }

echo "== target: $HOST | commit: $SHORT =="
ssh_run "hostname; docker --version | head -1"

BUILD_TIME="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
CC_VERSION="$(grep -m1 '^VERSION = ' control-center/backend/app/version.py | cut -d'"' -f2)"
echo "build time: $BUILD_TIME | version: $CC_VERSION"

# ── Frontend artifact (built here, shipped to U) ───────────────────────────
ARTIFACT=""
if [ "$SKIP_FE" != "1" ]; then
  FE_DIR="control-center/frontend"
  echo "== building the Control Center frontend =="
  # The build env goes into .env.production.local, NOT into the command line:
  # Git Bash (MSYS) rewrites an inline NEXT_PUBLIC_API_URL=/api/v1 into a Windows
  # path (C:/.../resources/git/api/v1) and the bundle then calls file:// URLs.
  ENV_FILE="$FE_DIR/.env.production.local"
  {
    echo "NEXT_PUBLIC_API_URL=/api/v1"
    echo "NEXT_PUBLIC_CC_VERSION=$CC_VERSION"
    echo "NEXT_PUBLIC_GIT_SHA=$SHA"
    echo "NEXT_PUBLIC_BUILD_TIME=$BUILD_TIME"
  } > "$ENV_FILE"
  BUILD_LOG="${TMPDIR:-/tmp}/cc-fe-build.log"
  ( cd "$FE_DIR" && npm run build > "$BUILD_LOG" 2>&1 ); BUILD_RC=$?
  rm -f "$ENV_FILE"
  if [ "$BUILD_RC" != "0" ]; then tail -30 "$BUILD_LOG"; exit 1; fi
  # Guard: a mangled (Windows path) API base must never ship, and the relative
  # base must be present. (Next.js itself contains a harmless "file:///" string,
  # so only a Windows path is treated as mangled.)
  if grep -rqs "resources/git\|[A-Za-z]:/Users/" "$FE_DIR/.next/static/chunks"; then
    echo "BUILD GUARD FAILED: the bundle carries a Windows-path API base" >&2
    exit 1
  fi
  if ! grep -rqs "\"/api/v1\"" "$FE_DIR/.next/static/chunks"; then
    echo "BUILD GUARD FAILED: the relative /api/v1 base is missing from the bundle" >&2
    exit 1
  fi
  STAGE="$(mktemp -d)"
  # The tracing root here is the worktree root, so the standalone server sits at
  # .next/standalone/<path>/server.js (inside the Docker build it is the top).
  STANDALONE="$(dirname "$(find "$FE_DIR/.next/standalone" -maxdepth 4 -name server.js | head -1)")"
  echo "standalone root: ${STANDALONE#$FE_DIR/}"
  cp -r "$STANDALONE" "$STAGE/standalone"
  mkdir -p "$STAGE/static" "$STAGE/public"
  cp -r "$FE_DIR/.next/static/." "$STAGE/static/"
  if [ -d "$FE_DIR/public" ]; then cp -r "$FE_DIR/public/." "$STAGE/public/"; fi
  ARTIFACT="$(mktemp -d)/cc-fe-$SHORT.tar.gz"
  ( cd "$STAGE" && tar -czf "$ARTIFACT" standalone static public )
  rm -rf "$STAGE"
  echo "artifact: $ARTIFACT ($(du -h "$ARTIFACT" | cut -f1))"
fi

# ── Ship + run the remote step ─────────────────────────────────────────────
RHOME="$(ssh_run 'echo $HOME' | tr -d '\r')"
echo "remote home: $RHOME"
ssh_run "mkdir -p $RHOME/cc-deploy $RHOME/zenova-src"
# Pipe the files through ssh on stdin: scp targets like "host:/path" are turned
# into Windows drive paths by Git Bash/MSYS, a redirect is never touched.
ssh_run "cat > $RHOME/cc-deploy/remote-deploy.sh" < scripts/cc-deploy/remote-deploy.sh
if [ -n "$ARTIFACT" ]; then
  ssh_run "cat > $RHOME/cc-deploy/cc-fe-$SHORT.tar.gz" < "$ARTIFACT"
fi

REMOTE_ENV="SHA='$SHA' BUILD_TIME='$BUILD_TIME' CC_VERSION='$CC_VERSION' REHEARSE='$REHEARSE' APPLY_CADDY='$APPLY_CADDY'"
if [ -n "$ARTIFACT" ]; then
  REMOTE_ENV="$REMOTE_ENV FE_ARTIFACT='$RHOME/cc-deploy/cc-fe-$SHORT.tar.gz'"
fi
ssh_run "$REMOTE_ENV bash $RHOME/cc-deploy/remote-deploy.sh"

echo "== deploy finished: $SHORT =="
echo "Live check:   https://www.control.zenova.test/api/v1/version"
echo "Rollback:     scripts/rollback-cc.sh final-20261230"
