# DEPLOY_REPORT — licence-remote (particle1)

Status: **no production deploy was performed in this session.**

What is running on U because of this session:

* container `zenova-u-licence-public` (caddy:2-alpine) on
  `zenova-u_default`, bound to `127.0.0.1:8088` only, config =
  `deploy/caddy/Caddyfile.public` (copied to `~/zenova-deploy/caddy/`).
* `~/bin/cloudflared 2026.12.2` (binary only, no service installed).
* A **temporary** quick tunnel (`trycloudflare.com`, stopped after the test).

Nothing on U or S was rebuilt, restarted, migrated or replaced. The repo
compose (`deploy/control-center/docker-compose.yml`) gained the same
`licence-public` service and an optional `cloudflared` profile for a later
clean deploy.

Verified (see `EVIDENCE/kenya/public-tunnel-test.txt`):

| check | result |
|---|---|
| `GET https://<quick>/api/v1/license/ping` | `{"status":"ok"}` |
| `GET https://<quick>/api/v1/admin/schools` | 404 |
| `GET https://<quick>/` (CC UI) | 404 |
| `POST /api/v1/license/school-verify` unsigned | 401 "School token or X-HMAC-Signature required" |
| security headers | HSTS, nosniff, X-Frame-Options present |

Not verified yet: a real school activating over a **named** public hostname
(needs the owner's domain — MUST_DO_BY_OWNER.md), CC rebuild with the Phase 2
changes, and anything on S.


## 2026-12-29 — named Cloudflare Tunnel is live on U

* `cf` CLI installed and authenticated; Cloudflare Tunnel **zenova-licence**
  created (id `afb86a8d-5b10-403f-a4af-7dea301f9c34`, remotely managed).
* Token stored on U at `/home/john/.cloudflared-zenova-token` (mode 600) and
  the connector runs as the systemd unit `zenova-licence-tunnel` (active,
  4 healthy connections to the Cloudflare edge).
* Remote ingress for the tunnel is a catch-all -> `http://localhost:8088`,
  which is the allow-listed licence front door (`Caddyfile.public`), so the
  tunnel can never reach the Control Center UI, team portals or the licence
  admin API.
* **Still missing: a domain.** The Cloudflare account holds no zone, so no
  `control.<domain>` hostname route exists yet. Add a domain to Cloudflare,
  then `cf tunnels route dns` / a dashboard hostname and the public licence
  URL is live.


## 2026-12-29 — licence verification on Cloudflare Workers (D1) + auto-sync

* Worker `zenova-licence-api` (Python/FastAPI) live at
  `https://zenova-licence-api.zenova-licence.workers.dev` (free `workers.dev`
  hostname, no domain needed).
* `POST /api/v1/license/school-verify` mirrors the license-server contract:
  HMAC-SHA256 over `timestamp|server_id|canonical body` with the shared
  HEARTBEAT_SECRET, D1 lookup, school binding, status/expiry, pinned
  fingerprint.
* D1 `zenova-licence` (binding `DB`), table `licences`; 13 licences synced from
  the licence server on U via `POST /api/v1/licence-sync` (`X-Sync-Secret`).
* U runs `zenova-licence-sync.timer` every 5 minutes
  (`/home/john/sync_licences_to_worker.py`) so licence changes reach D1 on
  their own.
* Verified end to end with a signed request: `valid:true`, plan/seats/expiry/
  features returned for HS1-001. Unsigned requests get 401.
* NOT done: the school servers still point at the LAN authority. Switching
  them (`ZENOVA_AUTHORITY_URLS=https://zenova-licence-api.zenova-licence.workers.dev,…`)
  needs a check that each school's pinned machine fingerprint matches the D1
  row, otherwise the Worker would answer `valid:false` and lock features.


## 2026-12-29 — school 1 switched to the public Worker

* On S, `~/zenova-1.1.0/.env` now starts `ZENOVA_AUTHORITY_URLS` with
  `https://zenova-licence-api.zenova-licence.workers.dev`, LAN names kept as
  fallback; the previous .env is saved as `.env.pre-worker-*`.
* `docker compose up -d --force-recreate backend` recreated
  `zenova-school1-backend-1`; its licence check log then read:
  `License verified via license/school-verify at
  https://zenova-licence-api.zenova-licence.workers.dev (valid)` and
  `DB license check: License is valid (cloud verified)`.
* School 2 (`zenova-app-1`): tried and reverted. Its requests to the Worker
  got 401 "X-HMAC-Signature required" — its `SYNC_SECRET` differs from the
  license server's `LS_HEARTBEAT_SECRET`, so it stays on the LAN authority
  until the two secrets are aligned (then the same env change applies).
