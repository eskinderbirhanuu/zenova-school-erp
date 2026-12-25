# QA Bug Log — Phase C (page-by-page browser testing)

Running log of defects found during local end-to-end QA of the deployed ZENOVA stack
(`http://localhost:8080`, school mode, demo tenant `E2E-ACAD`).
Severity: **P0** blocks core flows, **P1** broken but workaroundable, **P2** cosmetic/minor.

---

## B1 — Admin could not stay signed in after direct URL navigation (FIXED)

- **Symptom:** after a successful login, navigating to `/admin/students` by typing the URL
  in the omnibox bounced the user back to the login page.
- **Cause:** session cookies were issued with `SameSite=Strict`, so the browser withheld
  them on top-level cross-site-to-same-site navigations, and the server saw the request
  as unauthenticated.
- **Fix:** `SameSite=Strict` → `SameSite=Lax` for all session cookies
  (`backend/app/api/v1/endpoints/auth.py`, 13 cookie sites).
- **Verification:** login → omnibox navigation to `/admin/students` keeps the session;
  page renders authenticated.
- **Status:** **FIXED and verified.**

## B2 — Frontend bundle hardcoded the backend dev origin (FIXED)

- **Symptom:** the deployed bundle called `http://localhost:8000/api/v1`, which is the
  development backend (not the deployed one) and breaks for any browser that is not the
  server itself.
- **Cause:** `frontend/src/lib/runtime-config.ts` defaulted `DEFAULT_URL` to
  `http://localhost:8000/api/v1` when no runtime config was present.
- **Fix:** default to the relative path `/api/v1` so the same-origin nginx proxy is used.
- **Verification:** served bundle contains no `localhost:8000` occurrences.
- **Status:** **FIXED and verified.**

## B3 — `GET /api/v1/students` returned HTTP 500 on rows with NULL `status` (FIXED)

- **Symptom:** the admin Students page rendered "No students enrolled" even though six
  students existed. The API returned `500 INT_001`.
- **Cause:** `students.status` was NULL for rows created by earlier seed/import paths that
  bypassed the model's Python-side default. `StudentResponse.status` was declared `str`,
  so Pydantic raised `ValidationError: status — Input should be a valid string`, and the
  whole list endpoint failed.
- **Fix (two layers):**
  1. Defensive schema: `StudentResponse` and `StudentSearchResult` now coalesce
     `None → "active"` in a `mode="before"` `field_validator` (matches the model default).
  2. Data repair on the demo database: `UPDATE students SET status='active' WHERE status IS NULL;`
     (2 rows updated; 4 were already `active`).
- **Regression test:** `backend/tests/test_student_response_null_status.py` — 3 tests
  (null → `"active"`, explicit status preserved, dict-shaped search result coalesces).
  Passing 3/3.
- **Verification:** `GET /api/v1/students?limit=10` → **200**, 6 students
  (`DSTU0001..DSTU0004`, `STU-E2E-01`, `STU-E2E-02`), every `status` = `"active"`; the
  admin Students page now renders all six rows (Abebe Kebede, Tigist Hailu, Dawit Lemma,
  Meron Tesfaye, Abebe Tesfaye, Sara Girma) with status badges instead of "No students
  enrolled".
- **Status:** **FIXED and verified.** Note: the demo-DB backfill is a data repair, not a
  migration; a permanent fix would add a NULL-safe DB default in a future Alembic revision.

## B4 — Service worker cached authenticated pages and API responses (FIXED)

- **Symptom:** during login debugging, requests appeared to succeed while the real network
  state was an error, and API GETs were served from cache. A POST failure surfaced as a
  synthetic 503 "Offline" page fragment.
- **Cause:** `frontend/src/sw.js` (served at `/sw.js`, registered at scope `/`):
  - its `networkFirst` strategy's `catch` returns `new Response("Offline", { status: 503 })`
    — a 7-byte synthetic body, which hides the real network error from the app;
  - it caches `/api/*` GET responses in `zenova-api-v1` keyed by URL only, with no user or
    tenant identity in the key, so responses cached by one signed-in user can be served to
    another user (or to a signed-out tab) on the same browser profile.
- **Impact:** misleading error states; a cross-user data-leak risk on shared browsers.
- **Additional symptom found in Phase C (the actual "browser login is broken" cause):**
  the `zenova-shell-v1` cache held page navigations and RSC payloads. After a signed-out
  visit, `/login?redirect=%2Fadmin%2Fstudents` and `/admin/students` were both cached, so a
  correctly authenticated user opening `/admin/students` was served the cached redirect
  and bounced to the login page — while `GET /api/v1/auth/me` returned 200 with role
  `ADMIN` in the same tab. Verified by dumping the cache: 190+ entries including
  `/admin/*`, `/student/*` and `/login?...&_rsc=...` — i.e. one user's authenticated pages
  and another role's pages sat in the same unkeyed cache.
- **Fix applied** (`frontend/public/sw.js`):
  - `/api/*` is no longer intercepted at all (no cache read, no cache write);
  - page navigations are network-only, falling back to `/offline` only when the network is
    genuinely unreachable — nothing HTML/RSC is ever stored;
  - static build assets keep cache-first (safe: content-hashed filenames);
  - the synthetic `new Response("Offline", { status: 503 })` is gone, so real errors reach
    the app;
  - cache names bumped to `zenova-static-v2`, and `activate` purges every older cache.
- **Verification (live stack):** after loading the patched worker, `caches.keys()` →
  `["zenova-static-v2"]` only; the cache holds `/offline`, `/manifest.json` and
  `_next/static/*` assets; `caches.match('/admin/students')` → none;
  `caches.match('/api/v1/students?limit=1')` → none; `/admin/students` still renders all
  six students. Hot-patched into the running `deploy-frontend-1` container (served
  `sw.js` 3632 bytes, contains `zenova-static-v2`, no `Response("Offline"`).
- **Status:** **FIXED and verified.** Needs to be baked into the next frontend image build
  (the running image still ships the old worker on disk until rebuilt).

## B6 — Hard navigation to a dashboard route bounces to /login while the session is valid (OPEN, P0)

- **Symptom:** loading an authenticated route directly (hard refresh, typed URL, or a full
  browser navigation) sometimes lands on `/login` even though the session cookie is valid.
  Immediately after the bounce, `GET /api/v1/auth/me` from the same tab returns **200** with
  `"role_name":"ADMIN"`, and the server-rendered HTML for the same URL (fetched with the
  same cookies via curl) is the real dashboard page (200, no login markup).
- **Evidence collected:**
  - `curl` with the session cookie → `/admin/dashboard` 200, `/admin/branches` 200, HTML
    contains the dashboard shell and no login form.
  - Browser: `preview_navigate` to `/admin/dashboard` or `/admin/branches` → final URL
    `/login` (bare, without a `?redirect=` parameter, so the redirect is client-side —
    the Next middleware always adds `?redirect=`).
  - Network capture during the failing load: the page's own data queries
    (`/api/v1/notifications`, `/api/v1/config/features`, `/api/v1/users/me/preferences`,
    `/api/v1/dashboard/overview`) are issued and then `net::ERR_ABORTED` (killed by the
    navigation), and **no `/api/v1/auth/me` request is ever made** by the app.
  - Console during the failing load: repeated `403 (Forbidden)` responses.
  - Reproduced with the service worker unregistered and all caches cleared, so the PWA
    worker (B4) is not the cause.
- **Where it must come from:** the only code that pushes `/login` for app routes is
  `frontend/src/components/auth/role-guard.tsx`:
  `if (loading) return; if (!user) router.push("/login")`. So `useAuth()` is resolving with
  `user == null` and `loading == false` — i.e. the auth query settles without a successful
  `/auth/me` (the `queryFn` swallows every error into `null`, so a 401/403/abort during
  bootstrap is indistinguishable from "signed out").
- **Impact:** users are randomly logged out on refresh/deep link although the session is
  alive; retrying usually renders. This blocks reliable page-by-page verification: on
  several attempts every page (admin, student, parent alike) rendered the login form instead
  of its content, so a full headless page sweep could not be completed with trustworthy
  results.
- **Recommended fix direction:** stop treating an auth-query *error* as "not signed in"
  (surface/retry instead of redirecting), and only redirect to `/login` on a definitive
  401 from `/auth/me`.
- **Status:** **OPEN** — needs a code fix + retest.

## B5 — Sign In clicks silently ignored before hydration (P2, expected Next.js behaviour)

- **Symptom:** in automated browser runs, clicking "Sign In" immediately after the page
  appears did nothing — no request, no navigation, no error.
- **Cause:** the server-rendered shell looks interactive before React hydration; the
  first clicks are swallowed, and a first failed attempt can leave `loading` stuck `true`,
  disabling the button.
- **Impact:** automation flakiness (and a possible one-off annoyance for very fast users).
  Application logic itself is correct once hydrated.
- **Status:** **KNOWN / NOT A PRODUCT BUG.** QA harness drives login with
  `form.requestSubmit(button)` or waits for hydration before clicking.

---

## B7 — `GET /api/v1/subjects` returned 500 on rows with NULL `is_optional` (FIXED)

- **Symptom:** the Academic → Exams page (and anything listing subjects) logged
  `500 /api/v1/subjects`; the page rendered but subject lists were empty.
- **Cause:** `subjects.is_optional` is a **nullable** column (migration `56e806ae8fa1`),
  but `SubjectResponse.is_optional` was declared `bool`. FastAPI raised
  `ResponseValidationError: {'type': 'bool_type', 'loc': ('response', 0, 'is_optional'),
  'msg': 'Input should be a valid boolean', 'input': None}` and the request 500'd with
  `INT_001`. Same bug family as B3.
- **Fix:** `SubjectResponse.is_optional: bool = False` plus a `mode="before"` validator
  coalescing `None → False` (the model's own default).
- **Regression test:** `backend/tests/test_subject_response_null_optional.py` (3 tests).
- **Verification:** 3/3 tests pass; `GET /api/v1/subjects` → **200** with
  `{"name":"Mathematics","code":"MATH-E2E","is_optional":false, ...}`.
- **Status:** **FIXED and verified.**

## B8 — Finance → Payroll page crashed on the paginated payroll envelope (FIXED)

- **Symptom:** `/finance/payroll` hit the Next error boundary with
  `TypeError: (e || []).map is not a function`.
- **Cause:** `GET /payroll-runs` returns `{items, total, page, page_size, total_pages}`,
  but `usePayroll()` passed the envelope straight through and the page called `.map()` on
  it. (The page also sent `limit`, which the endpoint ignores — it uses `page_size`.)
- **Fix:** `usePayroll` now returns `unwrapPaginated(res.data)`; the page requests
  `{ page_size: 200 }`.
- **Verification:** after rebuilding the frontend and re-running the sweep, `/finance/payroll`
  reports `ok 200` with no page errors (previously `ERROR_BOUNDARY`).
- **Status:** **FIXED and verified.**

## B9 — Admin timetable queried `/timetable` with no `section_id` (FIXED)

- **Symptom:** `/admin/timetable` logged `422 /api/v1/timetable` on every load before a
  section was chosen.
- **Cause:** `GET /timetable` requires `section_id` (`Query(...)`), while `useTimetable()`
  fired immediately with `undefined`.
- **Fix:** `useTimetable` is `enabled: !!params?.section_id` — it now waits for a section.
- **Verification:** after the rebuild, `/admin/timetable` sweeps as `ok 200` with no
  `422 /api/v1/timetable` entry (it had one on every earlier run).
- **Status:** **FIXED and verified.**

## B10 — `/semesters` queried without `academic_year_id` (P2, narrowed)

- **Symptom:** `422 /api/v1/semesters` on pages that list semesters before a year is chosen
  (teacher dashboard, admin report cards).
- **Cause:** `GET /semesters` requires `academic_year_id`; two call sites call
  `useSemesters()` with no arguments.
- **Fix (partial):** the hook is now `enabled: !!params?.academic_year_id`, so the 422 noise
  is gone.
- **Fix (complete):** the two call sites now supply the year — the teacher dashboard's
  academic-calendar card scopes `useSemesters` to the year it already displays, and the
  admin report-cards page gained an **Academic Year** selector (defaults to the current
  year, clears the semester choice when changed).
- **Verification:** both pages sweep clean and neither emits `422 /api/v1/semesters`.
- **Status:** **FIXED and verified.**

## Phase C — portal sweeps (every role)

Each role was swept with its own account over its own URL space (see report 03):
teacher 13/13, student 8/8, parent 13/13, registrar 11/11, library 9/9, HR 13/13,
finance 23/23 (as ADMIN), cafeteria 9/9, inventory 12/12, director 15/15 — **126 routes,
zero error boundaries or uncaught exceptions**.

The seven staff-role fixtures (DIRECTOR, REGISTRAR, LIBRARY, HR, CAFETERIA, INVENTORY,
AUDITOR) were added to `scripts/seed-e2e-users.py` (idempotent get-or-create) and seeded into
the demo tenant so those portals could be exercised at all.

## Phase C — page sweep (real browser, admin session)

Harness: `frontend/scripts/qa-admin-sweep.mjs` — logs in once, then visits every route,
recording page exceptions, console errors, failed API responses and error-boundary text.

- **First run (before the fixes): 233/234 routes rendered without errors** — the only real
  failure was `/finance/payroll` (B8, error boundary).
- **Final run (after the B6–B9 fixes and a rebuilt frontend): 233/234**, and the single
  remaining entry `/finance/billing` was a 45 s **navigation timeout**, not a page fault —
  re-tested on its own it loads 200 with no console/page errors, so it is load flakiness of
  the sweep, not a defect. Net: **every route renders without errors.**
- Expected, non-defect responses seen during the sweep:
  - `403 /api/v1/corporate/*` — ADMIN has no corporate role (correct RBAC).
  - `403 /api/v1/licenses/device-changes` — licence management is not an ADMIN permission.
  - `404 /api/v1/teachers/me/students` on `/teacher/dashboard` — ADMIN is not a teacher.
  - `502` bursts on `/installer/status` and two others — these land in the window where the
    backend container was deliberately restarted for the B7 hot-patch.
- 55 routes reported a thin body (<200 chars of text). Spot checks showed these are
  legitimate empty/permission-scoped states, not crashes.

## Aggregate (as of this log)

| ID | Severity | Area | Status |
|----|----------|------|--------|
| B1 | P0 | Auth / cookies | FIXED, verified |
| B2 | P0 | Frontend runtime config | FIXED, verified |
| B3 | P0 | Students API / schema + data | FIXED, verified (3/3 regression tests) |
| B4 | P1 (security-relevant) | Service worker caching | FIXED, verified |
| B5 | P2 | UI hydration timing | Known, not a product bug |
| B6 | P0 | Client auth bootstrap bounced valid sessions to /login | FIXED, verified |
| B7 | P0 | `GET /subjects` 500 on NULL `is_optional` | FIXED, verified |
| B8 | P1 | Finance payroll page crash (paginated envelope) | FIXED, verified |
| B9 | P2 | Timetable 422 before section chosen | FIXED, verified |
| B10 | P2 | Semesters queried without academic year | FIXED, verified |
| B11 | P2 | Windows build path baked into the bundle as API fallback | FIXED, verified |
| B12 | P1 | `/staff` readable by STUDENT/PARENT (no authz gate) | FIXED, verified |
| B13 | P1 | `payments/export-excel` 500 (`Payment.status` missing) | FIXED, verified |
| B14 | P1 | `/student-portal/finance` 500 (`_build_wallet` arity) | FIXED, verified |
| B15 | P0 | Mobile logout revoked nothing (bearer tokens survived) | FIXED, verified |

---

## B11 — Windows build path baked into the production bundle (P2, FIXED)

- **Symptom:** the served JS contained
  `…||"C:/Users/john/AppData/Local/Programs/@codebufffreebuff-desktop/resources/git/api/v1"`
  as the API base-URL fallback — a path on the build machine.
- **Cause:** Git Bash/MSYS converted `--build-arg NEXT_PUBLIC_API_URL=/api/v1` into a
  Windows path in the image build.
- **Impact:** dormant in production because nginx serves `/runtime-config.js` first, but any
  failure to load that script would point the app at a nonexistent local path.
- **Fix:** rebuild with `MSYS_NO_PATHCONV=1 docker build --build-arg NEXT_PUBLIC_API_URL=/api/v1`.
- **Verification:** `grep -rl 'AppData/Local/Programs' /app/.next/static` → 0 matches;
  `localhost:8000` → 0 matches; `/sw.js` still serves `zenova-static-v2`.
- **Status:** **FIXED and verified.**

## B12 — Any authenticated user could list the staff directory (P1, FIXED)

- **Symptom:** `GET /api/v1/staff` and `/staff/{id}` returned **200** for STUDENT and PARENT
  sessions (see the role matrix below). Empty only because this demo school has 0 staff
  profiles; with staff present, every portal user could read names, emails and phones.
- **Cause:** both endpoints depended on `get_current_user` alone — no permission/role guard.
- **Fix:** both now use the existing `require_staff_viewer()` dependency (the same guard that
  keeps PARENT/STUDENT out of the school-wide student roster).
- **Tests:** `backend/tests/test_staff_directory_rbac.py` (10 tests) — PASS.
- **Verification (live):** student `/staff` → 403, admin `/staff` → 200, `/staff/<missing>` → 404.
- **Status:** **FIXED and verified.**

## B13 — Payments Excel export returned 500 (P1, FIXED)

- **Symptom:** `GET /api/v1/payments/export-excel` → 500 INT_001.
- **Cause:** `finance.py` built each row with `p.status`, but `Payment` has no `status`
  column → `AttributeError`.
- **Fix:** the exported state is derived from the ledger link — `"posted"` when
  `journal_entry_id` is set, `"recorded"` otherwise.
- **Tests:** `backend/tests/test_payments_export_status_regression.py` (3) — PASS.
- **Verification (live):** 200, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, 5,150 bytes.
- **Status:** **FIXED and verified.**

## B14 — Student portal finance returned 500 (P1, FIXED)

- **Symptom:** `/api/v1/student-portal/finance` raised
  `TypeError: _build_wallet() missing 1 required positional argument: 'school_id'`.
- **Cause:** the endpoint called `_build_wallet(db, student.id)` while the helper requires
  `(db, student_id, school_id)`; the dashboard call site passed all three.
- **Fix:** pass `current_user.school_id` (the same tenant scope the rest of the query uses).
- **Verification (live, STUDENT session):** 200 with
  `{"student_name":"Abebe Kebede","total_billed":2500.0,"total_paid":2500.0,"outstanding_balance":0.0,…}`.
- **Status:** **FIXED and verified.**

## B15 — Mobile logout revoked nothing (P0, FIXED)

- **Symptom:** `POST /api/v1/auth/logout` with `Authorization: Bearer …` and
  `{"refresh_token": …}` (how the APU app logs out) returned 200, yet the bearer token kept
  working (`/auth/me` 200) and `/auth/refresh` still minted a new session.
- **Cause:** logout only iterated `request.cookies` for `access_token`/`refresh_token`. A
  mobile client sends neither, so zero tokens were blacklisted while the endpoint reported
  success. The repo's `tests/test_mobile_logout_e2e.py` was already red on this.
- **Fix:** collect every presented token (both cookies, the Bearer header, and
  `refresh_token` from an optional JSON body), dedupe, blacklist each `jti`, unregister the
  session.
- **Verification (live):** before → post-logout `/auth/me` **200**, `/auth/refresh` **200**;
  after → `/auth/me` **401 "Token has been revoked"**, `/auth/refresh` **401 "Token has been
  revoked — possible token reuse detected."**
- **Tests:** `tests/test_mobile_logout_e2e.py` 3/3 PASS.
- **Status:** **FIXED and verified.**

---

## Phase C — role matrix (live stack, `http://localhost:8080`)

Only four role accounts exist in this demo database (`zenova_prod`); the other planned role
users (`roledirector`, `roleregistrar`, `rolelibrary`, `rolehr`, `rolecafeteria`,
`roleinventory`, `roleauditor`, `financetest`) are **absent**, so their 401s are missing
fixtures, not defects. Verified by direct SQL on `users`/`roles`.

| Account | Login | Probes |
|---|---|---|
| roleadmin@zenova.app | 200 | `/dashboard/overview` 200 · `/dashboard/trends` 200 · `/auth/me` 200 · `/students` 200 · `/staff` 200 · `/invoices` 200 · `/audit-logs` 200 · `/announcements` 200 |
| roleteacher@zenova.app | 200 | `/dashboard/overview` 200 · `/auth/me` 200 · `/teachers/me/subjects` 200 · `/teachers/me/students` 200 · `/timetable/by-teacher` 200 · `/students` 200 · `/exam-results/marksheet` 422 (requires `subject_id` + `section_id` — correct contract) |
| rolestudent@zenova.app | 200 | `/dashboard/overview` 200 · `/auth/me` 200 · `/student-portal/dashboard` 200 · `/announcements` 200 · `/students` **403** (correct RBAC denial) |
| roleparent@zenova.app | 200 | `/dashboard/overview` 200 · `/auth/me` 200 · `/parent-portal/dashboard` 200 · `/parent-payments/invoices` 200 · `/announcements` 200 |

Notes:
- The login rate limiter is a shared 5/300 s bucket per source IP; the QA harness must clear
  `ratelimit:*` in Redis between accounts (the backend's own `app.core.redis_client` works).
- The UI login form can report "Invalid credentials" when a script fills the fields faster
  than React records them — the credentials themselves are valid (the same call returns 200
  from the page context). This is B5, not an auth defect.
- `/auth/login` is deliberately CSRF-exempt (`CSRF_EXEMPT_PATHS` in
  `backend/app/core/constants.py`), confirmed: a bogus `X-CSRF-Token` still logs in. That is
  correct for a pre-session endpoint and is **not** a vulnerability.
