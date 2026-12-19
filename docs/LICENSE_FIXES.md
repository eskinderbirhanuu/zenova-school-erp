# Licence fixes — root causes and repairs

Every entry was found by running the real system (Control Center + a school
server), not by reading code. Each one names the symptom the customer sees.

## 1. A school installed from the Control Center could never be controlled by it

**Symptom.** Create a school in the Control Center, install the school with the
key, press **Suspend** in the Control Center: nothing happens. The school keeps
working. The Control Center cannot see the school in the fleet view.

**Root cause.** Two separate breaks in the same chain:

1. The school had no `CONTROL_CENTER_URL`. A school installed from the Control
   Center is only given a licence key; nobody sets that variable by hand.
   `report_to_control_center()` returned `None` immediately, so no heartbeat left
   the school.
2. Even with the URL set, the school server identity file stores the school
   **UUID**, while the Control Center indexes schools by **school code**
   (`TSR-001`). The payload therefore had no `school_code`, and the report was
   skipped with *"this server has no school code yet"*.

**Fix.**
- `installer.initialize-main`: when the key is provisioned from the authority,
  the authority's URL is saved once as the Control Center URL
  (`/data/control_center.json`, beside `server_id.json`). The environment
  variable still wins when it is set.
- `control_center_service.report_to_control_center`: when the identity has no
  school code, the code is read from the local `schools` row.

**Files.** `backend/app/services/control_center_service.py`,
`backend/app/api/v1/endpoints/installer.py`
**Tests.** `backend/tests/test_control_center_url_memory.py`,
`backend/tests/test_heartbeat_payload.py` (7 tests).

## 2. Suspend and reactivate did not reach the school

**Symptom.** Suspend in the Control Center → the school never locks. Reactivate
→ the school stays locked.

**Root cause.** The Control Center's public heartbeat reply carried the licence
status but no instruction, and the school did not act on it. The school only
applied `control` directives from the licence-server heartbeat, which a school
installed this way never receives.

**Fix.** The Control Center adds a `control` block to the reply
(`suspend`, `force_verify`, `message`), derived from the licence status and the
school's active flag. The school applies it with the same `apply_remote_control()`
the licence heartbeat uses, which writes the durable, fail-closed
`server_identities.remote_suspend` flag and the Redis lock.

**Files.** `control-center/backend/app/api/v1/endpoints/partners.py`,
`backend/app/services/control_center_service.py`

## 3. A suspended licence could not be reactivated at the authority

**Symptom.** Suspended by mistake → press **Activate** in the Control Center →
the Control Center says *active*, the school says *"License has been suspended"*.
The school stays locked out.

**Root cause.** `suspend` and `revoke` were propagated to the licence server;
`activate` only changed the Control Center's own row. There was also no
reactivate route on the licence server at all — suspension was a one-way door.

**Fix.** New `POST /api/v1/license/reactivate` (admin) on the licence server:
reverses a suspension, refuses a revoked licence, and refuses an expired one
(renew instead). The Control Center's activate endpoint calls it and records a
propagation failure in the audit row, exactly as suspend/revoke do.

**Files.** `license-server/app/api/v1/endpoints/licenses.py`,
`license-server/app/services/license_service.py`,
`control-center/backend/app/services/license_server_service.py`,
`control-center/backend/app/api/v1/endpoints/licenses.py`
**Tests.** `license-server/tests/test_reactivate.py` (4 tests).

## 4. The licence status endpoint returned 500 for a valid licence

**Symptom.** A correctly licensed school opens the licence page and gets a server
error.

**Root cause.** A licence issued by the Control Center has a naive `valid_until`
(`2027-12-31T00:00:00`). The endpoint subtracted an aware `now` from it:
*"can't subtract offset-naive and offset-aware datetimes"*.

**Fix.** Normalise to UTC before subtracting. The value is compared, never
stored, so no migration is needed.

**Files.** `backend/app/api/v1/endpoints/licenses.py`

## 6. An expired licence could never be renewed

**Symptom.** The licence expires. The school correctly goes view-only. The
operator renews it in the Control Center. The school stays view-only for ever,
with *"No active license found"*.

**Root cause.** Two separate breaks:

1. The startup validator looked only for a row with status `ACTIVE`. Once the
   row had marked itself `EXPIRED`, nothing ever read it again, so a renewal at
   the authority had no way in.
2. The school stores the licence facts it was given at install time and never
   asked the authority again. The renewal only changed the Control Center and
   licence-server rows, so the school kept the old expiry.

**Fix.** `validate_license_at_startup` now falls back to the most recent
`EXPIRED` row and calls `refresh_license_from_authority()`, which asks the
authority once, adopts a later expiry (and new seat count), sets the row back to
`ACTIVE` and audits `LICENSE_REFRESHED`. Suspended and revoked rows are not
refreshed — those are remote-control decisions. The same refresh runs when the
local date has passed, so a renewal also works before the next restart.

**Files.** `backend/app/services/license_crypto.py`
**Tests.** `backend/tests/test_license_scenarios.py` (renewal, expired row).

## 7. A correctly licensed school was rejected after every reboot

**Symptom.** The school works. Restart the server (or the container). The
licence server answers *"Hardware fingerprint mismatch"* and the school drops to
view-only.

**Root cause.** The school *stored* the environment fingerprint (for Docker: the
machine id) but *sent* the full 8-component hash, which includes hostname, OS
build and boot id — all of which change on a restart. The authority pinned the
value from the first call, so the next call after a restart never matched. The
stored and the sent value were different from the very first call.

**Fix.** The school now sends `get_environment_fingerprint()` — the same value
that binding stores. Docker uses the machine id, a VM uses the machine id and
disk serial. If an older authority still holds the old 8-component value, one
fallback call is made with it so an upgrade does not lock a working school out;
the stable value is pinned from the next success onward.

**Files.** `backend/app/services/license_crypto.py`

**Upgrade step.** Clear the bound fingerprint once for licences issued before
this fix (`machine_fingerprint = NULL` on the licence server); the next verify
pins the stable value. Without it the fallback covers you until the next reboot.

## 8. The clock could extend a licence

**Symptom.** An expired licence works again when the machine date is set back.

**Root cause.** Expiry was compared with `datetime.now()` only.

**Fix.** `last_online_validation` is a high-water mark of real time (written on
every successful authority check). If `now` is more than 24 hours behind it, the
licence is refused with *"System clock is behind the last licence check"* and an
`CLOCK_ROLLBACK` audit row. Small drifts from NTP stay inside the window.

**Files.** `backend/app/services/license_crypto.py`

## 9. The seat count was never enforced

**Symptom.** A 50-seat licence could create thousands of staff and teacher
accounts.

**Root cause.** `licenses.max_users` was stored and displayed but no code read
it.

**Fix.** `app/services/seat_limit.py` counts active, non-deleted accounts for
the school and compares them with the licence. `create_staff` and
`create_teacher` call it before writing the row and answer `409` with
*"Seat limit reached: N of M accounts are in use"*. A licence without a seat
count stays unlimited, so older keys keep working.

**Files.** `backend/app/services/seat_limit.py`,
`backend/app/services/staff_service.py`, `backend/app/services/teacher_service.py`
**Tests.** `backend/tests/test_license_scenarios.py` (`TestSeatLimit`).

## 10. Scanning an unknown NFC card returned 500

**Symptom.** The card reader sends an unregistered card. The screen shows a
server error instead of "card not found".

**Root cause.** `nfc_service.validate_nfc` returns only `{valid, message}` for an
unknown, inactive or expired card, but `NFCValidateResponse` required
`reference_type`, `reference_id` and `status`, so building the response raised a
Pydantic `ValidationError`.

**Fix.** The three fields default to `None`.

**Files.** `backend/app/schemas/nfc.py`

## 11. Test-stack note (not a product bug)

On a throwaway stack served over plain HTTP, the `Secure` cookies are dropped by
every HTTP client, so the browser flow fails with *"Invalid or missing CSRF
token"*. The test stack sets `ENVIRONMENT=development` and `COOKIE_SECURE=false`.
Production keeps `Secure` on (`config.py` forces it when `ENVIRONMENT=production`).

## 12. Heartbeat suspend message showed a Python module instead of the licence state

**Symptom.** When a school's licence was suspended/expired, the Control Center's
heartbeat reply carried `"message": "License <module 'fastapi.status' ...> — contact ZENOVA"`
(the control directive itself was correct).

**Root cause.** `partners.py` imported `status` from `fastapi` and the reply used
`f"License {status} ..."` instead of the `licence_state` local variable.

**Fix.** Use `licence_state` in the message.
**Files.** `control-center/backend/app/api/v1/endpoints/partners.py`
**Tests.** `control-center/backend/tests/test_public_school_heartbeat.py`
(asserts the suspended reply message contains "suspended" and not "module"; 15 passed).

## 13. Control Center image would not build from a fresh clone

**Symptom.** `docker build ./control-center/frontend` failed with
`failed to calculate checksum ... "/app/public": not found`.

**Root cause.** The runtime stage copies `/app/public`, but `public/` is empty and git
does not track empty directories, so a fresh clone has no `public/` directory.

**Fix.** `RUN mkdir -p public` in the builder stage before `npm run build`.
**Files.** `control-center/frontend/Dockerfile`

## 14. Internal images baked local files and tests (no `.dockerignore`)

**Symptom.** `license-server/` and `control-center/backend/` had no `.dockerignore`;
`COPY . .` would copy local SQLite databases, `.env`, `tests/` and caches into the
image. The Control Center backend also failed to start from a `main` build because
`email-validator` was missing there (present on the feature branch, which adds
`email-validator` and `pydantic[email]`).

**Fix.** Added `.dockerignore` to `license-server/` and `control-center/backend/`.
Deploy the feature branch for the dependency fix.
**Files.** `license-server/.dockerignore`, `control-center/backend/.dockerignore`

## 15. Customer backend image contained the licence signing private key

**Symptom.** `docker run zenova/backend:1.0.0 ls /app/keys` showed
`license_private.pem` and `license_public.pem`.

**Root cause.** The prebuilt image predated the `backend/.dockerignore` that excludes
`keys/` and `*.pem`; building from the current tree excludes them.

**Fix.** Rebuilt `zenova/backend:1.0.0` with the current `.dockerignore`; verified
`/app/keys` is absent and `/app/app/licensing/coreval.so` loads
(`has_c_extension() == True`).

## 16. Windows `coreval.pyd` would not load and its builder crashed on Windows

**Symptom.** Native Windows `.venv312` (Python 3.12) logged
`ImportError: DLL load failed while importing coreval` and fell back to pure Python;
`scripts/build-coreval.py` crashed with `TypeError: argument should be a str or an
os.PathLike object ..., not 'NoneType'`.

**Root cause.** (1) The committed `coreval.pyd` was compiled against `python314.dll`,
not the Python 3.12 runtime. (2) `sysconfig.get_config_var("LIBDIR")` is `None` on
Windows, so the builder could not find `python312.lib` (it lives in `<base_prefix>/libs`).
**Fix.** Fallback `_PYTHON_LIBDIR = sysconfig.get_config_var("LIBDIR") or base_prefix/libs`
in `backend/scripts/build-coreval.py`; rebuilt `coreval.pyd` with the Python 3.12 venv.
**Verified.** `has_c_extension()` is `True` on native Windows Python 3.12 and in the
Linux `zenova/backend:1.0.0` container.
**Files.** `backend/scripts/build-coreval.py` (binary `coreval.pyd` is local/untracked).

## 17. A school pointed at the Control Center never cloud-verified or bound its machine

**Symptom.** School installed with a key from the Control Center showed "License
valid offline" instead of "cloud verified"; the machine fingerprint was never
pinned, and licence changes did not reach the school.

**Root cause.** `ping_license_authority()` probed only `/api/v1/license/ping`.
The standalone licence server and org servers answer that path; the Control
Center answers `/api/v1/health/live` and returns 404 to the ping. The school
treated the authority as down and silently ran on the offline grace period, so
`validate-public` was never called.

**Fix.** A 404 on the ping falls back to `/api/v1/health/live`.
**Files.** `backend/app/services/license_authority_client.py`
**Tests.** `backend/tests/test_license_authority_client.py`.

## 18. Runtime cloud verify was rejected with "License does not belong to this school"

**Symptom.** Installer verify passed, but every runtime verification after
startup failed the school check, so the school fell back to offline grace.

**Root cause.** The runtime `_verify_cloud_license` / `refresh_license_from_authority`
calls sent no `school_code`/`school_id`, while `validate-public` requires the
school identifier. The school row stores a UUID, not the code.

**Fix.** `_resolve_school_code()` reads the code from the server identity, then
the `schools` row (by `school_id`), then `settings.school_id`; the verify and
refresh calls pass it as both `school_code` and `school_id`.
**Files.** `backend/app/services/license_crypto.py`
**Tests.** `backend/tests/test_cloud_verify_school_code.py`.

## 19. Hourly heartbeat crashed and never applied Control Center suspend/resume

**Symptom.** After startup, the Control Center never got periodic heartbeats;
suspend and resume did nothing until the school restarted.

**Root cause.** (1) `send_heartbeat` read `identity.school_code`,
`identity.current_license_key`, `identity.last_heartbeat` and
`last_heartbeat_error`, none of which exist on `ServerIdentity`; every call
raised `AttributeError`. (2) The school posts to `/api/v1/heartbeat`, which the
Control Center does not have (404); its control channel is
`POST /api/v1/public/schools/heartbeat` (fix #2).

**Fix.** Resolve the school code from `School.code` by `identity.school_id`
(fallbacks: `settings.school_id`, `server_id`) and the key from the latest
`License` row; use `last_seen`; map `ServerIdentity.last_heartbeat_error`
(column already exists in migration `g7h8i9j0k1l2`). On a 404 from
`/api/v1/heartbeat`, fall back to `report_to_control_center()` and return the
Control Center directive.
**Files.** `backend/app/services/heartbeat_service.py`,
`backend/app/models/server.py`
**Tests.** `backend/tests/test_heartbeat_service_control_center.py`.

## 20. A second school on one host took over the first school's stack

**Symptom.** Installing School 2 on W would share compose project `zenova` and
recreate/attach to School 1's containers and volumes.

**Root cause.** `school-erp/install.sh` wrote a fixed
`COMPOSE_PROJECT_NAME=zenova` into `.env`.

**Fix.** Use `COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-zenova}` so the
installer keeps the default and accepts an override for a second school.
**Files.** `school-erp/install.sh`
**Verified.** School 2 installed in project `zenova2` with its own DB, volumes,
ports 8081/8444 and students; both schools ran at the same time.

## 21. Parent ID card printed with an expired or suspended licence

**Symptom.** Licence status carried `restrict_id_card`, but the ID card endpoint
never checked it; the card printed in view-only mode.

**Fix.** `get_parent_id_card` calls `require_licensed_feature("id_card")` like
NFC, QR and import. Invalid licence → 403 "View only mode. Cannot use id_card
without a valid license."; valid licence → normal response.
**Files.** `backend/app/api/v1/endpoints/parents.py`
**Tests.** `backend/tests/test_id_card_license_gate.py` (2 passed); live check
403 invalid / 404 normal on W.

## 22. `ServerIdentity.last_heartbeat_error` was not mapped

**Symptom.** Writing the error column from fix #19 failed because the ORM model
lacked the attribute.

**Fix.** Added `last_heartbeat_error = Column(String(512), nullable=True)` to
`ServerIdentity`; migration `g7h8i9j0k1l2` already creates the column.
**Files.** `backend/app/models/server.py`

## 23. Control Center PATCH `/licenses/{id}` (seats / plan) did not reach the authority

**Symptom.** Change the seat count or plan on a licence in the Control Center.
The Control Center shows the new values, but schools keep the old seats and plan
from the licence server. Only renew/suspend/activate/revoke propagated.

**Root cause.** The licence server had no endpoint to update licence terms after
issue, and the Control Center's PATCH handler only changed its own row.

**Fix.**
- Licence server: `POST /api/v1/license/update` (admin only) updates
  `max_users`, `max_branches` and `plan`; only supplied fields change; a
  `LicenseAuditEvent` with action `update` is recorded. `plan` is a new nullable
  column on `school_licenses`, added by the idempotent SQLite migration in
  `_ensure_schema()` (existing databases are altered on startup).
- `LicenseVerifyResponse` now carries `plan`; `generate`, `verify` and
  `school-verify` return it.
- Control Center: `update_license_on_server()` calls the new endpoint. PATCH
  `/licenses/{id}` propagates seats and/or plan when either is in the request
  and records a `license.update` audit row (`propagation FAILED` when the
  authority is unreachable, same convention as suspend/revoke).

**Files.** `license-server/app/api/v1/endpoints/licenses.py`,
`license-server/app/services/license_service.py`,
`license-server/app/models/models.py`, `license-server/app/schemas.py`,
`license-server/app/main.py`,
`control-center/backend/app/services/license_server_service.py`,
`control-center/backend/app/api/v1/endpoints/licenses.py`
**Tests.** `license-server/tests/test_license_update_terms.py` (3 tests),
`control-center/backend/tests/test_license_patch_and_verify_fields.py` (3 tests).

## 24. Control Center verify reply omitted `school_code` / `school_name`

**Symptom.** Installing a school from the Control Center left the school's
display name equal to its school code (`TS1-001` instead of `Test School 1`).
The licence server already returned `school_name`, but the Control Center's
`validate-public` reply — the contract the school actually calls — did not.

**Fix.** `LicenseValidateResponse` gained `school_code` and `school_name`;
`_validate_local_license()` fills them from the customer row.
The installer already copies `school_name`/`school_code` from the verify reply
into the new school row.

**Files.** `control-center/backend/app/schemas/license.py`,
`control-center/backend/app/api/v1/endpoints/licenses.py`
**Tests.** `control-center/backend/tests/test_license_patch_and_verify_fields.py`
(`test_validate_public_returns_school_code_and_name`).

## 25. `install.sh` final message omitted a non-default HTTPS port

**Symptom.** A second school installed with `HTTPS_PORT=8444` printed
`https://<ip>/` instead of `https://<ip>:8444/`, sending the operator to the
wrong address.

**Fix.** The final message reads `HTTPS_PORT` from `.env` and appends `:<port>`
unless it is 443.
**Files.** `school-erp/install.sh`
**Verified.** Re-ran the updated installer in `tmp/school2` (port 8444): it
printed `Open: https://10.152.48.210:8444/` and `Setup:
https://10.152.48.210:8444/installer/school`. `bash -n school-erp/install.sh`
passes.

## 26. Control Center had no MFA for the staff login

**Symptom.** A single password was enough to reach every licence action.

**Fix (minimal, safe).** TOTP (RFC 6238, SHA-1, 30 s, 6 digits) as a second
factor for the Control Center admin login.
- `SUPER_ADMIN_TOTP_SECRET` (base32) is required in production; startup refuses
  a missing or malformed secret, like the existing admin-password guard.
- `POST /api/v1/auth/login` accepts `totp_code`; a missing/wrong/replayed code
  returns 401 and counts against the existing per-IP login rate limit.
  A correct password alone never issues a token when the secret is configured.
- Login screen has an authenticator-code field; `useAuth().login` sends it.
- Design, enrolment and limits: `docs/CONTROL_CENTER_MFA.md`.

**Files.** `control-center/backend/app/services/totp.py` (new),
`control-center/backend/app/config.py`,
`control-center/backend/app/schemas/auth.py`,
`control-center/backend/app/api/v1/endpoints/auth.py`,
`control-center/frontend/src/app/hooks/useAuth.ts`,
`control-center/frontend/src/app/components/LoginScreen.tsx`,
`control-center/docker-compose.yml`, `deploy/docker-compose.cc.yml`,
`deploy/.env.cc.example`, `.env.local-test.example`,
`docs/CONTROL_CENTER_MFA.md`.
**Tests.** `control-center/backend/tests/test_totp_mfa.py` (5 tests),
`control-center/backend/tests/test_config_guards.py` (TOTP secret guard tests);
79 Control Center tests passed in total for the touched suites.
