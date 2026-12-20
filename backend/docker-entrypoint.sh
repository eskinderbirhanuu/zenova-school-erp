#!/bin/sh
set -e

echo "[ZENOVA] Starting entrypoint (env=${ENVIRONMENT:-development})..."

# Private/LAN authority certificates. The school's own certificate chain
# (ssl/fullchain.pem, mounted at ZENOVA_EXTRA_CA_FILE) carries the local root CA
# (e.g. ZENOVA Local Root CA). Append it to the public CA bundle and point the
# HTTP clients at the combined file, so the Control Center / licence authority
# is verified over HTTPS with no verification disabled. A public certificate
# chain adds no extra anchors and is harmless. Best effort: never blocks boot.
if [ -n "${ZENOVA_EXTRA_CA_FILE:-}" ] && [ -r "${ZENOVA_EXTRA_CA_FILE}" ]; then
    if python - "${ZENOVA_EXTRA_CA_FILE}" <<'PY'
import sys

try:
    import certifi

    out = "/tmp/zenova-ca-bundle.pem"
    with open(out, "wb") as target:
        target.write(open(certifi.where(), "rb").read())
        target.write(b"\n")
        target.write(open(sys.argv[1], "rb").read())
except Exception as exc:  # pragma: no cover - best effort, never block boot
    sys.stderr.write(f"[ZENOVA] CA bundle not built: {exc}\n")
    sys.exit(1)
PY
    then
        SSL_CERT_FILE=/tmp/zenova-ca-bundle.pem
        REQUESTS_CA_BUNDLE=/tmp/zenova-ca-bundle.pem
        export SSL_CERT_FILE REQUESTS_CA_BUNDLE
        echo "[ZENOVA] Trusting extra CA chain: ${ZENOVA_EXTRA_CA_FILE}"
    fi
fi

echo "[ZENOVA] Running database migrations..."
alembic upgrade head

echo "[ZENOVA] Starting uvicorn server..."
exec uvicorn app.main:app \
    --host 0.0.0.0 \
    --port "${PORT:-8000}" \
    --workers "${UVICORN_WORKERS:-1}" \
    --proxy-headers \
    --forwarded-allow-ips="${FORWARDED_ALLOW_IPS:-127.0.0.1}"
