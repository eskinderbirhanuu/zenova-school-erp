# Licence flow — from Control Center school to accepted school licence

Truth taken from the code on branch `feature/two-machine-license-test`
(2026-12-18). No secret values are shown.

## 1. Create the school and licence in the Control Center

1. Admin logs in: `POST {CC}/api/v1/auth/login` with the CC admin email and password
   from the Control Center environment. Reply carries an access token (Bearer).
2. School creation: `POST {CC}/api/v1/customers` with the school name, domain,
   email, `school_code`, optional branding.
   One-call path: `POST {CC}/api/v1/customers/school-with-license` (creates both rows).
3. Licence issuance: `POST {CC}/api/v1/licenses/generate-key` with
   `customer_id`, `license_type` (`main`/`branch`/`trial`), `plan`, `seats`,
   `expires_at`.
   - The Control Center logs in to the licence server admin API
     (`POST {LICENSE_SERVER_URL}/api/v1/auth/login`), then calls
     `POST /api/v1/license/generate` with `school_id`, `school_code`, `school_name`,
     `license_type`, `valid_until`, `max_users`, `max_branches`.
   - The licence server stores a `school_licenses` row (ACTIVE, or EXPIRED if the
     expiry is not after issue time) and returns the key
     `ZNV-{M|B|O|T}-{base58}-{CRC32}` (V2). Legacy `ZNV-XXXX-XXXX-XXXX-XXXX` and
     `SAL-...` formats are accepted only by the school's local parser; the CC/authority
     issues V2.
   - The Control Center stores a local `licenses` row (ACTIVE, `is_active=true`).

## 2. Install and activate the school on Machine W

1. Customer runs `school-erp/install.sh` with
   `ZENOVA_LICENSE_SERVER=http://<CC-host>:8001`, `ZENOVA_LICENSE_KEY=ZNV-...`,
   `SCHOOL_ID=<school_code>`, `PUBLIC_HOST=<W LAN IP>`.
   `install.sh` writes `.env` (generated secrets, `COMPOSE_PROJECT_NAME=zenova`),
   creates a self-signed TLS certificate, starts the compose stack and waits for
   `/api/v1/health/live`.
2. Installer status: `GET /api/v1/installer/status` → `setup_complete=false`.
3. Licence check: `POST /api/v1/installer/verify-license`
   `{"license_key": "...", "school_code": "TS1-001"}`.
   - The school reads `ZENOVA_LICENSE_SERVER` as `LICENSE_SERVER_URL`.
   - If the URL contains `localhost`/`127.0.0.1`, remote verify is skipped; otherwise
     `verify_license_remote` posts to the authority (Control Center
     `POST /api/v1/licenses/validate-public`) with the key, school code and
     machine fingerprint.
   - The Control Center validates the local row, then calls
     `POST {LICENSE_SERVER_URL}/api/v1/license/verify` (admin token, `school_code`
     from the customer row). The licence server checks key existence, school binding,
     status, expiry, and fingerprint; it pins `machine_fingerprint` on the first
     valid call and rejects a different one later.
   - Reply: `{valid, license_type, status, valid_until, max_users, school_name, school_code, message}`.
   - The school also sends no machine fingerprint on `verify-license` (the field is
     `mechanically optional`); binding happens on the first runtime validation.
4. Initialise: `POST /api/v1/installer/initialize-main` (rate limit 3/hour) with the
   licence key, school code, admin email/password, fingerprint.
   `_provision_from_authority` calls the authority again, creates the local `schools`
   and `licenses` rows, writes `/data/server_id.json` (server id, school id, school
   code) and the admin account. The Control Center URL is saved to
   `/data/control_center.json` for later heartbeats.
5. Login: `POST /api/v1/auth/login` on the school; the school sets session/CSRF cookies.

## 3. Runtime validation and licence cache

- Startup/runtime validation (`validate_license_at_startup`, `license_crypto.py`):
  - Local licence facts (key, expiry, seats) are stored at activation.
  - Cloud check asks the authority with the stable environment fingerprint
    (`get_environment_fingerprint`: Docker machine-id, VM machine-id+disk serial).
  - `last_online_validation` is a high-water mark: if the clock is more than 24 h
    behind it, the licence is refused with the clock message.
  - Fingerprint change on the local identity locks the licence and files a device
    change request (clone policy: blocked with a message; no automatic extra node).
  - Status cache in Redis `license:status` has a TTL up to 1800 s; `force_verify`
    clears it and suspend sets a short-lived lock.
- Grace when the authority is unreachable:
  - Environment detection: bare metal 45 days, VM 30 days, Docker 15 days,
    unknown 7 days.
  - Inside grace: valid with an "offline grace" message. Past grace: invalid/view-only.

## 4. Heartbeat and remote control

- School heartbeat interval: `HEARTBEAT_INTERVAL_HOURS = 1` (code and scheduler).
  Docs that say 6 h are stale.
- `control_center_service.report_to_control_center` posts
  `POST {CC}/api/v1/public/schools/heartbeat`
  `{school_code, domain, version, server_id, db_status, redis_status}` (no secret;
  Control Center rate-limits 60 per 5 min per IP). Repeats within 60 s are skipped
  unless `force=True`.
- Control Center reply: `{found: true, is_active, license_status, control: {suspend, force_verify, message}}`.
  `suspend` is true when the school is deactivated or the licence state is
  `suspended`, `revoked` or `expired`.
- The school applies the reply with `apply_remote_control` (durable
  `server_identities.remote_suspend` flag + Redis lock) and releases it when a later
  reply says `suspend=false` (resume).
- Suspend/activate/revoke/renew in the Control Center propagate to the licence server
  (best effort, audit records failure). Resume calls licence server
  `POST /api/v1/license/reactivate`.
- Expiry: once `valid_until` passes, the authority says expired and the Control Center
  heartbeat sets `suspend=true`; the school goes view-only. Renewal on the authority
  and Control Center plus a refresh restores it.
- The licence server's own `POST /api/v1/heartbeat` uses HMAC
  `X-HMAC-Signature` with `HEARTBEAT_SECRET` (same as school `SYNC_SECRET`): current
  scheme is HMAC-SHA256 over `timestamp|server_id|canonical_json(body)` with
  `X-Timestamp`/`X-Server-ID`; legacy school_code-only HMAC is still accepted (marked
  deprecated in logs). This path is used only if a school points directly at the
  licence server.

## 5. Security boundary

- School images hold only public verification material; the RSA private key and
  licence-server admin credentials exist only on Machine U (Control Center env /
  licence server env). Verified: rebuilt `zenova/backend:1.0.0` has no `/app/keys`.
- Control Center admin API requires Bearer login; production enforces strong
  `SECRET_KEY`, admin password and licence-server admin password.
