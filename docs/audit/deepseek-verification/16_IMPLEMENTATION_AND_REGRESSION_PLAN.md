# Implementation and Regression Plan

**Preconditions checked before editing:** Git branch/HEAD recorded (`feature/mobile-design-audit-cleanup`
at `ee44f8e`), working tree dirty with pre-existing changes, exact files identified, each change mapped to
a verified finding, acceptance and rollback defined. No unrelated file is to be touched.

## 1. Scope selected for implementation

| Stage | Finding | Why now | Risk |
|---|---|---|---|
| A | ZEN-037, ZEN-038 | Only open security-relevant defects with a small, local fix | Low — one endpoint + one settings flag |
| B | ZEN-036 | Deployment-blocking for the documented hash-only mode | Low — one config conditional |
| C | VER-001, VER-003, VER-004 | Cross-tenant linkage via import; unreliable partial-failure result | Medium — endpoint + service + schema, covered by 27 new tests |

Findings deliberately **not** implemented here: ZEN-006 (product decision), SEC-1 (needs harness/DB
decision), ZEN-013 (Redis semantics), ZEN-020 (product decision), UI/a11y backlog, infra items. They are
planned in `15`.

## 2. Stage A — heartbeat verification

**Files:**
- `backend/app/api/v1/endpoints/license_authority.py`
- `backend/app/config.py` (compatibility flag)
- `backend/tests/test_heartbeat_verification_hardening.py` (new)

**Change:**
1. Replace `abs(now-ts) > SKEW and (now-ts) > WINDOW` with two explicit checks:
   `ts > now + HEARTBEAT_MAX_FUTURE_SKEW` → reject; `ts < now - HEARTBEAT_REPLAY_WINDOW` → reject.
2. Move the legacy `HMAC(school_code)` branch behind `settings.heartbeat_allow_legacy_hmac` (default
   **False**), and still require `X-Server-Id == payload.server_id` and timestamp freshness before
   accepting it. Log a warning whenever it is used.
3. Keep the timestamped scheme unchanged (it is correct and the sender already uses it).

**Acceptance tests (new file):**
- valid current timestamp → `True`
- +4 min → `True`; +6 min → `False`
- −9 min → `True`; −11 min → `False`
- timestamp days in the future → `False`
- legacy signature with default settings → `False`
- legacy signature with flag on + matching server ID + fresh timestamp → `True`
- legacy signature with flag on but mismatched server ID → `False`
- endpoint call with a far-future signature raises 401 **before** any DB write (fake session asserts
  `add` is never called)

**Rollback:** revert the three files. No schema or data migration.

## 3. Stage B — Control Center hash-only start

**Files:**
- `control-center/backend/app/config.py`
- `control-center/backend/tests/test_production_settings_hash_mode.py` (new)

**Change:** enforce the 12-character plaintext minimum **only when**
`SUPER_ADMIN_PASSWORD_HASH` is empty. Keep every other production check unchanged.

**Acceptance tests (subprocess, because validation runs at import):**
- production + strong `SECRET_KEY` + hash + empty plaintext + strong LS password → exit 0
- production + no hash + short plaintext → exit 1 with the FATAL message
- production + no hash + long plaintext → exit 0

**Rollback:** revert the conditional. No data change.

## 3b. Stage C — student import integrity

**Files:** `backend/app/schemas/student.py`, `backend/app/services/student_service.py`,
`backend/app/api/v1/endpoints/students.py`, `backend/tests/test_student_import_hardening.py` (new).

**Change:** typed row schema with tenant/audit fields absent; server assigns `school_id` (superuser may
name one) and `registered_by`; `user_id` allowed only for an active, non-superuser, STUDENT-role account
in the same school that is not already linked; validate all rows before inserting; one commit, one
rollback on failure; 422 when every row failed.

**Acceptance:** foreign `user_id` → row error and no insert; body tenant/audit values ignored; one bad
row among good rows → good rows created with true count; insert failure → empty `created`, one rollback,
`Import failed` error; all-bad → 422.

**Rollback:** revert four files; no schema or data migration.

## 4. Regression gates

| Gate | Command | Pass condition |
|---|---|---|
| Backend full | `cd backend && python -m pytest -q -p no:cacheprovider` | 0 failures, exit 0 |
| Heartbeat focused | `python -m pytest tests/test_license_authority.py tests/test_heartbeat_verification_hardening.py -q` | all pass |
| CC full | `cd control-center/backend && python -m pytest tests/ -q` | 0 failures, exit 0 |
| CC focused | `python -m pytest tests/test_login_security.py tests/test_production_settings_hash_mode.py -q` | all pass |
| Import/compile | backend import of `app.main` succeeds | no error |

Any failure blocks the change; a fix is not complete because it compiles.

## 5. Explicit constraints honoured

- No production data, no live deployment, no credential changes.
- No test weakened or skipped to make the change pass.
- No dependency added.
- Pre-existing working-tree changes preserved; only the files listed above are edited.
