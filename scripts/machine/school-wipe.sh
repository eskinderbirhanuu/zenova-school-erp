#!/usr/bin/env bash
# Wipe ONLY the school stack in <stack-dir>: its compose containers, its networks
# and the named volumes declared by its compose project, then the directory.
# Refuses to run unless this machine is marked `S` (school server).
#
#   bash scripts/machine/school-wipe.sh ~/zenova-school
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=zenova_guard.sh
. "$HERE/zenova_guard.sh"
zenova_require_role S || exit 3

STACK_DIR="${1:?usage: school-wipe.sh <school-stack-dir>}"
[ -d "$STACK_DIR" ] || { echo "ERROR: not a directory: $STACK_DIR" >&2; exit 2; }
cd "$STACK_DIR"

[ -f docker-compose.yml ] || { echo "ERROR: $STACK_DIR has no docker-compose.yml (not a school stack dir)" >&2; exit 2; }

# Project name: .env COMPOSE_PROJECT_NAME, else the directory name (compose v2
# uses the lower-cased directory name when no project name is declared).
PROJECT="${COMPOSE_PROJECT_NAME:-}"
if [ -z "$PROJECT" ] && [ -f .env ]; then
  PROJECT="$(grep -E '^COMPOSE_PROJECT_NAME=' .env | tail -1 | cut -d= -f2- | tr -d '\r"' || true)"
fi
if [ -z "$PROJECT" ]; then
  PROJECT="$(basename "$STACK_DIR" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9_-')"
fi
echo "== school-wipe: dir=$STACK_DIR project=${PROJECT}"
echo "-- containers of project $PROJECT:"
docker ps -a --filter "label=com.docker.compose.project=${PROJECT}" --format '   {{.Names}} | {{.Image}} | {{.Status}}' || true
echo "-- volumes of project $PROJECT:"
docker volume ls --filter "label=com.docker.compose.project=${PROJECT}" --format '   {{.Name}}' || true

# Never touch other projects: compose down is scoped to this project name only.
docker compose down -v --remove-orphans

echo "-- removing $STACK_DIR"
rm -rf "$STACK_DIR"
echo "school-wipe: done"
