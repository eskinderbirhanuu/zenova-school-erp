# KNOWN_FAILURES — test failures that are NOT caused by this consolidation

## 1. Three backup/restore tests fail on Windows only (`sqlite3.OperationalError: database is locked`)

```
FAILED tests/test_backup_endpoints.py::TestVerifyRestoreEndpoints::test_restore_with_confirm
FAILED tests/test_backup_restore.py::TestRestoreBackup::test_full_backup_restore_cycle
FAILED tests/test_backup_restore.py::TestRestoreBackup::test_restore_creates_pre_restore_snapshot
```

Proof that it is pre-existing: the same three tests, run on the **unmerged base tip**
(`406c401`, a fresh worktree with no consolidation commit), fail identically:

```
EVIDENCE/basetip-backup-tests.txt  →  3 failed, 13 passed in 164.77s
EVIDENCE/candidate-backup-tests.txt → 3 failed, 13 passed in 183.96s
```

Cause: on Windows an open SQLite file cannot be replaced while a connection still holds it;
the restore path swaps the database file and Windows raises "database is locked" where Linux
succeeds. It is a Windows-only, platform-level limitation of the test, not a regression.

## 2. Failures that were fixed in this consolidation (no longer failing)

| test | why it failed | fix |
|---|---|---|
| `tests/test_auth_patterns.py::TestServicesLayerPurity::test_no_fastapi_http_imports_in_services` | `Path.read_text()` used the Windows `charmap` codec → `UnicodeDecodeError` on a source file with a non-ASCII byte | read with `encoding="utf-8"` |
| `tests/test_auth_patterns.py::TestAlembicChain::test_runtime_does_not_create_schema` | same codec problem | same fix |
| `tests/test_id_service.py::TestGenerateId::test_generate_normal` | hardcoded `STU-2026-…`; the id service uses the current year, and today is 2027-01-01 | expected value built from `datetime.now().year` |
| `tests/test_id_service.py::TestGenerateId::test_first_insert_then_succeed` | same | same |
| `tests/test_platform_dashboard.py::test_revenue_trend_has_twelve_months_with_real_paid_fees` | seed data hardcoded December 2026, so it left the 12-month window on 2027-01-01 | seed data built from `now` |
| `tests/test_platform_dashboard.py::test_schools_growth_counts_new_schools_per_month` | hardcoded `-01` month | assertion reads the current month window |
| `tests/test_platform_dashboard.py::test_fee_pipeline_fields_present` | hardcoded month/year | same seed fix |

After the fixes: `tests/test_auth_patterns.py` 5 passed; `tests/test_platform_dashboard.py` +
`tests/test_id_service.py` 9 passed (evidence in `EVIDENCE/`).

## 3. Not a failure — note

`control-center/frontend` has **no test script and no test files** (`package.json` scripts:
`dev`, `build`, `start`). Its `npm run build` succeeds.
