# Licence flow — from Control Center school to accepted school licence

Truth taken from the code on branch `feature/two-machine-license-test`
(2026-12-18); P1 licence fixes on `feature/round3-real-school` are in §7
(updated 2026-12-26). No secret values are shown.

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


---

## 6. Verified on the real pair on 2026-12-25 (PROVE IT)

Real U (Control Center + licence server) and real S (throwaway school `PI-TEST-2026-12-25`,
code `PI-20261225`, separate compose project `zenova-pi-test`, ports 8081/8444). Every line
below comes from the run recorded in `docs/PROVE_IT_REPORT.md` and
`tmp/prove-it/2026-12-25/matrix/results-*.md`.

**Holds**
- Issue: `standard` plan licence created through the Control Center, key format `ZNV-M-…`.
  Features `{id_card:false, import:true, nfc:false, qr:true}`.
- Activate on a fresh school through the browser: real key accepted, wrong/other-school/tampered
  key refused; admin created; "School Server Activated!"; heartbeat visible in the Control Center.
- Heartbeat: school → `POST {CC}/api/v1/public/schools/heartbeat`; the Control Center stores
  `customers.last_seen_at` + a `heartbeats` row; the school applies the `control` block.
- Feature gate: NFC refused with 403 `"Your licence plan does not include nfc. Contact ZENOVA to
  upgrade."`. After enabling NFC in the Control Center, the next heartbeat delivered
  `restrict_nfc=false` and the NFC endpoint stopped answering 403. Turning NFC off again brought
  the 403 back after the next heartbeat.
- Suspend → heartbeat `control.suspend=true` + message `"License suspended — contact ZENOVA"`;
  school `validate_license_at_startup` → `valid=false`, message `"License suspended — contact ZENOVA"`.
  Resume → `valid=true`. Data kept (student count unchanged).
- Renew → Control Center expiry `2028-06-30T23:59:59`; school `valid=true` again.
- Expiry → after `valid_until` passed: heartbeat message `"License expired — contact ZENOVA"`,
  school `valid=false`; renewing to a future date restored `valid=true`.
- Revoke → `valid=false`, `"License revoked — contact ZENOVA"`; `/licenses/validate-public` for the
  revoked key → `valid=false` `"License is deactivated"`; licence server `reactivate` refuses a
  revoked key (`"License has been revoked and cannot be reactivated"`).
- Wrong key → `"License key not found"`; other school's code → `"License does not belong to this
  school"`; tampered key → `"License key not found"`; different machine fingerprint →
  `"Hardware fingerprint mismatch"`.
- School backend logs (41 710 bytes) did not contain the licence key or the admin password.

**Corrections / findings from the first run (2026-12-25; P1 items were fixed on 2026-12-26 — see §7)**
- **No general view-only lock** (found 2026-12-25, fixed 2026-12-26 in `8f422c3`): suspend / revoke /
  expiry stopped only the feature-gated endpoints (`nfc`, `qr`, `import`, `id_card`); after revoke
  `POST /api/v1/students` still returned **201**. §7 shows the fix (403 for all non-GET school writes;
  `/api/v1/auth/` and `/api/v1/licenses/` stay exempt).
- `GET /api/v1/licenses/status/current` returned the school's **raw licence key** in `key` and the
  stale local row (`status: active`, `is_expired: false`) after revoke (found 2026-12-25, fixed
  2026-12-26 in `006bb74`, §7). It now returns no `key`, adds `valid`/`message`, and derives `status`
  from the live cached licence state.
- Control Center audit log detail for `school.create_with_license` stored the licence key
  (`… license_key=ZNV-…`), visible through `GET /api/v1/licenses/audit` (found 2026-12-25, fixed
  2026-12-26 in `c064ab4`, §7: redacted on write and masked on read).
- Control Center login is rate-limited per IP (observed `429 Rate limit exceeded. Try again in
  300s.` after several role logins in a row).
- Renewal updates the authority and Control Center; the school's local `licenses` row kept its
  original `valid_until` (validity itself follows the authority).
- `install.sh` writes `ssl/fullchain.pem` mode 600, so the non-root backend container cannot read
  the appended ZENOVA root CA; the test stack needed `chmod 644` on `ssl/fullchain.pem`.
- The school heartbeat also posts to a legacy `POST {CC}/api/v1/heartbeat` which answers 404
  ("Circuit breaker 'heartbeat' call failed … 404") — log noise only; the real heartbeat works.

**Not verified live**
- Offline grace when the Control Center and licence server are unreachable: the code path exists
  (`license_crypto.py`, `ENVIRONMENT_GRACE_DAYS`: bare metal `OFFLINE_GRACE_DAYS`, VM 30, Docker 15,
  unknown 7 days) but was not exercised on a valid licence in this run (the throwaway licence was
  revoked at the end of the matrix and revocation is permanent).

## 7. P1 licence fixes verified on 2026-12-26

The four P1 findings from §6 were fixed on branch `feature/round3-real-school` and re-verified on a
fresh throwaway school (`PI-FIX-2026-12-25`, code `PI-FIX-20261225`, customer 9, licence 9) with a
fresh stack on S. The pre-fix evidence is kept in `tmp/prove-it/2026-12-25/matrix-before-fix/`; the
new evidence is `tmp/prove-it/2026-12-25/matrix/results-*.md|json`.

| Commit | Fix | Evidence |
|---|---|---|
| `8f422c3` | `get_current_user` calls `_enforce_licence_write_lock()`; all non-GET school APIs return 403 `View only mode: changes are disabled ({reason})` when the live licence is suspended / revoked / expired / invalid. `/api/v1/auth/` and `/api/v1/licenses/` are exempt (login/logout, credential recovery, replacement licence). | 5d (suspend), 6d2 (expiry), p5 (revoke) → 403; reads p6 → 200. |
| `006bb74` | `GET /api/v1/licenses/status/current` drops `key`; adds `valid` and `message`; `status` follows the live cached licence state (revoked / suspended / expired / invalid). | 3c/p3: no `key`; p2b after revoke: `status=revoked, valid=false, "License revoked — contact ZENOVA"`. |
| `c064ab4` | Control Center masks keys: `LicenseMaskedResponse` + `mask_license_key()` on list/get/patch/activate/suspend/revoke/renew (e.g. `ZNV-…9770`); frontend pages mask keys; audit `record_audit()` and `GET /licenses/audit` apply `redact_license_keys()` (old rows masked on read; DB rows not scrubbed). Full keys still appear only in issue responses: `POST /licenses`, `POST /licenses/generate-key`, and the top-level `license_key` of the one-time `POST /customers/school-with-license` handover (nested licence key is masked). | 8b PASS; 8c `RAWKEY_MATCHES=0` across 200 events (old rows included); 8d/8e masked list/detail; cleanup-p1 c4. |

Re-run results: `setup-roles` 11/11, `matrix` 43/43, `post` 7/7, `cleanup-p1` 4/4. The matrix script
now also checks expired writes (6d2), audit raw-key absence (8c), CC list/detail masking (8d/8e) and
post-revoke live status (p2b); check 1c calls `/health/services` with the admin token after login.
Fresh stack on S was removed (`docker compose down -v`, `~/zenova-pi-test` deleted); customer 9 is
inactive and licence 9 stays revoked (no licence DELETE API). Control Center admin credentials were
re-enrolled through the CLI on 2026-12-26; the new credentials are only in untracked
`tmp/prove-it/cc_admin_creds.json`.
