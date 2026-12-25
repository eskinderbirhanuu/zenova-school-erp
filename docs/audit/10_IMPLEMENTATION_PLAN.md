# 10 — Implementation Plan (for the implementation agent)

Read `00_AUDIT_INDEX.md`, `09_BUG_REGISTER.md` and this file **before** touching code. Work one
task at a time; every task lists the files it is allowed to touch, its acceptance criteria, the
tests that must pass, and the regression risk. Anything marked **DECISION** needs a human
answer before implementation.

Rules that apply to every task:

1. Preserve the existing uncommitted working tree (`git status` had 113 entries before this
   audit). Do not reset, stash or `git add -A`.
2. Smallest justified change; no drive-by refactors, no dependency upgrades other than the one
   named in T-13.
3. Add/extend a test with every behavioural change.
4. Run the relevant suite and paste the command + exit code in the task report.
5. Never claim a test passed unless it ran. If a suite cannot run (no Docker/DB), say so.
6. Update `docs/CHANGELOG.md` with a one-line entry per shipped task.

---

## Phase 0 — Baseline and guards (do first, no product behaviour changes)

### T-01 Establish a green baseline
- **Files:** none (verification only).
- **Acceptance:** `cd backend && python -m pytest tests/ -q` → 715 passed;
  `cd frontend && npx vitest run` → 138 passed;  `cd mobile-app && npm test` → 434 passed (288 at audit time; +146 from the React
  harness and screen-render tests added since, incl. `StaffLoginScreen`);
  `cd license-server && python -m pytest tests/ -q` → 27 passed;
  `cd control-center/backend && python -m pytest tests/ -q` → **expected to fail** until T-02.
- **Why:** everything after this is compared against a known baseline.

### T-02 Add a route-resolution guard (prevents ZEN-001/002/003 forever)
- **Files:** new `backend/tests/test_route_resolution_order.py`.
- **Behaviour:** for every static route (no `{` in path), walk `app.router.routes` in order with
  `route.matches(scope)` and assert the first FULL match is the route itself.
- **Acceptance:** fails today with exactly 3 routes; passes after T-03.
- **Risk:** none (test only).

### T-03 Add a Control Center audit-ordering guard
- **Files:** new `control-center/backend/tests/test_audit_ordering.py`.
- **Behaviour:** insert three audit rows with identical `created_at` and assert the list endpoint
  returns them newest-first deterministically (by insertion order).
- **Acceptance:** fails before T-12; passes after; full CC suite green 3× in a row.

---

## Phase 1 — Broken live features (small, high value)

### T-04 Fix ZEN-001 — student export
- **Files:** `backend/app/api/v1/endpoints/students.py`.
- **Change:** move `@router.get("/students/export-excel")` above
  `@router.get("/students/{student_id}")` (or constrain the parameter to a UUID).
- **Acceptance:** T-02 guard green; a test calls the export endpoint (mock DB) and gets the route
  `export_students_excel`; against a seeded stack the response is `200` + `xlsx`.
- **Risk:** low (ordering only). Do not change the export body.

### T-05 Fix ZEN-002 — device changes
- **Files:** `backend/app/api/v1/endpoints/licenses.py`.
- **Change:** move `GET /licenses/device-changes` (and its `history`/`history/all` siblings, for
  clarity) above `GET /licenses/{license_id}`.
- **Acceptance:** router guard green; `/admin/device-changes` and `/super-admin/device-changes`
  render rows for a seeded request.
- **Risk:** low.

### T-06 Fix ZEN-003 — `PATCH /teachers/me`
- **Files:** `backend/app/api/v1/endpoints/teachers.py`.
- **Change:** declare `PATCH /teachers/me` before `PATCH /teachers/{teacher_id}`.
- **Acceptance:** router guard green; test asserts a teacher can patch their own profile and that
  patching another teacher id still requires the staff permission.
- **Risk:** low; verify the permission dependency on both routes after moving.

### T-07 Fix ZEN-012 — confirm backup deletion
- **Files:** `frontend/src/app/(super-admin)/super-admin/backups/page.tsx`.
- **Change:** route the trash button through `components/ui/confirm-dialog.tsx`, naming the file;
  wrap the table in `overflow-x-auto`.
- **Acceptance:** clicking delete opens a dialog; cancel issues **no** `DELETE`; confirm issues
  one; a vitest test covers cancel.
- **Risk:** low.

### T-08 Fix ZEN-011 — surface orphan pages
- **Files:** `frontend/src/config/navigation.ts` (+ a reachability test extension).
- **Change:** add `/super-admin/backups` and `/admin/password-recovery` to the correct role navs
  (permission keys already exist). **DECISION:** whether `/platform/admin` and `/platform/services`
  should be exposed at all — if not, delete those pages deliberately.
- **Acceptance:** the four routes have inbound links (or two are deleted with a changelog note);
  `RouteReachability.test.ts` extended to assert inbound links for every non-public page.
- **Risk:** low (nav only).

---

## Phase 2 — Data integrity (finance and identity)

### T-09 Fix ZEN-015 — invoice validation before write
- **Files:** `backend/app/schemas/finance.py` (new `InvoiceLineCreate`, `lines: list[InvoiceLineCreate]`),
  `backend/app/services/finance_service.py` (validate student in the caller's school and line
  amounts **before** inserting; single transaction).
- **Acceptance:** unknown student → 404 and **no invoice row**; cross-school student → 404 and no
  row; missing `amount` → 422; `"amount": "abc"` → 422; existing invoice tests still pass.
- **Risk:** medium — the response shape for `lines` changes from `list[dict]` to a typed model;
  check any frontend caller (`(finance)/finance/invoices/new`).

### T-10 Fix ZEN-016 — payment amount bounds
- **Files:** `backend/app/schemas/finance.py` (`amount: Decimal = Field(gt=0, …)`),
  `backend/app/services/finance_service.py` (defensive `> 0` assert).
- **Acceptance:** `-50` and `0` → 422; overpayment guard still 400; refund path untouched.
- **Risk:** low.

### T-11 Fix ZEN-017 + ZEN-010 — validation on identity inputs
- **Files:** `backend/app/schemas/installer.py`, `backend/app/schemas/auth.py`,
  `backend/app/schemas/license.py`, `frontend/src/app/(public)/login/page.tsx`,
  registration forms using email.
- **Change:** `min_length`/strength validation for the installer password; `EmailStr` for
  addresses that must be real; `type="email"` + `autoComplete` on the frontend.
- **Acceptance:** installer with password `"1"` → 400; `"not-an-email"` → 422 on register/school
  create; login form blocks malformed input client-side; backend suite green.
- **Risk:** medium — `EmailStr` needs `email-validator` (check it is installed before adding;
  if not, implement a small regex validator instead of adding a dependency).
- **DECISION (paired with ZEN-006):** keep, restrict, or remove public `/auth/register`.

---

## Phase 3 — Security controls

### T-12 Fix ZEN-004 — deterministic audit ordering
- **Files:** `control-center/backend/app/models/audit_log.py`, a new migration under
  `control-center/backend/`, `app/services/audit.py`.
- **Change:** add a monotonic ordering column (bigint autoincrement / sequence) and order by
  `(created_at DESC, seq DESC)`; keep the API shape.
- **Acceptance:** T-03 guard green; full CC suite green 3×; no change to the JSON contract.
- **Risk:** medium — migration must be reversible and backfill existing rows deterministically.

### T-13 Fix ZEN-014 — jose upgrade and error handling
- **Files:** `backend/requirements.txt`, `backend/app/services/auth_service.py`.
- **Change:** `python-jose>=3.4.0`; decode with a single algorithm per configuration; catch
  `JOSEError` → 401.
- **Acceptance:** crafted `alg: HS256` token returns 401 (not 500); all auth tests green;
  `pip-audit -r backend/requirements.txt` reports no jose advisory.
- **Risk:** low-medium — verify RS256 and HS256 deployments both still authenticate.

### T-14 Fix ZEN-005 — Control Center password guard
- **Files:** `control-center/backend/app/config.py`, `.env.cc.example`.
- **Change:** in production, fail fast when `license_server_admin_password` is empty, the known
  default, or < 12 chars.
- **Acceptance:** `ENVIRONMENT=production` + default value aborts startup with a clear message;
  a unit test covers the guard.
- **Risk:** low (could stop an existing deployment until the env var is set — intentional).

### T-15 Fix ZEN-007 — wire the view-only control
- **Files:** `backend/app/api/v1/router.py` (or a middleware), `backend/app/core/auth_deps.py`,
  docs.
- **Change:** attach `require_inside_network` to mutating routes (or set `is_view_only` in a
  middleware before permission resolution when `TRUSTED_NETWORKS` is configured).
- **Acceptance:** with `TRUSTED_NETWORKS=10.0.0.0/8`, a write from outside → 403 view-only; from
  inside → 200. Default (unset) behaviour unchanged. Tests for both.
- **Risk:** **high** if misapplied — a wrong CIDR or proxy setting could lock a school out of
  writes. Ship behind the (already existing) empty-setting no-op and document the rollout.

### T-16 Fix ZEN-008 — stop trusting client-set role cookies
- **Files:** `frontend/src/proxy.ts`, `frontend/src/services/auth-context.tsx`,
  `backend/app/api/v1/endpoints/auth.py` (cookie flags).
- **Change:** authorise pages from a server-validated role (middleware call to `/auth/me`, or a
  signed cookie), and stop writing `user_role` from JavaScript.
- **Acceptance:** forging `user_role=ADMIN` no longer renders admin pages; normal login/redirect
  flows unchanged; Playwright role tests unchanged.
- **Risk:** medium — middleware fetch latency and the `/auth/me` cookie flow; add a timeout and
  keep the current redirect behaviour on failure.

### T-17 Fix ZEN-018 — tenant column for corporate
- **Files:** new Alembic migration, `backend/app/models/corporate_*.py`,
  `backend/app/services/corporate_service.py`, `backend/app/api/v1/endpoints/corporate.py`.
- **Change:** add nullable `school_id`, backfill, enforce NOT NULL, filter every query.
- **Acceptance:** cross-school corporate employee read → 404; migration `downgrade()` works;
  corporate tests green.
- **Risk:** medium (data migration on live tenants — take a backup first).
- **RESOLVED WITHOUT CODE (2026-10-27): do not implement this migration.** Corporate routes are
  gated to the platform roles `ZENOVA_CORPORATE_ADMIN`/`SUPER_ADMIN`, which have no `school_id`,
  so filtering by the caller's school would hide every row from every permitted user. The product
  answer is platform-scoped tenancy; see ZEN-018 and `docs/KNOWN_LIMITATIONS.md` Limitation 1.
  `backend/tests/test_corporate_tenant_scope.py` now pins the role-based isolation (school-level
  roles → 403). Only revisit if per-school corporate accounts are chosen as a feature.

---

## Phase 4 — Accessibility and UX polish

### T-18 Fix ZEN-009 — label association and error semantics
- **Files:** `frontend/src/components/ui/{input,label,…}.tsx`, page-local `Field` helpers
  (`(registrar)/registrar/students/new`, `(admin)/admin/school`, `(public)/activate/*`,
  `(teacher)/teacher/profile`, `(parent)/parent/profile`, `(super-admin)/super-admin/settings`, …).
- **Change:** `id`/`htmlFor`, `aria-invalid`, `aria-describedby`, error text; keep the visual design.
- **Acceptance:** an accessibility test over the top 10 forms reports 0 unlabeled controls;
  no visual regression in the affected pages (screenshot diff or manual review).
- **Risk:** low-medium (many files; do it per role group).
- **Status — SHIPPED for the top 10 screens (2026-10-27):**
  `frontend/src/test/formLabelAssociation.test.ts` (40 assertions, 4 rules) passes over
  `login`, `activate/main`, `activate/admin`, `admin/school`, `registrar/students/new`,
  `teacher/profile`, `parent/profile`, `super-admin/settings`, `finance/invoices/new`,
  `director/directors/new`, plus `admin/students/register` (21 controls) and `admin/setup`
  (13 controls, 5-step wizard) added 2026-10-27 — 48 assertions over 12 screens. Remaining
  repo-wide backlog after those rounds: **253** unnamed controls in 77 files and 171 labels
  without `htmlFor` in 55 files (largest `corporate/card-design` 12, `inventory/purchases` 10,
  `(legacy)/academic/timetable-editor` 8) — add each screen to the test's `FORMS` list while
  fixing it, per role group as the risk note says. The tail is ~77 files of 1-3 controls each;
  consider enforcing the rule for new code rather than converting every remaining page.

### T-19 Replace `alert()` with toasts (ZEN-021-adjacent UX item)
- **Files:** `frontend/src/app/(admin)/admin/exports/page.tsx`.
- **Acceptance:** failures surface through `use-toast`; no `alert()` remains in `frontend/src`.
- **Status — SHIPPED (2026-10-27):** the single remaining `alert()` (data-export failure) now emits a
  destructive toast naming the failed export, with a cause-aware description derived from the
  HTTP status (the blob `responseType` means the error body is not JSON, so it is not parsed).
  `grep -rn '\balert(' frontend/src` is empty.
- **Companion item, also shipped (2026-10-27):** the five native `confirm()` calls in
  `admin/classes` (2), `admin/subjects`, `admin/telegram` and `admin/timetable` now use the shared
  `<ConfirmDialog variant="destructive">` with the page-owned `target` state pattern from
  `finance/approvals` — note there is **no** `useConfirm()` hook in `confirm-dialog.tsx` (its old
  doc comment claimed one; corrected). `grep -rn '\bconfirm(' frontend/src` is now empty outside
  the component itself. The timetable delete also stopped swallowing errors (`catch {}`) and now
  toasts both outcomes.

### T-20 Legacy duplicate retirement (ZEN-024) — **DECISION REQUIRED**
- **Files:** `frontend/src/app/(legacy)/**`, `frontend/src/config/navigation.ts`,
  `frontend/src/test/RouteReachability.test.ts`.
- **Change:** either delete the 20 reachable duplicates or formally redirect them to the modern
  route. Do **not** delete all 37 without a per-route check (some are the only implementation of
  an older report).
- **Acceptance:** every redirect target resolves; reachability test updated with reasons;
  no nav entry points at a removed page.

---

## Phase 5 — Architecture and documentation

### T-21 ZEN-021 — complete the feature-flag surface
- **Files:** `backend/app/config.py`, `backend/app/api/v1/endpoints/features.py`,
  `frontend/src/hooks/use-features.ts`, `frontend/src/config/navigation.ts`, docs.
- **Change:** add `feature_telebirr`, `feature_nfc`, `feature_qr`, `feature_library`,
  `feature_cafeteria`, `feature_ai`, `feature_sms` (default false); expose them; gate nav with
  "Coming Soon"; reject API calls when disabled. Keep the licence gate as a second layer.

### T-22 ZEN-019 — typed settings
- Add a `SchoolSettingsUpdate` schema with allow-listed keys and validation; migrate existing
  blobs defensively.

### T-23 ZEN-020 — protect the NFC public lookup
- Require an API key/HMAC for hardware readers or apply an aggressive per-IP limit; document the
  reader provisioning.

### T-24 ZEN-022 / ZEN-023 — docs and migration hygiene
- Document the two irreversible migrations explicitly; fix the 9 documentation contradictions
  listed in `01`; run `alembic upgrade head` locally and record it.

---

## Dependency graph

```
T-01 → T-02 → T-04, T-05, T-06
T-01 → T-03 → T-12
T-04..T-08 are independent of each other
T-09, T-10 independent (finance), T-11 depends on the ZEN-006 decision
T-13, T-14 independent; T-15 depends on a CIDR-plan decision; T-16 depends on T-15's auth changes
T-17 independent (needs a DB backup)
T-18 independent; T-20 depends on T-08 (nav) and a product decision
T-21 depends on nothing but touches nav (coordinate with T-08)
```

## Definition of done (per task)

1. Diff contains only the task's files (review `git diff`).
2. New/updated test fails before the change and passes after.
3. Relevant suite executed; command + exit code recorded.
4. No secrets, no debug logging, no commented-out code added.
5. `docs/CHANGELOG.md` updated.
6. Report states explicitly what was **not** verified.
