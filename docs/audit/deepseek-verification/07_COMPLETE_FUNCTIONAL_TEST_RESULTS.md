# Functional Test Results

**Evidence classes used:**
`TEST` = executed automated test, `STATIC` = source/route verification, `BROWSER` = real rendered
session (none was run), `BLOCKED` = cannot be established in this environment.

**Suites executed this session (all exit 0):**

```
backend        python -m pytest -q -p no:cacheprovider     836 passed, 8 warnings, 203.81s
frontend       npx vitest run --no-color                   19 files/196 tests passed;
                                                          2 files/9 tests passed in isolation
                                                          → 21 files / 205 tests total
control-center python -m pytest tests/ -q                  111 passed, 8 warnings, 32.49s
license-server python -m pytest tests/ -q                  27 passed, 8 warnings, 13.68s
```

## 1. Workflow matrix

| Workflow | Source present | Automated evidence | Browser evidence | Verdict |
|---|---|---|---|---|
| Login (password) | yes | `TEST` (auth suite) | `BROWSER` not run | PASS (test) |
| MFA enroll / verify / recovery codes | yes | `TEST` (`MfaFlow.test.tsx`, backend MFA) | not run | PASS (test) |
| WebAuthn | yes | `TEST` (suite) | not run | PASS (test) |
| Forgot/reset password + recovery codes | yes | `TEST` | not run | PASS (test) |
| Installer (school/org activation) | yes | `TEST` (`test_installer_input_validation` etc.) | not run | PASS (test) |
| Student registration (wizard) | yes | `TEST` | not run | PASS (test) |
| Student list/detail/update/delete | yes | `TEST` | not run | PASS (test) |
| Student Excel export | yes | `STATIC` (route order fixed) | not run | PASS (static) — see ZEN-001 |
| Bulk student import | yes | `TEST` (27 new hardening tests) | not run | **PASS (test)** — VER-001/003/004 fixed |
| Attendance mark/fix/bulk | yes | `TEST` (phase-2 suite) | not run | PASS (test) |
| Exams / exam types / results | yes | `TEST` | not run | PASS (test) |
| Report cards (ownership gate) | yes | `TEST` (phase-3 security) | not run | PASS (test) |
| Invoices (validation before commit) | yes | `TEST` | not run | PASS (test) — ZEN-015 fixed |
| Payments (positive amount) | yes | `TEST` | not run | PASS (test) — ZEN-016 fixed |
| Refunds / journal entries | yes | `TEST` | not run | PASS (test) |
| Fee structures / types / assignments | yes | `TEST` | not run | PASS (test) |
| Payroll | yes | `TEST` | not run | PASS (test) |
| Wallet / my transactions | yes | `STATIC` (routes exist, order safe) | not run | PASS (static) |
| Announcements / notifications / WS | yes | `TEST` | not run | PASS (test) |
| Library / cafeteria / inventory | yes | `TEST` | not run | PASS (test) |
| HR / leave / performance | yes | `TEST` | not run | PASS (test) |
| Corporate module | yes | `TEST` (tenant-role gate, 14) | not run | PASS (test) — platform-scoped by design |
| NFC assign / QR generate | yes | `TEST` | not run | PASS (test) |
| NFC public lookup | yes | `STATIC` | not run | **PARTIAL** — enumerable disclosure (ZEN-020) |
| Device-change review | yes | `STATIC` (route order fixed) | not run | PASS (static) |
| Parent portal | yes | `TEST` (parent portal suite) | not run | PASS (test); requires `Parent.user_id` link |
| Student portal | yes | `TEST` | not run | PASS (test); requires `Student.user_id` link |
| Teacher portal (mobile) | yes | not executed | not run | **NOT EXECUTED (mobile)** |
| Admin/super-admin dashboards | yes | `TEST` (dashboard/health widgets) | not run | PASS (test) |
| Backup create/download/delete | yes | `TEST` (`SuperAdminBackups`) | not run | PASS (test) — confirm dialog present |
| Control Center login / customers / licenses / updates | yes | `TEST` (111) | not run | PASS (test) |
| License create/verify/heartbeat/suspend | yes | `TEST` | not run | PASS (test) |
| Offline attendance queue replay | yes | `TEST` (backend idempotency) | not run | PASS (test) |
| General offline-first ERP sync | **no** | — | — | **NOT IMPLEMENTED** (documented gap) |

## 2. Form and control results

| Area | Result | Evidence |
|---|---|---|
| Backend validation of email/format | PASS | 14 `EmailStr` schemas; tested |
| Backend password strength (installer/activation) | PASS | `_require_strong_password`; tests |
| Payment amount boundary | PASS | `gt=0`; 422 on ≤0 |
| Invoice line typing | PASS | typed validation before commit |
| Bulk import rows | PASS | typed `StudentImportRow`; tenant/audit fields server-set; `user_id` ownership validated |
| Import all-invalid body | PASS | returns 422 with per-row errors (VER-004) |
| Label association (12 screened pages) | PASS | `formLabelAssociation.test.ts` 48 assertions |
| Label association (remainder) | **FAIL** | 255 controls / 78 files unlabeled |
| Required/disabled/loading states per page | NOT EXECUTED | needs browser |
| Duplicate-submit protection | PARTIAL (STATIC) | idempotency keys exist for payments/attendance; not universally |
| Amharic/Unicode input handling | NOT EXECUTED | needs browser/DB |

## 3. Explicitly not proven

No page was opened in a browser, no live API was called against a seeded deployment, and no mobile
screen was rendered. Any statement above marked `STATIC` or `TEST` must not be read as "the UI works".
