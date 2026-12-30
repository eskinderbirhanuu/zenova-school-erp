# ZENOVA licence API on Cloudflare Workers (prototype)

A Python Worker (FastAPI) that gives the licence authority a public HTTPS host
without owning a domain:

    https://zenova-licence-api.zenova-licence.workers.dev

Deployed 2026-12-29 from machine U (Linux) — `pywrangler deploy` needs a Linux
host; on Windows the pyodide interpreter it uses crashes.

    uv run pywrangler deploy

Live contract (verified 2026-12-29):

* `GET /api/v1/license/ping` -> ok
* `POST /api/v1/license/school-verify` -> the same signed contract the
  license-server serves (HMAC-SHA256 with HEARTBEAT_SECRET), answered from a
  D1 table `licences`.
* `POST /api/v1/licence-sync` -> upsert licence rows (header `X-Sync-Secret`),
  called by `~/sync_licences_to_worker.py` on U.

D1 database: `zenova-licence` (binding `DB`), secrets `HEARTBEAT_SECRET`
(copied from `LS_HEARTBEAT_SECRET` on U) and `SYNC_SECRET`.

Signed verify tested end to end: `{"valid":true,"license_type":"main",
"status":"active","valid_until":"2027-12-31 23:59:59.000000","max_users":50,
"plan":"standard","features":{...},"school_code":"HS1-001",
"school_name":"High School 1","message":"License is valid"}`.

Not done yet: automatic push of licence changes to D1 (run the sync script
after issuing/suspending/revoking), and school-side cutover to this URL.
