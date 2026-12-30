# ROADMAP — ordered fix plan (each item is a ready-to-paste agent prompt)

Order = blast radius × customer visibility. **Do not reorder items 1–6**: they are the
difference between "can be sold" and "will be refunded". Every prompt assumes the agent
works on a branch cut from `licence-remote/particle1-2026-12-28` and must not change
anything outside its scope.

Gate after every item (all four must pass before the next item starts):

```bash
cd backend && python -m pytest -q
cd ../license-server && python -m pytest -q
cd ../control-center/backend && python -m pytest -q
cd ../../frontend && npx tsc --noEmit && npx vitest run && npx eslint . --max-warnings=0
```

---

## P0 — stop the bleeding (1 week)

### 1. Bind a licence key to one machine (LIC-01, Critical)
```
You are fixing a licensing security hole in ZENOVA (FastAPI + SQLAlchemy + Postgres).

Problem: one MAIN licence key (`ZNV-M-…`) can activate unlimited independent machines.
Repro: on machine A POST /api/v1/installer/verify-license then
/api/v1/installer/initialize-main returns 201; on machine B, a *different* database and a
different SERVER_ID_FILE, the same two calls also return 201. The authority keeps no
per-machine activation record.

Scope: license-server (authority) + backend/app/api/v1/endpoints/installer.py.
1. Add a table activation(license_id, server_id, school_code, hardware_fingerprint,
   activated_at, last_seen_at, released_at NULL) with a unique index on
   (license_id) WHERE released_at IS NULL.
2. On initialize-main, refuse with HTTP 409 code LIC_003 and a message naming the machine
   that already holds the licence when an active activation exists for another server_id.
3. Add authenticated authority endpoints POST /api/v1/license/release (released_at=now) and
   GET /api/v1/license/activations, plus Control-Center UI to release a machine.
4. Heartbeats must upsert last_seen_at (no duplicates).
5. Keep the existing branch-level 409 behaviour untouched.
6. Tests: activation on machine 1 = 201; machine 2 = 409; after release, machine 2 = 201;
   releasing does not break machine 1's read access.
Do not touch the reporting code in app/services/*. Do not weaken any existing check.
Run backend + license-server test suites before finishing.
```

### 2. Make backup and restore actually work (OPS-01, OPS-02, OPS-03, Critical)
```
You are fixing backups in ZENOVA (FastAPI + Postgres).

Three confirmed defects:
a) backend/app/services/backup_service.py:638 calls
   `psql --no-owner --no-acl -f dump.sql` — psql rejects those flags, so EVERY restore of a
   pg_dump backup returns 500 "unrecognized option '--no-owner'".
b) backend/app/config.py:146-147 defaults backup_encrypt_enabled=True with an empty
   backup_encryption_key, so POST /api/v1/backups 500s on a fresh install and the 3 AM
   scheduled job has never succeeded.
c) backend/app/api/v1/endpoints/backup.py restore requires LICENSES_MANAGE, so the school
   ADMIN cannot restore the school's own data (403).

Scope: backend/app/services/backup_service.py, backend/app/api/v1/endpoints/backup.py,
backend/app/config.py.
1. Restore pg_dump files correctly: drop --no-owner/--no-acl from the psql invocation, or
   switch to `pg_dump -Fc` + `pg_restore --no-owner --no-acl`. Keep `-f file` semantics and
   the existing pre-restore snapshot logic.
2. Default backup_encrypt_enabled to False and log a loud warning; if it is True and the key
   is missing, fail fast at startup instead of failing each backup.
3. Expose `encrypt: bool | None` in POST /backups and honour it.
4. Restore/verify must require SETTINGS_MANAGE (same as create) or a new BACKUP_RESTORE
   permission granted to school ADMIN.
5. Write an integration test that, against a real Postgres, creates a backup, inserts a
   marker row, restores, and asserts the marker is gone and row counts match.
   The existing tests only cover the SQLite/JSON path — that is why this shipped broken.
Run pytest for backend; report the new test names.
```

### 3. Make licence expiry internally consistent (LIC-02, Critical)
```
You are fixing contradictory licence state in ZENOVA.

Bug: set licenses.valid_until to yesterday and clear the `license:status` Redis key, then
GET /api/v1/licenses/status/current returns
{"status":"active","valid":true,"message":"License renewed by the licence authority",
 "valid_until":"<yesterday>","days_remaining":0,"is_expired":true} and POST /students still
returns 201. The cloud verification overrides the local row without persisting it, so the
payload contradicts itself and writes are allowed.

Scope: backend/app/services/license_crypto.py (verify branch) and
backend/app/api/v1/endpoints/licenses.py (status assembly).
1. When verification succeeds, persist the authority's valid_until/valid_from/status into
   the local licenses row inside the same transaction as the cache write, then build the
   response from the persisted row.
2. Never emit valid:true together with is_expired:true. If they disagree, treat the licence
   as expired, log CRITICAL with both dates, and return a single consistent payload.
3. Add unit tests for: authority-valid + local-expired, authority-expired + local-valid,
   both-expired, both-valid.
Do not change suspend/revoke behaviour (covered by a separate task).
```

### 4. Give a revoked school a supported way back (LIC-03, Critical)
```
You are adding licence recovery to ZENOVA.

Today: POST /api/v1/license/revoke at the authority revokes permanently;
POST /api/v1/license/reactivate answers "cannot be reactivated"; the school has no endpoint
or UI to accept a new licence, so recovery requires `update licenses set key=…` in the DB.

Scope: license-server authority + backend/app/api/v1/endpoints/licenses.py + Control Center UI.
1. Add POST /api/v1/license/reissue (authority): creates a new key for the same school,
   marks the old one REVOKED with a reason, writes an audit event, returns the new key.
2. Add POST /api/v1/licenses/update-key on the school (SUPER_ADMIN only, MFA step-up):
   validates the new key with the authority, swaps licenses.key, clears the Redis
   `license:status` cache, and returns the new status.
3. Add a Control-Center button "Re-issue licence" with a confirmation dialog showing the old
   and new key prefix only, and write an entry to the audit log.
4. Document the support runbook in docs/ (revoke → reissue → school accepts).
5. Tests: revoke → reissue → school accepts → writes work again, without DB access.
```

### 5. Fix the heartbeat contract (LIC-05, High)
```
You are fixing silently-dropped heartbeats in ZENOVA.

The school posts to /api/v1/public/schools/heartbeat
(backend/app/services/control_center_service.py:28) while the shipped licence server serves
POST /api/v1/heartbeat (license-server/app/main.py:190) — every startup logs
"Control Center rejected the heartbeat: HTTP 404" and the fleet view stays empty.

Scope: control_center_service.py, license-server/app/main.py, control-center/backend.
1. Define the path once (settings.heartbeat_path, default /api/v1/public/schools/heartbeat)
   and use it from both clients.
2. Add a compatibility alias on the licence server for /api/v1/public/schools/heartbeat that
   delegates to the existing handler (same HMAC verification, X-HMAC-Signature + X-Server-ID).
3. Treat a non-2xx heartbeat as a startup health failure: log ERROR (not WARNING) and expose
   it on GET /api/v1/health/ready as a component status.
4. Add a test that posts a signed heartbeat to the school's configured path and asserts 200,
   plus a test asserting the two constants are the same value.
5. **SEC-06:** the Control Center endpoint currently accepts anonymous, spoofable reports.
   Verify the HMAC the school already sends (X-HMAC-Signature + X-Server-ID, body
   `timestamp|server_id|canonical_json`), bind body.server_id to the header, reject unsigned
   calls in production, and keep the rate limit as a second line of defence.
   Reference implementation: license-server/app/main.py:150-190, which already works.
6. Test: anonymous heartbeat -> 401; signed heartbeat -> 200 and `version`/`agent_server_id`
   come from the signed body only.
```

### 6. Localise for real: one i18n lineage, 100% of navigation (UI-01, High)
```
You are finishing localisation in ZENOVA (Next.js App Router + inline {en, am, …} copy).

Facts: frontend/src/app has 251 pages; 58 (23%) carry Amharic, 0 carry Tigrinya. The
Tigrinya work exists only on ~37 capy/i18n-ti-* branches, each a whole-tree snapshot, and
there are three different frontend/src/lib/i18n.ts implementations in the branch heads.

Scope: frontend/src (no backend changes).
1. Pick ONE i18n implementation (the one on licence-remote: blob 65e729c6) and delete the
   others' artefacts; do not merge capy branches one by one.
2. Add "ti" to the Lang union, LANGS and the language switcher.
3. Provide am/ti dictionaries for 100% of navigation, buttons, form labels, validation
   messages and empty/error states on: auth, layout/shell, dashboard, students, finance,
   attendance, marks, report cards. Page copy may follow.
4. Add a CI script that fails when a .tsx page contains a user-visible string literal without
   a translation entry (allowlist legacy components with a TODO comment).
5. Do not translate Amharic/Tigrinya text into English placeholders; missing keys must fall
   back to English explicitly.
Report the before/after page coverage numbers.
```

---

## P1 — correctness and security (2 weeks)

### 7. Clear the suspend cache on reactivate (LIC-04, High)
```
Bug: after the authority reactivates a school, the school keeps serving status "suspended"
until the `license:status` Redis key expires (TTL 1800 s), so a released school stays
read-only for up to 30 minutes. server_identities.remote_suspend is never updated by
authority-issued suspends.

Scope: backend/app/services/license_crypto.py, backend/app/services/heartbeat_service.py.
1. On every successful verification, overwrite the cache with the fresh result (not just
   TTL-refresh) and set remote_suspend=False.
2. Never let a cached "suspended" outlive a successful verification.
3. Add a test that suspends, reactivates, and asserts the next status call is active.
```

### 8. Move the offline-grace anchor out of the customer's database (LIC-06, High)
```
Bug: offline grace is computed from licenses.offline_grace_start, a plain column. Setting it
to NULL restores full access after grace has expired, so a customer with DB access can run
offline forever.

Scope: backend/app/services/license_crypto.py, grace_period_enforcer.py, .lic payload.
1. Sign the grace anchor into the .lic payload (last_verified_at + nonce) at issue time.
2. Compute effective grace from min(DB value, signed value); if they disagree, log CRITICAL
   and use the signed value.
3. Keep the 4-hourly enforcer as a backstop and have it alarm (audit event + notification).
4. Tests: null the DB column after grace -> still read-only; tamper the .lic -> rejected.
```

### 9. Dependency and lint hygiene (SEC-01, SEC-02, BUILD-01, Medium)
```
Scope: backend/requirements.txt, frontend/package.json, CI config.
1. backend: pin python-dotenv>=1.2.2; replace python-jose with PyJWT>=2.10 (same API surface
   for our token code) and drop ecdsa if python-jose was its only consumer; bump pillow to the
   first release after CVE-2026-137940.
2. frontend: `npm audit fix` (vite critical, zod/undici high, plus 11 moderate); pin vite off
   the vulnerable range.
3. Fix the 12 ESLint errors, then add `npm run lint`, `pip-audit -r requirements.txt`,
   `npm audit --audit-level=high` and `npx tsc --noEmit` as CI gates.
4. Provide the before/after `pip-audit` and `npm audit --json` summaries in the PR body.
```

### 10. Store the national ID and the photo the school actually needs (DATA-01, High)
```
Scope: backend student model/schema/migration, frontend registrar + ID-card screens.
1. Add students.national_id (nullable, unique per (school_id, national_id)), plus a
   fayda_verified boolean if the school uses Fayda.
2. Add POST /api/v1/students/{id}/photo (multipart): validate magic bytes (JPEG/PNG),
   cap at 5 MB, re-encode to max 800x800, strip EXIF, store via the existing file-storage
   abstraction, and return the stored path; delete the previous file.
3. Show national_id and the photo on the student form, the profile and the printed ID card
   (front + back preview).
4. Migration must be additive (nullable) and must run on an existing DB.
5. Tests: upload wrong MIME -> 400, oversize -> 413, valid -> 200 + file exists.
```

### 11. Reduce student-PII exposure (SEC-04, High)
```
Bug: STAFF_STUDENT_VIEWER_ROLES (backend/app/core/permissions.py:67) lets 14 roles read the
full student roster including DOB and guardian data; CAFETERIA/LIBRARY/INVENTORY/AUDITOR can
call GET /students and GET /staff.

Scope: permissions.py, students endpoints, frontend table columns.
1. Split permissions: student:read:basic (name, section, photo) and student:read:pii (DOB,
   address, guardian, medical, national ID).
2. Give the low-privilege roles basic only; redact PII fields server-side (not only in the UI).
3. Keep AUDITOR on pii (read-only) and document the matrix in docs/SECURITY_FINDINGS.md.
4. Add a test per role asserting which fields appear in the response.
```

### 12. Close the MFA dead end (SEC-03, High)
```
Bug: MFA_REQUIRED_ROLES = {SUPER_ADMIN, FINANCE}. A user who is promoted to SUPER_ADMIN (or
a fresh FINANCE user) is locked out: /auth/login returns mfa_setup_required with no cookies,
/api/v1/students answers 401, and the only way in is the /auth/mfa/bootstrap/{setup,verify}
pair. There is no lost-device recovery, and the login body field is `mfa_code` (integrators
try `code` and get 422 VAL_001).

Scope: backend/auth endpoints + frontend login/recovery screens.
1. Accept both `code` and `mfa_code` (validator alias).
2. Add an admin-assisted reset: POST /auth/mfa/reset/{user_id} (SUPER_ADMIN, audit-logged)
   that disables MFA and forces re-enrolment at next login.
3. Add backup-code login (single use, audit-logged) and a "lost device" screen.
4. Warn in the UI when a role change will require MFA at next login.
5. Tests: promote -> login -> bootstrap -> login -> reset -> login.
```

---

## P2 — completeness (3–4 weeks)

### 13. Wire or delete the 55 orphan endpoints (API-01, Medium)
```
There are 55 backend endpoints with no frontend caller
(/tmp/audit/backend_unused_paths.json style output). For each: either build the screen
(notifications, parent-payments, promotions, assignments, purchase-requests) or delete the
endpoint and its tests. Add a CI check that diffs openapi.json against the frontend service
layer and fails on new orphans.
```

### 14. Clinic role (DATA-02, Medium)
```
Define the CLINIC role (permissions: student medical read/write, visit log, medication
dispense, referral, immunisation), its API group and 3 screens, or obtain a written decision
to drop it from the contract. If built: no access to academic or financial data.
```

### 15. Director dashboard truthfulness (UI-02, Medium)
```
frontend/src/app/(director)/director/dashboard/page.tsx:57-62 fabricates an enrolment trend
(Sep=70% of the current total, Oct=85%, Nov=95%, Dec=100%). Replace it with monthly enrolment
computed from students.admission_date, or label the card "illustrative". Add a unit test that
the chart series is empty when there is no data.
```

### 16. Parent and student portals, end to end (PAR/STU, High for the contract)
```
Provision a parent and a student account through the UI (no manual SQL), then verify: login,
child results, attendance, fees, receipts, messages, notifications, and access from outside
the LAN (public hostname + TLS + CORS). Every parent API (11 /parent-payments endpoints) must
have a screen or be deleted.
```

### 17. Operations: install, upgrade, restore drills (OPS-04, High)
```
1. Add a CI job that migrates a database built at main@3fb6063 up to head (43 -> 54
   migrations) with seed data, then runs the backend suite. (This sequence was executed
   manually during the audit and PASSED — `main` head `ab1c2d3e4f50` with a seeded school and
   student upgraded to `b7c9d1e5a2f4`, data intact, backend `/health` 200. Encode it, and add a
   `downgrade` run, which is still untested.)
2. Provide a one-command install script for clean Ubuntu 22.04/24.04 (compose or systemd)
   that generates SECRET_KEY, SYNC_SECRET, BACKUP_ENCRYPTION_KEY, MFA keys and prints them
   once.
3. Add an update/rollback script that snapshots the DB before migrating.
4. Document and rehearse: backup -> wipe -> restore -> compare row counts (must match).
```

### 18. Branch hygiene (P1 of the audit, High for delivery risk)
```
Stop merging 95 whole-tree i18n branches. Create one release branch from
licence-remote/particle1-2026-12-28, merge in the order in audit-report/BRANCHES.md §4,
squash each i18n wave to a single commit, and delete merged branches. Add a CI job that fails
if a PR touches more than 150 files without the `mass-change` label.
```

---

### 19. Make sync health honest (OPS-05, Medium)
```
Three call sites filter the Postgres enum `syncstatus` on a value that does not exist
("retrying"), so the query raises InvalidTextRepresentation and is swallowed:
health.py:63 -> sync.pending = -1, metrics.py:98 -> gauge -1,
platform_commission.py:159 -> "Sync Worker: unknown". The >100 backlog alert can never fire.

1. Either ALTER TYPE syncstatus ADD VALUE IF NOT EXISTS 'retrying' (new migration, additive),
   or change the three queries to the values the enum has ("pending","failed").
2. Stop swallowing the error: return a "degraded" component status in /health and set a
   dedicated metrics gauge for check failures.
3. Add a test asserting /health sync.pending is an integer >= 0 and that a backlog of 101 rows
   produces the alert.
```

### 20. Let the teacher enter marks (ACAD-01, High)
```
Problem: POST /api/v1/exam-results is gated by `students.create`, so the TEACHER role gets
403 and only ADMIN/REGISTRAR can record a score (reproduced live).
1. Add Permission.EXAM_RESULT_ENTER to app/core/permissions.py; grant it to TEACHER,
   REGISTRAR, DIRECTOR, ADMIN; remove the students.create dependency from
   /exam-results, /exam-results/bulk and /exam-results/import-excel.
2. Restrict a teacher to the subjects/sections they are assigned (use the existing
   teacher-subject assignment data) - a teacher must not be able to write marks for another
   class.
3. Add a unique constraint on exam_results(exam_id, student_id) with upsert semantics
   (ACAD-02) and a test that a re-submitted mark updates instead of duplicating.
4. Test: teacher writes a mark for their own section = 200; for a foreign section = 403;
   duplicate submission = same row.
```

### 21. Make attendance recordable all day (ATT-01, High)
```
Problem: attendance.py blocks every capture outside settings.attendance_window_start/end
(08:00-10:00) with HTTP 403 and a half-translated message, so a late or forgotten register can
never be recorded and there is no override.
1. Accept a date in the past for backfill (mark it in the audit log), keep the 403 only for a
   *future* date.
2. Add Permission.ATTENDANCE_MANAGE (ADMIN, DIRECTOR, REGISTRAR) that bypasses the window.
3. Return 400/422 with a translated message instead of 403 PERM_001, and move the string to
   the i18n catalogue (am + ti).
4. Test: capture outside the window as teacher = 200 (allowed) or 400 with the override hint;
   capture with ATTENDANCE_MANAGE outside the window = 201; future date = 400.
```

### 22. Fix the finance data links: student on payments, receipts, refunds (FIN-01/02/03, Medium)
```
1. In finance_service.record_payment set student_id = inv.student_id when an invoice is
   supplied; backfill payments.student_id from invoices; then make it NOT NULL.
2. Call receipt_service from POST /payments so every payment (cash included) produces a
   numbered receipt; add GET /payments/{id}/receipt.pdf and a FINANCE receipt list/reprint
   screen. Receipts.parent_id must become nullable for school-collected payments.
3. Add POST /payments/{id}/refund and credit notes: reversing journal entry, restore
   invoice.paid_amount, numbered credit note document; grant to FINANCE.
4. Tests: pay by cash -> payment.student_id set, receipt row exists, GET /payments?student_id
   finds it; refund 100 -> invoice balance restored, journal reversed, credit note numbered.
```

### 23. Soft delete that actually deletes (DATA-03, Medium)
```
Problem: DELETE /students/{id} sets deleted_at but every read path ignores it: the student is
still in GET /students (total unchanged), in search, in GET /students/{id} and /transcript,
while /report-cards/generate says 404 for the same id.
1. Add Student.deleted_at.is_(None) to list/get/search/count/export and to the pickers used by
   other endpoints (or install a global soft-delete filter in the query layer).
2. Return 404 (not 200) on a deleted student everywhere; exclude them from analytics.
3. Decide the permission: REGISTRAR gets `students.delete` if deleting is a registrar task,
   otherwise remove the button from the registrar UI.
4. Test: delete -> GET 404, list total decreases, search empty, transcript 404.
```

## Suggested sequencing (with the audit's evidence)

| Week | Items | Why this order |
|---|---|---|
| 1 | 1, 2 | Piracy hole + data-loss risk: a school that cannot restore will not stay a customer |
| 2 | 3, 4, 5 | Licence truth, recovery, telemetry: all support-cost multipliers |
| 3 | 6, 9 | Customer-visible localisation + security hygiene |
| 4–5 | 7, 8, 10, 11, 12 | Correctness and PII exposure |
| 6–8 | 13, 14, 15, 17 | Completeness and operations |
| 9+ | 16, 18 | Portals end-to-end and branch consolidation |

**Do not ship a paid licence before items 1–4 are complete.** With today's tree a school can
copy its licence to a second server, run an expired licence, and be bricked by a mis-click
with no recovery path.
