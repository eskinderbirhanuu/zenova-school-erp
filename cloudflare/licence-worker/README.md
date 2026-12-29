# ZENOVA licence API on Cloudflare Workers (prototype)

A Python Worker (FastAPI) that gives the licence authority a public HTTPS host
without owning a domain:

    https://zenova-licence-api.zenova-licence.workers.dev

Deployed 2026-12-29 from machine U (Linux) — `pywrangler deploy` needs a Linux
host; on Windows the pyodide interpreter it uses crashes.

    uv run pywrangler deploy

Status: ping only (`GET /api/v1/license/ping`). The real contract
(`POST /api/v1/license/school-verify` with the HMAC + key lookup) still lives
in `license-server/` on U; moving it here means porting its SQLite store to D1.
