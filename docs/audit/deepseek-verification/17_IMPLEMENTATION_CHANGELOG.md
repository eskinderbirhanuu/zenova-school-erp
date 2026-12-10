# Implementation Changelog

Only verified findings were changed. Two stages were implemented; both are reversible without data
migration. No dependency, schema, migration, configuration file or unrelated source was touched.

## Stage A — Heartbeat verification hardening (ZEN-037, ZEN-038)

| Finding | Severity | Change |
|---|---|---|
| ZEN-038 | P3 | Replaced the compound predicate with two explicit, unconditional bounds |
| ZEN-037 | P2 | Legacy `HMAC(school_code)` is now default-off behind an explicit flag, and still subject to server-ID equality and freshness |

**Files changed**

1. `backend/app/api/v1/endpoints/license_authority.py`
   - New `_timestamp_within_bounds()` (`:79`) rejects `ts > now + 5 min` and `ts < now − 10 min`.
   - `_verify_hmac()` (`:103`) now validates server-ID equality and freshness **before** any signature
     scheme, then consults the legacy path only when
     `settings.heartbeat_allow_legacy_hmac is True` (`:130`).
   - Constants at `:75-76` are now explicitly labelled future tolerance / past replay window.
2. `backend/app/config.py`
   - New `heartbeat_allow_legacy_hmac: bool = False` (`:93`) with an explanation of why the legacy
     signature cannot authenticate a request.
3. `backend/tests/test_heartbeat_verification_hardening.py` (new, 16 tests)
   - Freshness: current, +4 min, +6 min, +3 days, −9 min, −11 min, missing timestamp, naive timestamp,
     post-signing timestamp change.
   - Legality: legacy rejected by default/flag-off; accepted only with the flag; still requires matching
     server ID and a fresh timestamp; documents the residual body-binding limitation.
   - Every rejection asserts `db.add` was never called, i.e. no heartbeat row is persisted.

**Behavioural change to note for operators:** any school server still sending the legacy
`HMAC(school_code)` heartbeat now receives **401** unless the org sets
`HEARTBEAT_ALLOW_LEGACY_HMAC=true`. No sender in this repository uses the legacy scheme
(`license_authority_client.py` / `heartbeat_service.py` sign the timestamped body), so no supported
component is affected; a third-party or older installation would be, and the flag exists for that
migration window.

**Rollback:** revert the three files. No data or schema change.

## Stage B — Control Center hash-only production startup (ZEN-036)

| Finding | Severity | Change |
|---|---|---|
| ZEN-036 | P3 | Plaintext password minimum applies only when no hash is configured |

**Files changed**

1. `control-center/backend/app/config.py`
   - `:59-60`: `password_hash = (self.super_admin_password_hash or "").strip()` and the 12-character
     check is guarded by `if not password_hash`.
   - The error message now mentions hash-only mode, so an operator knows the alternative.
   - Every other production check (SECRET_KEY, license-server password) is unchanged.
2. `control-center/backend/tests/test_production_settings_hash_mode.py` (new, 6 tests)
   - Runs `import app.config` in a subprocess because validation calls `sys.exit(1)`.
   - hash-only starts; hash + short leftover plaintext starts; short plaintext without hash fails;
     long plaintext without hash starts; weak licence-server password still fails; development
     unaffected.

**Rollback:** revert the two files. No data change.

## Stage C — Student bulk-import integrity (VER-001, VER-003, VER-004)

| Finding | Severity | Change |
|---|---|---|
| VER-001 | P2 | Tenant/audit fields are server-assigned; `user_id` ownership validated before any insert |
| VER-003 | P3 | Validate-then-insert in one transaction; no `db.rollback()` inside the row loop |
| VER-004 | INFO | An import where every row failed now returns **422**, not a misleading 200 |

**Files changed**

1. `backend/app/schemas/student.py` — new `StudentImportRow`: typed fields only, `school_id`/`registered_by`
   deliberately absent, `extra="ignore"` for spreadsheet compatibility, required `date_of_birth`
   (the column is NOT NULL), gender/blood-group normalisation.
2. `backend/app/services/student_service.py` — `_prepare_import_row()` validates without touching the
   session; `bulk_create_students()` is now two-phase with a single commit and a single rollback on
   insert failure; `allowed_user_ids` defaults to *none allowed* for direct callers; `row_numbers`
   preserves the caller's original numbering in error messages.
3. `backend/app/api/v1/endpoints/students.py` — new `_allowed_import_user_ids()` (same school, active,
   non-superuser, STUDENT role, not already linked) and `_import_students()` shared by the JSON and
   Excel entry points. `registered_by` is always the caller; a body `school_id` is honoured only for a
   superuser and is otherwise forced to the caller's tenant.
4. `backend/tests/test_student_import_hardening.py` (new, 27 tests).

**Behaviour changes to note:** a JSON/Excel row without `date_of_birth` is now reported as invalid
per row instead of failing the whole batch at commit (the column is NOT NULL, so it never succeeded
before either). A `user_id` that is not an unlinked STUDENT account in the same school is rejected per
row. A body `registered_by`/`school_id` can no longer influence a non-superuser import.

**Rollback:** revert the four files. No schema or data migration.

## Not implemented (deliberate)

| Finding | Reason |
|---|---|
| ZEN-006 | Product decision (disable / invite / verification); changing it silently would alter onboarding |
| ZEN-013, SEC-5 | Needs Redis semantics change and per-route buckets; separate review |
| SEC-1 | Needs a scoping harness and a multi-tenant DB decision |
| ZEN-020 | Product decision: lost-card disclosure vs uniform responses |
| A11Y, INF, REL items | Larger, independent work streams |
| ZEN-031/032, ZEN-034 | Housekeeping with no security impact |

## Source-file discipline

`git status` for the touched paths shows exactly:

```
 M backend/app/api/v1/endpoints/license_authority.py
 M backend/app/api/v1/endpoints/students.py
 M backend/app/config.py
 M backend/app/schemas/student.py
 M backend/app/services/student_service.py
 M control-center/backend/app/config.py
?? backend/tests/test_heartbeat_verification_hardening.py
?? backend/tests/test_student_import_hardening.py
?? control-center/backend/tests/test_production_settings_hash_mode.py
?? docs/audit/deepseek-verification/
```

`backend/app/config.py` and `control-center/backend/app/config.py` already carried uncommitted
working-tree changes before this task; the edits above were appended without reverting them.
