# Why the licence flow only worked inside the LAN

Evidence gathered from the repo (`licence-remote/particle1-2026-12-28`), the
U machine's live Caddy config and the public-tunnel experiment in
`EVIDENCE/kenya/`.

## 1. The authority names are `.test` names that only the LAN DNS answers

* `deploy/names.env:6-9` — `CC_HOST=www.control.zenova.test`,
  `CC_HOST_ALIAS=control.zenova.test`.
* `deploy/dnsmasq/zenova.conf.tmpl:9-12` — those names resolve to the LAN
  address only when the client uses U's dnsmasq (`deploy/control-center/docker-compose.yml`
  dnsmasq service) or a hosts entry.
* Outside the LAN the name does not resolve at all (`.test` is reserved,
  RFC 2606) → every school call is a transport failure → offline grace, then
  "cannot verify". This is the root cause the owner described.

## 2. The certificate for the front door is a ZENOVA local CA

* `deploy/caddy/Caddyfile.control-center:26` —
  `tls /etc/caddy/certs/cc-chain.pem /etc/caddy/certs/cc.key` (self-signed
  local CA). A client anywhere else cannot validate it; the school's httpx
  client rightly refuses (`CERTIFICATE_VERIFY_FAILED`, see `AGENTS.md`
  "self-signed HTTPS broke httpx verify").
* No trust-disabling flag is allowed, so the fix has to be a real public
  certificate — Cloudflare terminates TLS on the public name for us.

## 3. There is no public ingress at all

* `deploy/control-center/docker-compose.yml` publishes only the LAN front door
  (80/443) and the loopback ports; nothing is reachable from the internet.
* The home/office line may be behind CGNAT (`docs/DOMAIN_AND_ACCESS.md:32`),
  so port forwarding is not an option — an outbound tunnel is required.
* Previously the only "public" reference was a Render deployment default
  (`backend/app/config.py:76` `license_server_url = "https://superadmin.free.nf"`),
  which is not the authority this deployment actually runs.

## 4. Exposing the whole Control Center would be the wrong fix

* `deploy/caddy/Caddyfile.control-center` proxies `/api/*` to the CC backend
  and `/*` to the CC UI — that is the admin surface (schools, licences, team
  portals, cookie-auth login). It must never face the internet.
* The school only ever calls a handful of paths
  (`backend/app/services/license_authority_client.py:40-45` and
  `services/heartbeat_service.py:77`):
  `GET /api/v1/license/ping`, `POST /api/v1/license/school-verify`,
  `POST /api/v1/licenses/validate-public`, `POST /api/v1/heartbeat`.

## 5. The status page could not tell which authority answered

* `validate_license_at_startup` (`backend/app/services/license_crypto.py`,
  cloud-verified branch) returned `valid/features/message` only, and
  `LicenseStatusResponse` (`backend/app/schemas/license.py:139`) had no field
  for the authority URL or the check time. An operator could not see whether
  the LAN name or a public name was in use.
  Fixed: the cached status now carries `authority_url` + `checked_at`
  (`backend/tests/test_public_licence_authority.py`).

## 6. Control Center refused to boot on a clean DB

* `control-center/backend/app/database.py:42` `_ensure_staff_columns` used
  `text(...)` without importing it → `NameError` inside `init_db()` →
  every app startup crashed (found by the two `test_school_control_channel_e2e`
  tests in the backend suite). Fixed.

## What was NOT a cause

* No LAN address is embedded in the licence payload or derived from the
  request `Host` header: licensing modules contain no private-address literals
  (`grep` over `backend/app/licensing`, `license_service.py`,
  `heartbeat_service.py`, `license_crypto.py`, `activate.py`, `setup.py`
  returns nothing), and the Control Center's licence paths do not read
  `request.headers["host"]`.
* The ordered authority list with failover already exists:
  `backend/app/config.py:190-205` (`ZENOVA_AUTHORITY_URLS`) and
  `backend/app/services/license_authority_client.py:54-56`.
