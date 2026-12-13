#!/usr/bin/env bash
# Check that the images we sell contain nothing a customer must not have.
#
#   ./release/verify-package.sh 1.0.0
#   ./release/verify-package.sh latest
#
# Exit 0 = the images may be shipped. Exit 1 = do not ship.
set -uo pipefail

VERSION="${1:?Usage: $0 <version>}"
BACKEND="zenova/backend:${VERSION}"
FRONTEND="zenova/frontend:${VERSION}"
FAILED=0

pass() { printf "  PASS  %s\n" "$1"; }
fail() { printf "  FAIL  %s\n" "$1"; FAILED=1; }

check_image() {
    local image="$1"
    if ! docker image inspect "$image" >/dev/null 2>&1; then
        fail "${image} is not built"
        return 1
    fi
    return 0
}

echo "==> Backend image: ${BACKEND}"
if check_image "$BACKEND"; then
    # 1. Signed licence key material must not exist.
    # A PEM header line, not the word "private key" in a library's help text.
    KEY_GREP="grep -rlE '-----BEGIN [A-Z ]*PRIVATE KEY-----' /app --exclude=*.dll --exclude-dir=node_modules 2>/dev/null"
    if docker run --rm --entrypoint sh "$BACKEND" -c "test -z \"\$($KEY_GREP)\""; then
        pass "no private key material"
    else
        fail "private key material present: $(docker run --rm --entrypoint sh "$BACKEND" -c "$KEY_GREP" | tr '\n' ' ')"
    fi

    # 2. Development and operator files must not exist.
    LEAKS=$(docker run --rm --entrypoint sh "$BACKEND" -c \
        "ls -d /app/tests /app/scripts /app/keys /app/dist /app/uploads /app/.git /app/.env 2>/dev/null")
    if [ -z "$LEAKS" ]; then
        pass "no tests, scripts, keys, dist, uploads, .env or .git"
    else
        fail "development files present: $(echo "$LEAKS" | tr '\n' ' ')"
    fi

    # 3. The application itself must be there.
    if docker run --rm --entrypoint sh "$BACKEND" -c "test -f /app/app/main.py"; then
        pass "application code present"
    else
        fail "/app/app/main.py is missing — the image cannot start"
    fi

    # 4. Never root.
    UID_INSIDE=$(docker run --rm --entrypoint sh "$BACKEND" -c "id -u")
    if [ "$UID_INSIDE" != "0" ]; then
        pass "runs as uid ${UID_INSIDE} (not root)"
    else
        fail "runs as root"
    fi

    # 5. Healthcheck declared in the image.
    HC=$(docker image inspect -f '{{json .Config.Healthcheck}}' "$BACKEND")
    if [ "$HC" != "null" ]; then
        pass "healthcheck declared"
    else
        fail "no healthcheck"
    fi

    # 6. Size guard: the image should stay near 400 MB.
    SIZE_MB=$(docker image inspect -f '{{.Size}}' "$BACKEND" | awk '{print int($1/1024/1024)}')
    if [ "$SIZE_MB" -lt 500 ]; then
        pass "size ${SIZE_MB} MB"
    else
        fail "size ${SIZE_MB} MB is above the 500 MB budget"
    fi
fi

echo "==> Frontend image: ${FRONTEND}"
if check_image "$FRONTEND"; then
    LEAKS=$(docker run --rm --entrypoint sh "$FRONTEND" -c \
        "ls -d /app/.env /app/.git /app/tests /app/src 2>/dev/null")
    if [ -z "$LEAKS" ]; then
        pass "no source tree, .env or .git"
    else
        fail "unexpected paths: $(echo "$LEAKS" | tr '\n' ' ')"
    fi

    FRONT_KEY_GREP="grep -rlE '-----BEGIN [A-Z ]*PRIVATE KEY-----' /app --exclude=*.dll --exclude-dir=node_modules 2>/dev/null"
    if docker run --rm --entrypoint sh "$FRONTEND" -c "test -z \"\$($FRONT_KEY_GREP)\""; then
        pass "no private key material"
    else
        fail "private key material present: $(docker run --rm --entrypoint sh "$FRONTEND" -c "$FRONT_KEY_GREP" | tr '\n' ' ')"
    fi

    UID_INSIDE=$(docker run --rm --entrypoint sh "$FRONTEND" -c "id -u")
    [ "$UID_INSIDE" != "0" ] && pass "runs as uid ${UID_INSIDE} (not root)" || fail "runs as root"
fi

echo
if [ "$FAILED" -eq 0 ]; then
    echo "RESULT: the images are safe to ship."
    exit 0
fi
echo "RESULT: DO NOT SHIP — fix the failures above."
exit 1
