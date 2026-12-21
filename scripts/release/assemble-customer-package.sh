#!/usr/bin/env bash
# Assemble the customer package from ALREADY-BUILT images (no rebuild).
#
#   scripts/release/assemble-customer-package.sh <version> <backend-image> <frontend-image> <out-dir>
#
# Layout of <out-dir>/zenova-<version>.tar.gz:
#   zenova-<version>/{install.sh,docker-compose.yml,.env.example,nginx.conf.tmpl,
#                     README.txt,zenova-backend-<version>.tar.gz,
#                     zenova-frontend-<version>.tar.gz,checksums.txt}
# Deliberately absent: source code, tests, scripts, keys, .env, database, docs.
# LF endings are forced on every text file (a CRLF installer fails on Linux).
set -euo pipefail

VERSION="${1:?usage: assemble-customer-package.sh <version x.y.z> <backend-image> <frontend-image> <out-dir>}"
BACKEND_IMAGE="${2:?backend image ref}"
FRONTEND_IMAGE="${3:?frontend image ref}"
OUT_DIR="${4:?output directory}"
case "$VERSION" in *[!0-9.]*|"") echo "ERROR: version must look like 1.1.0" >&2; exit 2 ;; esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REL_NAME="zenova-${VERSION}"
STAGE="${OUT_DIR}/${REL_NAME}"
ARCHIVE="${OUT_DIR}/${REL_NAME}.tar.gz"
mkdir -p "$OUT_DIR"
rm -rf "$STAGE" "$ARCHIVE"
mkdir -p "$STAGE"

echo "==> text files (LF forced)"
for pair in \
  "school-erp/install.sh:install.sh:755" \
  "school-erp/docker-compose.yml:docker-compose.yml:644" \
  "school-erp/.env.example:.env.example:644" \
  "school-erp/nginx.conf.tmpl:nginx.conf.tmpl:644" \
  "release/README.txt:README.txt:644"; do
  IFS=: read -r src dst mode <<< "$pair"
  sed 's/\r$//' "$ROOT/$src" > "$STAGE/$dst"
  chmod "$mode" "$STAGE/$dst"
done

echo "==> images"
docker image inspect "$BACKEND_IMAGE" >/dev/null
docker image inspect "$FRONTEND_IMAGE" >/dev/null
docker save "$BACKEND_IMAGE"  | gzip > "$STAGE/zenova-backend-${VERSION}.tar.gz"
docker save "$FRONTEND_IMAGE" | gzip > "$STAGE/zenova-frontend-${VERSION}.tar.gz"

echo "==> refusal scan (must stay internal)"
LEAKS="$(find "$STAGE" -maxdepth 2 \( -name '.env' -o -name '*.pem' -o -name '*.key' -o -name '*.db' -o \
  -name '.git' -o -name 'tests' -o -name 'scripts' -o -name 'keys' \) -print)"
if [ -n "$LEAKS" ]; then
  echo "ERROR: files that must not be in a customer package:" >&2
  echo "$LEAKS" >&2
  exit 1
fi

echo "==> checksums"
( cd "$STAGE" && sha256sum * > checksums.txt )

echo "==> archive"
tar -czf "$ARCHIVE" -C "$OUT_DIR" "$REL_NAME"
rm -rf "$STAGE"
echo "assembled: $ARCHIVE ($(du -h "$ARCHIVE" | cut -f1))"
