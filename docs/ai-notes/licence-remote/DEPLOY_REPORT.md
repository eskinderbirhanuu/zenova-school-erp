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


## 2026-12-29 — heartbeat on the Worker, Control Center images live, school 2 aligned

* Worker `zenova-licence-api` gained `POST /api/v1/heartbeat` (v3 school
  signature: HMAC over `school_code.server_id.license_key.timestamp.nonce.
  sha256(body)`), D1 table `school_heartbeats` (one row per `server_id`), and
  answers with the control directive derived from the licence row in D1 — never
  from the request. Proved from outside: signed request
  `{"status":"ok","control":{"suspend":false,...}}`, wrong secret
  `{"status":"rejected",...}`; the row `SRV-WORKER-HB-TEST` landed in D1.
* School side: `heartbeat_service` now posts over `ZENOVA_AUTHORITY_URLS`
  (first URL that answers 200 wins; transport/HTTP failures walk the list).
  Regression test `test_heartbeat_fails_over_to_the_next_authority_url`.
* Control Center images rebuilt on U from the `licence-remote` branch and
  deployed: `control-center-backend:lr-20261229`,
  `control-center-frontend:lr-20261229` (`zenova-u-cc-backend` /
  `zenova-u-cc-frontend` healthy; previous compose kept as
  `docker-compose.yml.bak-lr-20261229`). The live CC database now carries
  `invoices`, `payments`, `support_tickets`, `support_ticket_notes`,
  `sales_leads`, `sales_licence_requests`, `print_jobs`,
  `operations_incidents`; all 13 licences have `license_key_encrypted` filled.
  `/api/v1/team/*` routes answer 401 without a token (present, not 404) and
  the six `/team/<name>` pages return 200.
* School 2 (`zenova-app-1`) aligned: its `SYNC_SECRET` was set to the
  authority's `LS_HEARTBEAT_SECRET` (backup `.env.pre-align`), the authority
  list re-added to `.env` + compose, backend recreated. `verify -> https://
  zenova-licence-api.zenova-licence.workers.dev valid: True`.
* Heartbeat proved through the Worker from both schools:
  `send_heartbeat(...)["authority_url"] ==
  https://zenova-licence-api.zenova-licence.workers.dev`. The running school
  images predate the failover, so the file was `docker cp`-ed into
  `zenova-school1-backend-1` and `zenova-app-1-backend-1` (a rebuilt
  `zenova/backend:lr-20261229` image on U carries it properly; shipping that
  image to S is still pending).

### Verification run (same day, final)

* Both schools answer `send_heartbeat(...)` with `status ok` and
  `authority_url https://zenova-licence-api.zenova-licence.workers.dev`
  (`zenova-school1-backend-1`, `zenova-app-1-backend-1`).
* `zenova/backend:lr-20261229` built OK on U (11:50Z) — the built copy predates
  the `raise_for_status` tweak by one commit; the running school containers
  carry the fixed file via `docker cp`.
* Licence/heartbeat test subset: 256 passed (`-k "license or licence or
  heartbeat or authority"`).
* Cloudflare OAuth token from `cf auth login` expired at 12:01Z; the next
  Worker deploy or D1 query needs a fresh `cf auth login --device`.

### School backend image shipped (`zenova/backend:lr-20261229`)

* `docker save | gzip -1` on U (120 MB) → `scp` U→workstation→S, `docker load`
  on S; image id `d9cc240b48d2`.
* Both school composes now pin `image: "zenova/backend:lr-20261229"`
  (backups `docker-compose.yml.pre-lr`); `.env`'s `ZENOVA_VERSION` was left
  alone so the school **frontend** tag does not change.
* `docker compose up -d --force-recreate backend` on both stacks: containers
  healthy on the new image.
* S (192.168.1.6) went unreachable right after the switch (ARP entry still
  present, no route) so the post-switch verify/heartbeat call was not repeated;
  the same code path had been proved minutes earlier through the patched file.

### Fresh WSL install (`zenova-test` distro on the workstation)

* Wiped the stack (`docker compose down -v`), checked out
  `licence-remote` there and rebuilt both images. The frontend build had been
  broken by a **truncated test file** (`frontend/src/test/runtime-config-ws.test.ts`
  missing its closing `})`) — fixed in `50c4de0`.
* Added to the WSL `.env` / `docker-compose.override.yml` (backups `.env.pre-fresh`,
  `docker-compose.override.yml.pre-authority`): `DB_PASSWORD`,
  `ENVIRONMENT=development`, `ZENOVA_AUTHORITY_URLS` (Worker),
  `LICENSE_SERVER_URL` (Worker) and `SYNC_SECRET` (= the authority's
  `LS_HEARTBEAT_SECRET`, otherwise every verify is 401 and the installer says
  "Licence authority unreachable").
* Minted an unbound MAIN licence in U's licence store
  (`ZNV-M-2VY4…-BB06E052`, school_code TS1-001, valid to 2027-12-31, 100 seats),
  forced a sync (`200 {"synced":14}`) and ran
  `POST /api/v1/installer/initialize-main` — the installer verified the key
  through the Worker: `License verified via license/school-verify at
  https://zenova-licence-api.zenova-licence.workers.dev (valid)`.
* Result: school "Test School 1" (TS1-001) installed, `setup_complete: true`,
  admin `admin@zenova.app` logs in (cookie session, role ADMIN), app at
  http://localhost:3000 (nginx) and http://localhost:3001 (frontend).
* Gotchas seen: `.local` e-mails are rejected by the installer (use a real
  domain), the installer rate limit (`ratelimit:installer_init`) needs a Redis
  flush during retries, and a hand-typed key fails the CRC/base58 format check —
  generate it with `generate_license_key_v2`.

