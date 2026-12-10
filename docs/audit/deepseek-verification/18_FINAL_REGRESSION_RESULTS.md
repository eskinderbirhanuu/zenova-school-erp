# Final Regression Results

All commands were run in this session on 2026-10-30. Exit codes and totals are copied from the actual
output, not inferred.

## 1. Baseline (before any change)

| Suite | Command | Result | Exit |
|---|---|---|---|
| Backend | `cd backend && python -m pytest -q -p no:cacheprovider` | **836 passed**, 8 warnings, 203.81 s | 0 |
| Frontend | `cd frontend && npx vitest run --no-color` | 19 files / 196 tests passed; 2 files failed to start | 1 |
| Frontend (retry of the 2 files) | `npx vitest run --no-color src/test/SuperAdminBackups.test.tsx src/test/FinanceDashboard.test.tsx` | 2 files / 9 tests passed, 17.30 s | 0 |
| Frontend total | — | **21 files / 205 tests passed** | — |
| Control Center | `cd control-center/backend && python -m pytest tests/ -q` | **111 passed**, 8 warnings, 32.49 s | 0 |
| License Server | `cd license-server && python -m pytest tests/ -q` | **27 passed**, 8 warnings, 13.68 s | 0 |

The frontend `exit 1` was a vitest **worker-pool startup timeout** (`Timeout waiting for worker to
respond`), not a test failure: both affected files pass in isolation. Recorded as an environment flake.

## 2. Focused tests for the changes

| Suite | Command | Result | Exit |
|---|---|---|---|
| Heartbeat + existing licence-authority | `cd backend && python -m pytest tests/test_heartbeat_verification_hardening.py tests/test_license_authority.py -q` | **31 passed**, 6.16 s | 0 |
| CC hash mode + login security | `cd control-center/backend && python -m pytest tests/test_production_settings_hash_mode.py tests/test_login_security.py -q` | **11 passed**, 9.60 s | 0 |
| Student import + student service | `cd backend && python -m pytest tests/test_student_import_hardening.py tests/test_student_service.py -q` | **62 passed**, 7.08 s | 0 |

## 3. Full regression (after the changes)

| Suite | Command | Result | Exit |
|---|---|---|---|
| Backend (after Stages A+B) | `cd backend && python -m pytest -q -p no:cacheprovider` | **852 passed**, 8 warnings, 108.97 s | **0** |
| Control Center (after Stage B) | `cd control-center/backend && python -m pytest tests/ -q` | **117 passed**, 8 warnings, 39.87 s | **0** |
| Backend (after Stage C) | `cd backend && python -m pytest -q -p no:cacheprovider` | **879 passed**, 8 warnings, 108.34 s | **0** |

Delta: backend +16 (heartbeat) then +27 (import hardening), Control Center +6 (settings). **No existing
test changed result; no test was skipped, weakened or renamed.**

Frontend (205) and License Server (27) were **not re-run** after the change because neither application
was modified. Their baseline results stand as recorded above; they are not claimed as post-change
evidence.

## 4. Acceptance criteria check

| Criterion | Result |
|---|---|
| Current timestamp accepted | PASS (test + existing suite) |
| +4 min accepted; +6 min rejected | PASS |
| −9 min accepted; −11 min rejected | PASS |
| Days-ahead rejected | PASS |
| Rejected request persists nothing | PASS (`db.add` asserted not called) |
| Legacy rejected by default | PASS |
| Legacy accepted only with explicit flag, matching server ID, fresh timestamp | PASS |
| CC starts production with hash and no plaintext | PASS (subprocess exit 0) |
| CC still refuses short plaintext without a hash | PASS (subprocess exit 1) |
| CC weak licence-server password still refused | PASS |
| Import ignores body `registered_by` and foreign `school_id` | PASS |
| Import rejects a `user_id` that is not an unlinked STUDENT account in the school | PASS (422, no insert) |
| Import accepts a validated same-school student account | PASS |
| One bad row does not roll back good rows; count is true | PASS |
| Insert failure rolls the batch back once and reports an error | PASS |
| All rows failing returns 422, not 200 | PASS |

## 5. Not executed

- No browser/E2E run, no live deployment, no PostgreSQL migration, no mobile suite. Unchanged from the
  baseline and not implied by any result above.
- `test_school_control_channel_e2e.py` passed inside both full backend runs; the historical Windows
  subprocess flake did not reproduce.
