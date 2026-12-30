# PROGRESS — audit checklist (resumable)

Legend: `[x]` executed with evidence · `[~]` partially executed (see `NOT_TESTED.md`) ·
`[ ]` not executed · `[!]` executed and FAILED (defect found).
Base audited: `licence-remote/particle1-2026-12-28` @ `54cc921`.
Last update: 2026-12-29.

## Phase 1 — Branch inventory
- [x] Enumerate all remote branches (`git ls-remote`, depth-1 fetch each) → 108 branches
- [x] Last commit date + author + subject per branch (`/tmp/audit/branch_inventory.tsv`)
- [x] Purpose clustering into families (licensing, integration/review/deploy, i18n waves)
- [x] Pairwise divergence matrix on full trees (`/tmp/audit/cluster.txt`)
- [x] Duplicate-blob detection (`i18n.ts` × 3, `heartbeat_service.py` × 3)
- [x] Lost-fix analysis per candidate base
- [x] Release-base recommendation + merge order → `BRANCHES.md`
- [ ] Ancestry / merge-base per branch (impossible: shallow clone)

## Phase 2 — Build & run from clean clone
- [x] Backend: venv, requirements, `pytest` 1397/1399
- [x] Licence server: `pytest` 46/46, seeded MAIN key
- [x] Control Center backend: `pytest` 247/253
- [x] Frontend: `tsc --noEmit` clean, `vitest` 295/295, `eslint` 12 errors `[!]` BUILD-01
- [x] Mobile app: `npm ci`, `tsc` clean, 438/438 tests
- [x] Migrations on an EMPTY Postgres: `alembic upgrade head` → 54 migrations, clean
- [x] Migrations on an UPGRADE path: main@43 (`ab1c2d3e4f50`, seeded) → head@54, data kept, app boots
- [ ] Docker/compose stacks (no Docker in the sandbox)
- [x] `next build` production build: school 244 pages / 72 s / 0 warnings; CC 9 routes / 6.5 s
- [ ] One-command install on clean Ubuntu

## Phase 3 — Licensing / Control Center (highest priority)
- [x] Authority endpoints mapped; HMAC scheme (`timestamp|server_id|canonical_json`)
- [x] Activate on EMPTY DB (school ID + key) → 201
- [x] Local school/branch/licence/admin created after remote confirmation
- [x] Wrong key, wrong school, already-bound branch (`409`), renewal with fresh key
- [!] Licence reuse on a SECOND MACHINE → 201 on both machines (LIC-01)
- [x] Suspend → read-only (writes 403 / reads 200)
- [!] Reactivate does not clear the school cache (LIC-04)
- [!] Revoke is irreversible, no supported recovery (LIC-03)
- [!] Expired licence still accepts writes, contradictory payload (LIC-02)
- [x] Offline grace inside window (allowed) and beyond window (blocked)
- [!] Offline grace anchor is a customer-writable column (LIC-06)
- [x] Clock set backwards → blocked with a clear message
- [x] Authority offline → recovery when it returns
- [!] Heartbeat path mismatch → 404, silently dropped (LIC-05)
- [x] Offline `.lic`: self-signed rejected, tampered rejected, native module removed still rejects
- [ ] Genuine `.lic` round-trip (signing key correctly absent from the repo)
- [ ] `.lic` at the real OS path (`/etc/zenova/…` needs root)
- [ ] Reinstall / container recreate / new PC / WSL / hardware change
- [x] Control Center backend run on `:9003` (own DB `zenova_cc`), customer + licence created
- [x] Remote suspend from the CC → school read-only (403); release → writes 201
- [x] CC offline → school keeps working (fail-open, `ConnectError` logged)
- [!] CC heartbeat endpoint unauthenticated and spoofable (SEC-06)
- [ ] Multi-node CC failover
- [x] Customer artefacts contain no CC code / private keys (working-tree scan)

## Phase 4 — School ERP, every role
- [x] Page inventory per role group (admin 28, super-admin 21, finance 18, director 16,
      teacher 13, registrar 13, hr 10, inventory 10, parent 9, student 8, library 7,
      cafeteria 7, installer 5, auditor 4 — no clinic group `[!]` DATA-02)
- [x] Role × endpoint matrix: 54 real GETs × 11 roles (ADMIN/SUPER_ADMIN, DIRECTOR, REGISTRAR,
      TEACHER, FINANCE, HR, INVENTORY, LIBRARY, CAFETERIA, AUDITOR)
- [x] Finance end-to-end: fee line invoice, payment, idempotency, overpayment, 8-way race
- [x] BULK student import (CSV): dry-run, duplicates, invalid rows, MIME/empty rejection
- [x] Student create/list/search/pagination at 2 015 rows
- [x] National ID + photo requirement assessed `[!]` DATA-01 (missing)
- [x] Frontend↔backend contract diff (269 frontend paths vs 358 backend paths) → API-01
- [x] i18n coverage counted per role and per language (en/am/om/ti) → UI-01
- [x] Parent portal (parent + student users provisioned in the test DB): login, dashboard,
      invoices, profile, scoped attendance, cross-child isolation (decoy invoice + absence)
- [x] Student portal: login, dashboard, finance summary, `/students/me`
- [ ] Portal account-provisioning UI (accounts were inserted directly for the test)
- [ ] Parent/student results, report cards, messages, receipts
- [ ] Attendance / marks / report cards / promotion / full school-year flow
- [ ] ID card preview/reprint, NFC, QR, printing (no devices)
- [ ] SMS / Telegram / push notifications (no providers)
- [ ] Ethiopian calendar correctness page by page

## Phase 5 — Security
- [x] Role × endpoint permission matrix (over-permissive roles) `[!]` SEC-04
- [x] Cross-school IDOR on students → correctly blocked (PASS)
- [x] CSRF cookie+header enforcement (mismatch rejected)
- [x] Login rate limiting (429 `RL_001`), MFA bootstrap flow
- [x] Secrets scan of the tracked working tree (no real key material)
- [x] Dependency audit: `pip-audit` 6 advisories / 4 packages, `npm audit` 19 frontend / 0 CC `[!]`
- [ ] Cross-branch isolation (all users are `branch_id = NULL`)
- [ ] IDOR on invoices / payments / library / inventory
- [ ] SQL injection / XSS / SSRF fuzzing
- [ ] File-upload abuse (no image upload exists)
- [ ] Password reset, default credentials, session revocation
- [ ] Git **history** secret scan (tree only so far)
- [ ] Docker / nginx hardening (text review only)

## Phase 6 — Operations
- [x] Backup creation (works only with encryption disabled) `[!]` OPS-02
- [!] Backup restore of a real `pg_dump` file → 500 `psql --no-owner` (OPS-01)
- [!] Restore permission model → school ADMIN 403 (OPS-03)
- [x] Performance sample at 2 000 students (24 ms list, 29 ms dashboard)
- [ ] Backup → disaster → restore → compare row counts (blocked by OPS-01)
- [ ] Power-cut / hard restart recovery
- [ ] Staged rollout / rollback
- [ ] Logging, monitoring, alerting stack
- [ ] Concurrent-load test (2-core/8 GB, 2 000 students, 100 users)

## Phase 7 — UI/UX & code quality
- [x] Page counts, role coverage, i18n coverage, mock data audit
- [!] Director dashboard fabricates an enrolment trend (UI-02)
- [x] Dead mock data / placeholder check (only UI-02 and UI-03 found)
- [x] Backend endpoints with no UI (55) and frontend calls with no backend (dynamic route = false positive)
- [ ] Responsive / small-screen / dark mode / accessibility (no browser)
- [ ] Dead-code and duplication analysis (`knip`, `vulture`)
- [ ] Test coverage percentages (`--cov` not run)

## Additional evidence collected after the first pass
- [x] Upgrade-path migrations 43 → 54 on a seeded DB (data intact, app boots) → was OPS-04, PASS
- [x] Control Center backend on `:9003`; remote suspend/release; CC-offline fail-open
- [x] Parent + student portal flows with cross-child isolation (decoy invoice + absence)
- [!] Sync-status enum mismatch blinds health/metrics/backlog → OPS-05
- [x] Production builds of both frontends (green)
- [x] 54 real GETs × 11 roles role/endpoint matrix (`role_probe.json`)

## Round 2 — the "not tested" backlog (this pass)
- [x] Password reset (forgot 200, token single-use, no SMTP) → AUTH-02; reset does not revoke
      sessions → AUTH-01
- [x] Delete student → still visible (DATA-03); ID-card print request (ADMIN 201, REGISTRAR 403)
- [x] Timetable create/list; attendance bulk 201 (window widened) → ATT-01
- [x] Exams → marks → report cards (73 %/B+, 91 %/A+) → ACAD-01/02/04 → promotions (ACAD-03)
- [x] Library borrow/return + library reports; PO → approve → receive (GRN) → INV-01
- [x] Wallet top-up/payment/overspend; cafeteria product; payroll create+approve → HR-01
- [x] Recruitment (405) → HR-02; receipts (none) → FIN-02; refunds (none) → FIN-03
- [x] Parent child results + isolation; student results; assignments (405) → ACAD-05
- [x] Telegram connect (500) → COM-01; announcements; invalid wallet type → VAL-01
- [x] Rollback: downgrade -1 ×3 then upgrade head → clean
- [x] Every one of those was executed as real HTTP against the live instance (12 roles); report
      updated to 47 findings and 59.1 % completion

## Deliverables
- [x] `BRANCHES.md`
- [x] `FINDINGS.md`
- [x] `LICENSING.md`
- [x] `FEATURE_MATRIX.md`
- [x] `ROADMAP.md`
- [x] `NOT_TESTED.md`
- [x] `SUMMARY.md` (Amharic + English)
- [x] `PROGRESS.md` (this file)

## Environment used (for reproduction)
```
Postgres 16 (pgserver) on /tmp/pgdata, Redis 7 (redislite) on :6379
school backend #1        :9000  DATABASE_URL=postgresql://zenova_user@/zenova_db
licence authority        :9001  DATABASE_URL=sqlite:////tmp/audit/ls.db
school backend #2        :9002  DB zenova_db2, SERVER_ID_FILE=/tmp/audit/server_id2.json
Control Center backend   :9003  DATABASE_URL=postgresql://zenova_user@/zenova_cc (customer AUDIT-001)
python 3.11 venv /tmp/venv (backend + license-server + CC requirements, fakeredis, segno,
pgserver, redislite, httpx, pyotp, bcrypt, pip-audit)
```

## If the run is interrupted, resume here
1. Reports exist for all 7 phases; remaining work is the `[ ]` items only.
2. The highest-value unfinished work, in order: (a) provision parent + student
   accounts and drive both portals; (c) run a browser smoke pass over the 251 pages to
   convert the Partial block into Done/Broken; (d) Docker stack + upgrade-path migration.
3. Upgrade DB `zenova_up` (head `b7c9d1e5a2f4`) and backend `:9004` were used for the
   migration test; they can be dropped (`dropdb zenova_up`) once the evidence is recorded.
4. State of the test environment when this file was written: licences active until
   2028-12-31, `admin@auditschool.com` MFA-enrolled (SUPER_ADMIN), finance MFA-enrolled,
   2 015 synthetic students, one branch `MAIN`, one foreign school row used for the IDOR test.
