#!/usr/bin/env bash
# Build the package that is sold to a school.
#
# Run from the project root:
#   ./release/package-release.sh 1.0.0
#
# Result: zenova-1.0.0.tar.gz holding
#   zenova-1.0.0/
#     install.sh                     one command, no manual edits
#     docker-compose.yml             hardened customer compose
#     .env.example                   documentation of every setting
#     nginx.conf                     TLS + API + WebSocket proxy
#     README.txt                     what to do on the server
#     zenova-backend-1.0.0.tar.gz    image, no source
#     zenova-frontend-1.0.0.tar.gz   image, no source
#     checksums.txt                  sha256 of every file above
#
# The package deliberately does NOT include: source code, tests, scripts, the
# licence signing key, any .env with real values, a database, docs or reports.
set -euo pipefail

VERSION="${1:?Usage: $0 <version>}"
RELEASE_DIR="zenova-${VERSION}"
ARCHIVE="zenova-${VERSION}.tar.gz"

case "$VERSION" in
    *[!0-9.]*) echo "ERROR: version must look like 1.2.3" >&2; exit 1 ;;
esac

echo "==> Packaging ZENOVA School ERP ${VERSION}"

echo "==> Building images"
REGISTRY=zenova ./school-erp/build.sh "${VERSION}"

rm -rf "${RELEASE_DIR}"
mkdir -p "${RELEASE_DIR}"

echo "==> Exporting images"
docker save "zenova/backend:${VERSION}"  | gzip > "${RELEASE_DIR}/zenova-backend-${VERSION}.tar.gz"
docker save "zenova/frontend:${VERSION}" | gzip > "${RELEASE_DIR}/zenova-frontend-${VERSION}.tar.gz"

echo "==> Copying deployment files (no source code)"
cp school-erp/install.sh        "${RELEASE_DIR}/install.sh"
cp school-erp/docker-compose.yml "${RELEASE_DIR}/docker-compose.yml"
cp school-erp/.env.example      "${RELEASE_DIR}/.env.example"
# nginx.conf is rendered by install.sh from the template (school name + alias).
cp school-erp/nginx.conf.tmpl   "${RELEASE_DIR}/nginx.conf.tmpl"
cp release/README.txt           "${RELEASE_DIR}/README.txt"
# A CRLF in install.sh fails on Linux with "$'\r': command not found", and a
# CRLF in nginx.conf.tmpl breaks directives that run to the end of the line.
for f in install.sh nginx.conf.tmpl docker-compose.yml .env.example README.txt; do
    sed -i 's/\r$//' "${RELEASE_DIR}/${f}"
done
chmod +x "${RELEASE_DIR}/install.sh"

echo "==> Refusing to ship anything that must stay internal"
LEAKS=$(find "${RELEASE_DIR}" -maxdepth 2 \( \
    -name '.env' -o -name '*.pem' -o -name '*.key' -o -name '*.db' -o \
    -name '.git' -o -name 'tests' -o -name 'scripts' -o -name 'keys' \
    \) -print)
if [ -n "${LEAKS}" ]; then
    echo "ERROR: these files must not be in a customer package:" >&2
    echo "${LEAKS}" >&2
    exit 1
fi

echo "==> Checksums"
( cd "${RELEASE_DIR}" && sha256sum * > checksums.txt )

echo "==> Archive"
tar -czf "${ARCHIVE}" "${RELEASE_DIR}"
rm -rf "${RELEASE_DIR}"

echo
echo "==> Done: ${ARCHIVE} ($(du -h "${ARCHIVE}" | cut -f1))"
echo
echo "Customer steps:"
echo "  tar -xzf ${ARCHIVE} && cd ${RELEASE_DIR}"
echo "  sudo bash install.sh"
echo "  open https://<server-ip>/installer/school"
