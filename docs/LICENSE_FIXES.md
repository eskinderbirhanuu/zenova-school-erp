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
