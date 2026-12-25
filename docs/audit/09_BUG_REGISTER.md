# 09 — Bug Register

Severity: **CRITICAL** (security/data-loss/core), **HIGH** (major feature failure or serious
integrity risk), **MEDIUM** (important with a workaround), **LOW** (minor), **INFO** (improvement
or documentation gap).
Confidence: **CONFIRMED** (reproduced or directly established from code/router behaviour),
**HIGH CONFIDENCE** (strong source evidence, runtime reproduction unavailable), **SUSPECTED**.

Summary: **7 HIGH, 10 MEDIUM, 4 LOW, 3 INFO** — 24 findings. No CRITICAL finding was established.

| ID | Sev | Conf | Title |
|---|---|---|---|
| ZEN-001 | HIGH | CONFIRMED | Student Excel export is unreachable (route shadowed) |
| ZEN-002 | HIGH | CONFIRMED | Device-changes list is unreachable (route shadowed) |
| ZEN-003 | MEDIUM | CONFIRMED | `PATCH /teachers/me` is unreachable (route shadowed) |
| ZEN-004 | HIGH | CONFIRMED | Control Center audit log ordering is nondeterministic; suite flake |
| ZEN-005 | HIGH | HIGH CONFIDENCE | Control Center ships a default License-Server admin password |
| ZEN-006 | MEDIUM | CONFIRMED | Public self-registration accepts arbitrary school ids |
| ZEN-007 | HIGH | CONFIRMED | "View-only outside school network" control is never wired |
| ZEN-008 | MEDIUM | CONFIRMED | Page authorisation trusts forgeable role cookies |
| ZEN-009 | MEDIUM | CONFIRMED | Form controls are not label-associated (a11y) |
| ZEN-010 | MEDIUM | CONFIRMED | No email/format validation, frontend or backend |
| ZEN-011 | MEDIUM | CONFIRMED | Four implemented features have no navigation entry |
| ZEN-012 | HIGH | CONFIRMED | Backup deletion is a single unconfirmed click |
| ZEN-013 | LOW | CONFIRMED | Rate limiter is non-atomic; auth limits fail closed on Redis outage |
| ZEN-014 | LOW | HIGH CONFIDENCE | `python-jose` 3.3.0 advisories; uncaught `JWKError` → 500 |
| ZEN-015 | HIGH | CONFIRMED | Invoice committed before student validation; untyped lines → 500 |
| ZEN-016 | MEDIUM | CONFIRMED | Negative payment amounts accepted |
| ZEN-017 | MEDIUM | CONFIRMED | Installer creates a superuser with an unvalidated password |
| ZEN-018 | MEDIUM | CONFIRMED | Corporate models have no tenant column |
| ZEN-019 | LOW | CONFIRMED | `/settings` PUT stores arbitrary JSON |
| ZEN-020 | LOW | CONFIRMED | `/nfc/public/lookup` is an unauthenticated enumeration oracle |
| ZEN-021 | MEDIUM | CONFIRMED | Only 1 of the 8 modules named in `AGENTS.md` has a feature flag |
| ZEN-022 | INFO | CONFIRMED | Local dev DB is one migration behind head; 3 no-op downgrades |
| ZEN-023 | INFO | CONFIRMED | Documentation contradicts implementation in 9 verified places |
| ZEN-024 | INFO | CONFIRMED | 20 reachable legacy pages duplicate modern pages |

---

## ZEN-001 — Student Excel export is unreachable

- **Severity / confidence:** HIGH / CONFIRMED
- **Evidence:** `backend/app/api/v1/endpoints/students.py:112` declares
  `GET /students/{student_id}`; `:277` declares `GET /students/export-excel`. Starlette matches
  in declaration order. Router-level proof (no DB, no server):
  `GET /api/v1/students/export-excel → ('get_student', '/api/v1/students/{student_id}')`.
  Of all 291 static routes (re-verified 2026-10-26: 424 `APIRoute`s, 291 static), this is one
  of exactly three unreachable ones.
- **Consumers:** `frontend/src/app/(registrar)/registrar/students/page.tsx:19`,
  `(registrar)/registrar/students/import/page.tsx:74`, `(admin)/admin/exports/page.tsx:12`.
- **Repro (when a stack is available):** log in as REGISTRAR → Students → click Export.
  Request `GET /api/v1/students/export-excel` returns **404 `{"detail":"Student not found"}`**
  (the handler receives `student_id="export-excel"`).
- **Expected:** a spreadsheet download.
- **Actual:** 404; no export from the students list, the import page, or the export centre.
- **Impact:** documented feature completely broken for registrar/admin; users cannot get data out.
- **Recommended fix:** move the static route above the parameterised route (or make the parameter
  typed, e.g. `{student_id:uuid}`) and add a guard test that asserts every static route resolves
  to itself.
- **Dependencies:** none. **Regression risk:** low (route ordering only).
- **Verification:** router-resolution test green; `GET /students/export-excel` returns 200 with an
  `xlsx` content type against a seeded stack.

## ZEN-002 — Device-changes list is unreachable

- **Severity / confidence:** HIGH / CONFIRMED
- **Evidence:** `licenses.py:81` declares `GET /licenses/{license_id}` before
  `GET /licenses/device-changes` at `:163`. Router proof:
  `GET /api/v1/licenses/device-changes → get_license` → 404 `License not found`.
- **Consumers:** `frontend/src/services/api.ts:495` (`licenseService.deviceChanges`), pages
  `/admin/device-changes` and `/super-admin/device-changes` (nav entries
  `config/navigation.ts:37,85`).
- **Expected:** list of pending device-change requests.
- **Actual:** 404, so both pages show an error/empty state permanently.
- **Impact:** an anti-piracy/device-review feature is visible in navigation but unusable.
- **Fix:** same ordering fix; also check the sibling routes
  `/licenses/device-changes/history` and `/history/all` (currently reachable because they are
  multi-segment).
- **Verification:** router test + page loads rows for a seeded request.

## ZEN-003 — `PATCH /teachers/me` is unreachable

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence:** `teachers.py:72` `PATCH /teachers/{teacher_id}` precedes `:237`
  `PATCH /teachers/me`; router proof returns `update_teacher`.
- **Consumers:** none found in `frontend/` or `mobile-app/` (mobile uses
  `GET /teachers/me/profile`), so this is dead code today, but any future self-service edit will
  silently 404.
- **Fix:** ordering (or remove the unused endpoint deliberately).

## ZEN-004 — Control Center audit ordering is nondeterministic

- **Severity / confidence:** HIGH / CONFIRMED (reproduced)
- **Evidence:** `control-center/backend/app/services/audit.py:33-41` orders only by
  `created_at.desc()`; `app/models/audit_log.py:18` uses `server_default=func.now()`
  (second precision on SQLite). Three events written in the same second tie.
  Full-suite run: `1 failed, 96 passed` —
  `test_audit_and_lifecycle.py:100 assert events[0]["action"] == "license.revoke"` got
  `'license.suspend'`. The **same test passes in isolation** (re-verified), and a **repeat of the
  identical full-suite command passed 97/97** — so the failure is intermittent and order/timing
  dependent (1 failure in 2 full runs).
- **Expected:** newest event first, deterministically.
- **Actual:** ambiguous ordering within a second; the audit UI and the test both read the wrong
  "latest" row.
- **Impact:** operators auditing licence actions can be shown a stale event; CI on a clean
  checkout **intermittently** fails (a real failing suite in the tree, not caused by the audit).
- **Fix:** add a monotonic tiebreaker — a bigint sequence column (or order by
  `created_at DESC, id DESC` with a monotonic id, or store microsecond timestamps).
- **Verification:** full CC suite green **repeatedly** (≥3 consecutive runs), and a test that
  inserts 3 events with identical timestamps and asserts insertion order is preserved.

## ZEN-005 — Control Center default License-Server password

- **Severity / confidence:** HIGH / HIGH CONFIDENCE
- **Evidence:** `control-center/backend/app/config.py:24`
  `license_server_admin_password: str = "ChangeMe123!"`; production validation at `:42-62`
  checks `secret_key` and `super_admin_password` only. The value is used to log into the
  License Server (`app/services/license_server_service.py:28`).
- **Impact:** a production CC that never sets this env var authenticates to the licence authority
  with a value published in source. The License Server itself rejects `dev-` defaults but not
  this string.
- **Fix:** fail fast in production when the value is unset/default/short; add it to
  `.env.cc.example`; rotate on next deploy.
- **Verification:** startup aborts with a clear message when unset in `ENVIRONMENT=production`;
  a test asserts the guard.

## ZEN-006 — Public self-registration accepts arbitrary school ids

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence:** `POST /api/v1/auth/register` is unauthenticated
  (`backend/app/api/v1/endpoints/auth.py:320-370`), takes `RegisterRequest` with
  `school_id`/`branch_id` (`schemas/auth.py:18-20`) and passes them into `create_user`.
  Only `role_id` is restricted (`PARENT`/`STUDENT`). No email verification, no licence/school
  existence check, no invitation token.
- **Impact:** unlimited low-privilege accounts can be created against any known school id (or none);
  account enumeration/spam; unverified identities in the user table. Data exposure is limited —
  a self-registered user has no linked `Parent`/`Student` profile, so portal endpoints return
  "not linked".
- **Fix (product decision required):** either delete the endpoint for school-mode installs,
  require an enrolment/invite code, or restrict it to `PARENT` with an existing student link and
  email verification.
- **Verification:** endpoint returns 403/removed; test asserts no account is created without an
  invite.

## ZEN-007 — "View-only outside the school network" is never wired

- **Severity / confidence:** HIGH / CONFIRMED
- **Evidence:** `core/auth_deps.py:119` defines `require_inside_network()`; `api/v1/deps.py:45`
  re-exports it; **no endpoint uses it** (`grep -rn require_inside_network backend/app` returns
  only the definition and the re-export). `settings.trusted_networks` therefore has no effect,
  even though `docs/README.md` lists the rule ("Local staff become View Only outside school
  network") as a core rule and `permissions.has_permission` implements view-only semantics.
- **Impact:** a documented security control is absent; staff can use the ERP with full write
  permissions from outside the school LAN.
- **Fix:** attach the dependency (router-level for write routes, or a middleware that sets
  `is_view_only` before permission checks) and add tests for inside/outside cases. Note that
  `get_client_ip` only trusts `X-Forwarded-For` from `TRUSTED_PROXIES`.
- **Verification:** with `TRUSTED_NETWORKS=10.0.0.0/8`, a write from outside the range returns
  403 "view only"; the same write inside returns 200; both asserted by tests.
- **Status — SHIPPED (T-15, 2026-10-27):** the check now lives in `get_current_user`, the single
  authenticated path every route resolves through, instead of being attached per route (which is
  how it went missing). With `TRUSTED_NETWORKS` set, `POST`/`PUT`/`PATCH`/`DELETE` from outside
  raise 403 `"View only mode: changes are only allowed from the school network"`; reads stay
  available. Pre-fix probe with `TRUSTED_NETWORKS=10.0.0.0/8`, write from `203.0.113.9`: the
  dependency returned the user — allowed.
- **Second defect found while fixing:** `has_permission` returned `True` for `is_superuser` before
  checking `is_view_only`, so the flag could never restrict SUPER_ADMIN. Ordering corrected; the
  flag retains `.view`/`.read`/`.list` permissions and denies the rest.
- **Operational note:** startup now warns when `TRUSTED_NETWORKS` is set but `TRUSTED_PROXIES` is
  empty — behind the compose nginx every request looks like it comes from the proxy, so every
  write would be refused. `X-Forwarded-For` is only honoured from a trusted proxy, so header
  spoofing cannot bypass the rule (both cases tested).
- **Tests:** `backend/tests/test_view_only_network_guard.py` (19).`TRUSTED_NETWORKS` unset remains
  a no-op, and an undeterminable client address is treated as inside rather than locked out.

## ZEN-008 — Page authorisation trusts forgeable role cookies

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence:** `frontend/src/proxy.ts:96-99` derives `allRoles` from the `user_role` /
  `user_roles` cookies; those cookies are issued `httponly=False`
  (`backend/app/api/v1/endpoints/auth.py:467-481`) and set client-side by
  `auth-context.tsx:160-165` (`document.cookie = user_role=…`). No signature or server lookup.
- **Impact:** a user with any valid session can set `user_role=ADMIN` and render admin **screens**
  (client bundles, nav, empty/error states). Every API call is still authorised server-side, so
  no record is read or written — this is defence-in-depth erosion, not a breach.
- **Fix options:** derive roles server-side during rendering (call `/auth/me` in the middleware
  or a layout), or sign the role cookie; at minimum stop writing it from JS.
- **Verification:** forging the cookie yields only a redirect/permission-denied page.
- **Status — SHIPPED (T-16, 2026-10-27):** the middleware now derives roles from the signed,
  HttpOnly `access_token` JWT (`frontend/src/lib/session-roles.ts`), and `setActiveRole` no longer
  writes a cookie. Access tokens carry a `roles` list (all four mint sites: password login,
  refresh, MFA login, WebAuthn) so multi-role accounts keep working without the `user_roles`
  cookie. The audit's `httponly=False` evidence was accurate for **`webauthn.py:150-151`** but not
  for `_set_session_cookies` (which already used `HttpOnly`); the WebAuthn pair is now `HttpOnly`
  too, since nothing client-side reads it. Pre-fix behaviour (restoring HEAD's derivation): a
  TEACHER token plus a forged `user_role=ADMIN` was admitted to `/admin/students`; after the fix it
  is routed to `/teacher/dashboard`. Residual ceiling, unchanged by design: the middleware does
  not verify signatures — the API does on every call — so a hand-crafted token renders only a
  shell whose data calls are refused. Tests: `frontend/src/test/sessionRoles.test.ts` (15, incl.
  real `proxy()` runs) and `backend/tests/test_access_token_roles.py` (6).

## ZEN-009 — Form controls are not label-associated (a11y)

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence (measured):** 242 `<Input>` usages, 56 with `id`, 2 with `aria-label`, **0** implicitly
  wrapped in a `<label>`, 41 `htmlFor` attributes in total; 59 raw `<select>` with 5 `id`s;
  112 `<Label>`; **0** `aria-invalid`. Pattern example:
  `frontend/src/app/(registrar)/registrar/students/new/page.tsx:40-75` renders
  `<label>{label}</label>` followed by `<Input name=…>` with no `id`/`htmlFor`.
- **Impact:** screen-reader users cannot tell what most fields are; clicking a label does not
  focus the field; validation errors cannot be attached to the control.
- **Fix:** add `id`/`htmlFor` (or `aria-labelledby`) in the shared `Field` helpers and
  `components/ui/*`; set `aria-invalid` + `aria-describedby` on error; add a lint rule or a
  component test that enforces it.
- **Verification:** an axe-core/`jsdom` test over the top 10 form pages reports 0
  "form field has no accessible name" violations.
- **Status — PARTIALLY SHIPPED (T-18, 2026-10-27):** the ten screens placed under test now report
  **0** unlabeled controls: `login`, `activate/main`, `activate/admin`, `(admin)/admin/school`,
  `(registrar)/registrar/students/new`, `(teacher)/teacher/profile`, `(parent)/parent/profile`,
  `(super-admin)/super-admin/settings`, `(finance)/finance/invoices/new`,
  `(director)/director/directors/new`. Before the fix those seven unlabeled screens carried **62**
  controls with neither an `id` nor an `aria-label`; `login` was already clean. Labels now carry
  `htmlFor` with per-screen ids, unlabelled controls (registrar parent search, the activate admin
  block) carry `aria-label`, and the two super-admin switches use `aria-labelledby` + `aria-pressed`
  because they are buttons rather than fields. `aria-invalid` is set from the registrar `Field`
  helper's `form.errors`; `aria-describedby` is **not** wired because no screen in this set renders
  per-field error text yet. `frontend/src/test/formLabelAssociation.test.ts` enforces four rules
  (label associated, control named, `htmlFor` resolves, ids unique) as a static source scan — an
  axe/jsdom replacement was rejected because these screens need providers plus an authenticated
  session; the test is not vacuous, its first run failed 6 assertions and named the tags.
  The test now covers **12** screens / **48** assertions. Two were added on 2026-10-27:
  `(admin)/admin/students/register` (19 label pairs got `htmlFor`/`id`, its placeholder-only parent
  search an `aria-label`, its result radio a per-row id — 21 controls) and `(admin)/admin/setup`
  (13 controls across the 5-step wizard; repeated rows use index-scoped ids). In `admin/setup` two
  `<label>Class</label>` elements were **not** labeling anything — they sat above a `<p>` showing the
  chosen class — and became `<span>`s rather than acquiring a fake `htmlFor`.
  **Residual backlog (measured 2026-10-27, after both screens):** controls in `frontend/src/app`
  with no `id`, `aria-label` or spread-props name — **253 in 77 files**; labels with no `htmlFor` —
  **171 in 55 files**. Largest: `(corporate)/corporate/card-design` (12),
  `(inventory)/inventory/purchases` (10), `(legacy)/academic/timetable-editor` (8). Add each screen
  to the test's `FORMS` list as it is fixed; the scan is an ad-hoc `python` walk of
  `frontend/src/app`, not a tracked script.

## ZEN-010 — No email/format validation anywhere

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence:** frontend has **0** `type="email"` and **0** `pattern` attributes; backend types
  email as plain `str` (`LoginRequest.email`, `RegisterRequest.email`,
  `SchoolCreateRequest.email`, `SetupAdminRequest.email`, `InitializeSuperAdminRequest.email`).
- **Impact:** malformed addresses are accepted and stored; password-reset/recovery by email can
  never work for them; downstream mail (SMTP/Telegram) would fail silently.
- **Fix:** `EmailStr` in the schemas that represent real addresses (with `email-validator`
  already a transitive dependency — verify before adding), `type="email"` + `autoComplete` in
  the login/registration forms.
- **Verification:** `POST /auth/register` with `"not-an-email"` returns 422; the login form
  blocks a malformed address client-side.
- **Status — SHIPPED (T-11, 2026-10-27):** `EmailStr` is now declared on `RegisterRequest`,
  `SchoolCreateRequest`, `BranchCreateRequest`, `SetupAdminRequest`, `SetupInitializeRequest`,
  `ActivateInitializeRequest` and the three installer init requests; `email-validator` was already
  a declared dependency (2.3.0 resolved). Malformed values are 422 at the boundary (covered in
  `test_installer_input_validation.py`). Login fields gained `autoComplete`; the identifier
  already switched to `type="email"` in email mode and stays `str` server-side because it also
  accepts an employee ID.
  **Evidence correction:** the "frontend has 0 `type="email"`" line above is stale — a grep on
  2026-10-27 found `type="email"` on every email input (installer, super-admin, director, staff,
  corporate, activate, forgot-password, school create). Only the login identifier was missing
  `autoComplete`.
- **Still open:** `LoginRequest.email` (dual-purpose, intentional) and the corporate/inventory
  contact-address schemas, which are not account identity.

## ZEN-011 — Four implemented features have no navigation entry

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence:** `frontend/src/config/navigation.ts` has 151 `href` entries; a scan of all 244
  page routes found exactly four non-public, non-legacy routes with **zero inbound links**
  (no nav entry, no `href`, no `router.push`): `/admin/password-recovery`,
  `/super-admin/backups`, `/platform/admin`, `/platform/services`.
- **Impact:** the entire backup UI (create/download/delete) and the offline password-recovery
  admin workflow are unreachable by clicking. Operators will conclude the features do not exist.
- **Fix:** add the nav entries with the correct permission gates (and confirm platform pages are
  intended to be exposed; otherwise delete them deliberately).
- **Verification:** a route-reachability test extended to assert "every non-public page has at
  least one inbound link".

## ZEN-012 — Backup deletion is a single unconfirmed click

- **Severity / confidence:** HIGH / CONFIRMED
- **Evidence:** `frontend/src/app/(super-admin)/super-admin/backups/page.tsx:86-90` — the trash
  `Button` calls `handleDelete(b.filename)` directly; no `ConfirmDialog` (which exists in
  `components/ui/confirm-dialog.tsx` and is used in 6 other files). The table also has no
  `overflow-x` wrapper.
- **Impact:** one misclick permanently deletes a database backup — an irreversible action on the
  most valuable artefact in the system.
- **Fix:** confirm before delete (and ideally a server-side soft-delete/`?confirm=true` contract).
- **Verification:** clicking delete opens a dialog; cancelling performs no request; a test covers it.

## ZEN-013 — Rate limiter is non-atomic; auth limits fail closed

- **Severity / confidence:** LOW / CONFIRMED
- **Evidence:** `backend/app/core/rate_limit.py:60-72` performs `redis.get` then `setex`/`incr`
  (a read-modify-write race; the module docstring says "atomic Redis INCR"). Auth/login limits use
  `fail_closed=True` (`:99-101`), so a Redis outage returns 503 for **all** logins.
- **Impact:** small burst overshoot under concurrency; total login outage whenever Redis is down.
  The fail-closed choice is defensible for brute-force resistance but should be an explicit
  operational decision with an alert.
- **Fix:** use `INCR` + `EXPIRE NX` (or a Lua script) for atomicity; document the fail-closed
  trade-off in `docs/OPERATIONS_MANUAL.md` and alert on the 503 rate.

## ZEN-014 — `python-jose` advisories; uncaught `JWKError`

- **Severity / confidence:** LOW / HIGH CONFIDENCE
- **Evidence:** `backend/requirements.txt:8` pins `python-jose[cryptography]==3.3.0`; published
  advisories for algorithm confusion and JWE handling are fixed in **3.4.0** (confirm with
  `pip-audit`; no advisory service was reachable during this audit).
  `auth_service.decode_token` passes `algorithms=["RS256","HS256"]` and catches only `JWTError`;
  a token with `alg: HS256` while RSA keys are configured raises `JWKError`, which is **not**
  caught → 500.
- **Mitigating evidence (verified experimentally):** an HS256 token HMAC-signed with the RSA
  public key is rejected by jose (`JWKError: … asymmetric key … should not be used as an HMAC
  secret`). **No auth bypass.**
- **Fix:** upgrade to `python-jose>=3.4.0`, decode with a single expected algorithm, and catch
  `JOSEError` → 401.
- **Verification:** crafted `alg` tokens return 401 (not 500); `pip-audit` clean for jose.
- **Status — SHIPPED (T-13, 2026-10-27):** `decode_token` now pins one algorithm per attempt and
  catches `JOSEError`; a hand-forged `alg: HS256` token produces **HTTP 401** through the auth
  dependency (pre-fix: **500**, and a legitimate HS256 token also 500'd after a key rollout).
  `backend/tests/test_token_decode_hardening.py` (11) covers both, plus DER-key confusion.
  **Correction to the acceptance criterion above:** the advisories are *not* all fixed in 3.4.0.
  OSV (`api.osv.dev`, since `pip-audit`'s resolver fails here) reports 7 advisories for 3.3.0 and
  still 2 IDs for 3.4.0/3.5.0 — one issue, `GHSA-3qf3-8w2g-rqmx` / CVE-2024-33663 /
  CVE-2026-85394, `last_affected: 3.5.0`, i.e. **no released python-jose is clean**, so a clean
  `pip-audit` for jose is unreachable. The advisory's precondition (algorithms left unspecified) is
  removed by this fix and the DER bypass is regression-tested; eliminating the advisory itself
  needs a move to PyJWT (tracked as follow-up, not done here).

## ZEN-015 — Invoice committed before student validation; untyped lines

- **Severity / confidence:** HIGH / CONFIRMED
- **Evidence:** `backend/app/services/finance_service.py:289-318`: total is computed from
  `line["amount"]`, invoice + lines are inserted, `db.commit()` at `:309`, and only afterwards
  is the student resolved (`:316`) with `NotFoundException` on failure — **after** the commit.
  `InvoiceCreate.lines: list[dict]` (`schemas/finance.py:132`).
- **Impact:** (a) an invoice row persists for a non-existent or foreign `student_id` while the
  API returns 404 — orphan financial data; (b) a line missing `description`/`amount`, or a
  non-numeric amount, raises `KeyError`/`InvalidOperation` → 500 with no input feedback.
- **Fix:** validate the student (same school) and each line (`description: str`,
  `amount: Decimal > 0`) **before** any write, inside one transaction; type `InvoiceLineCreate`.
- **Verification:** tests for unknown student (404, **no row created**), cross-school student
  (404, no row), missing `amount` (422), `"amount": "abc"` (422).

## ZEN-016 — Negative payment amounts accepted

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence:** `PaymentCreate.amount: Decimal` with no constraint (`schemas/finance.py:153`);
  `record_payment` adds it to `invoice.paid_amount` with only an upper-bound guard
  (`finance_service.py:407-414`).
- **Impact:** a finance user (or a crafted request) can reduce a paid balance, write a negative
  payment and post a matching journal entry — silent financial misstatement.
- **Fix:** `amount: Decimal = Field(gt=0, max_digits=15, decimal_places=2)`; assert `> 0` in the
  service as well; reject refunds through this endpoint (a refund model exists).
- **Verification:** `-50` → 422; `0` → 422; a refund flows through the refund path only.

## ZEN-017 — Installer creates a superuser with an unvalidated password

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence:** `backend/app/schemas/installer.py:12-17` — `password: str` with no constraints;
  `installer.py:167-232` hashes it directly and sets `is_superuser=True`.
- **Impact:** the most privileged account may be created with `"1"`. (Master key + valid
  SUPER_ADMIN licence are still required, so this is a quality/security-strength issue, not an
  open door.)
- **Fix:** reuse `validate_password_strength`, add `min_length=12`, and validate the email.
- **Verification:** installer returns 400 for a weak password.
- **Status — SHIPPED for the installer (T-11, 2026-10-27):** all three `installer_init_*`
  endpoints call `_require_strong_password` first — ≥12 characters plus the shared
  `validate_password_strength` rules — before `_ensure_roles`, any `db.add` or licence binding, so
  a rejected install writes nothing. `installer.py` also refuses a branch `admin_password` given
  without an `admin_email` (previously discarded silently). Tests:
  `backend/tests/test_installer_input_validation.py` (21).
- **Status — SHIPPED for the public activation flows (follow-up, 2026-10-27):**
  `activate_initialize` and `initialize_main` now call the same shared
  `validate_privileged_password` (`app/core/security.py`: 12-character floor + the everyday
  rules) before the "already activated" query and before any insert. **Correction to this
  entry's severity framing:** those schemas already had `Field(min_length=8)`, so `"1"` was
  already a 422 there; the real gap was *long but trivial* passwords — `alllowercase1`
  (13 characters, no complexity) was accepted and hashed as the password of the account that owns
  the school. Pre-fix probe returned `409 'System already activated'`, never a password error.
  Tests: `backend/tests/test_activation_password_validation.py` (10). Intentional exceptions: the
  authenticated `create_employee` (temporary credential, `must_change_password=True`) and the
  auto-generated branch director password.

## ZEN-018 — Corporate models have no tenant column

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence:** `backend/app/models/corporate_department.py`,
  `corporate_employee.py` — no `school_id`; access is only role-gated (`corporate.py`, 9 routes).
  Documented in `docs/KNOWN_LIMITATIONS.md` §1.
- **Impact:** one permission mistake (or a future endpoint) exposes corporate data globally;
  there is no data-level isolation to fall back on.
- **Fix:** migration adding `school_id` (nullable + backfill + NOT NULL), filter in
  `corporate_service`, and migrate existing rows to the owning school.
- **Status — CLOSED by decision, no schema change (2026-10-27, T-17):** the product answer is
  **platform-scoped** — corporate accounts belong to ZENOVA, the platform is the tenant, and role
  gating *is* the isolation. `docs/KNOWN_LIMITATIONS.md` Limitation 1 was rewritten from "cannot be
  solved now" into this decision, including what per-school corporate accounts would require if
  they are ever wanted. The investigation below is kept because it explains why the audit's
  original fix (`school_id` + filter by the caller's school) was not implemented.
- **Original investigation (why a migration was not written):** the proposed fix
  conflicts with how the feature is wired. Every corporate route is gated to the **platform**
  roles `ZENOVA_CORPORATE_ADMIN` and `SUPER_ADMIN` (`corporate.py: CORPORATE_ROLES`), and those
  accounts have no `school_id` — filtering by `current_user.school_id` would return nothing for
  the only roles allowed to call the API. `docs/KNOWN_LIMITATIONS.md` §1 proposes a different
  model again (backfill to a designated "global"/"corporate" pseudo-school), whose isolation is
  nominal unless several corporate entities exist. Three coherent options, materially different:
  (a) platform-scoped — keep role gating, document that the platform *is* the tenant, no
  migration; (b) sentinel corporate school — add `school_id` NOT NULL backfilled to one pseudo
  school (isolation becomes real only if more than one exists); (c) per-school corporate module —
  real `school_id` scoping, but the permission matrix, nav and console become per-school, a
  product change. **No migration was written**, because any of the three would put the wrong
  meaning into existing rows.
- **What is now pinned regardless of the choice:** `backend/tests/test_corporate_tenant_scope.py`
  (14) asserts every corporate route carries a role dependency, that school-level roles
  (ADMIN/DIRECTOR/REGISTRAR/FINANCE/TEACHER/AUDITOR/HR) get **403**, that only the two platform
  roles are admitted, and records the absent column + unscoped service signatures so a later
  migration must update the expectations deliberately.

## ZEN-019 — `/settings` PUT stores arbitrary JSON

- **Severity / confidence:** LOW / CONFIRMED
- **Evidence:** `settings.py` (2 routes) accepts a free-form body stored in
  `SchoolSettings.settings_json` (known limitation §2).
- **Impact:** unvalidated configuration keys; a typo silently becomes "configuration".
- **Fix:** typed settings schema with allow-listed keys.

## ZEN-020 — `/nfc/public/lookup` enumeration oracle

- **Severity / confidence:** LOW / CONFIRMED
- **Evidence:** `nfc.py` public route (unauthenticated — one of the 47 public routes) returning
  whether a UID exists (known limitation §4).
- **Impact:** card UIDs can be enumerated.
- **Fix:** require an API key/HMAC for hardware readers, or rate-limit per IP aggressively.

## ZEN-021 — Feature flags: 1 of 8 named modules

- **Severity / confidence:** MEDIUM / CONFIRMED
- **Evidence:** `backend/app/api/v1/endpoints/features.py` returns `{chapa, push}`;
  `frontend/src/hooks/use-features.ts` supports only those two. `AGENTS.md` requires
  `FEATURE_<NAME>` for Chapa, Telebirr, NFC, QR, Library, Cafeteria, AI Assistant and SMS.
  NFC/QR/import are instead licence-gated (runtime), which is a different control.
- **Impact:** of the eight modules named in `AGENTS.md` (Chapa, Telebirr, NFC, QR, Library,
  Cafeteria, AI Assistant, SMS Gateway) only **Chapa** has a flag (`push` is an extra, not on that
  list). "Show the menu entry as Coming Soon and reject API calls" therefore cannot be done for
  most optional modules; disabling one requires removing code rather than flipping a flag.
- **Fix:** add `feature_<name>` settings + `/config/features` keys + `useFeatures()` fields +
  nav gating, defaulting to `false`; keep the licence gate as a second layer.

## ZEN-022 — Local dev DB behind head; three no-op downgrades

- **Severity / confidence:** INFO / CONFIRMED
- **Evidence:** `alembic heads` → single head `g7h8i9j0k1l2`; `alembic current` → `f1b0c3d4e5f6`
  (one behind). Three migrations have a bare `pass` downgrade:
  `3f5a9c1d2e4b` (enum values), `b4c5d6e7f8a0` (NFC UID hashing), `fe06878765f8` (merge node).
- **Impact:** environment drift; the two irreversible migrations violate the documented
  "every migration must be reversible" rule and should say so explicitly.

## ZEN-023 — Documentation contradicts implementation (9 places)

See `01_PROJECT_AND_REQUIREMENTS.md` §4 (C1–C9): licence authority owner, demo credentials,
WebSocket status, installer story, view-only rule, test counts, tenant contextvar, etc.

## ZEN-025 — Correcting a mark gives no feedback (fixed)

- **Severity / confidence:** MEDIUM (mobile UX, silent failure) / CONFIRMED
- **Evidence:** `mobile-app/src/screens/TeacherPortal.tsx` — `AttendanceView` holds one
  `error`/`message` pair but rendered it only inside the `mode === "mark"` branch. `fix()`
  set `t("markFixed")` (and 403/failure messages) that were never mounted, so a teacher
  correcting a mark saw nothing happen, and a rejected correction was completely silent.
- **Fix:** the feedback line is rendered above both modes, so "Mark corrected.", the
  attendance-window message and transport errors appear in fix mode too. Covered by
  `TeacherPortal.test.tsx` ("fix mode lists today's marks and corrects one").

## ZEN-026 — MFA confirmations on the security screen were never rendered (fixed)

- **Severity / confidence:** MEDIUM (mobile UX, silent success) / CONFIRMED
- **Evidence:** `mobile-app/src/screens/SecurityScreen.tsx` — `handleVerifyCode` sets
  `t("mfaEnabledSuccess")` and `handleRegenerate` sets `t("codesRegenerated")`, but both then
  move to `phase === "codes"`, whose card rendered only the title, hint, codes and Done. The
  success text lived in the `phase === "idle"` panel, which is unmounted at that moment — and
  `handleFinish` clears `success` before returning to it. Both strings were unreachable.
- **Fix:** the success/error line is rendered inside the backup-codes card, so enabling and
  regenerating confirm themselves next to the codes they produced. Covered by
  `SecurityScreen.test.tsx` ("a six-digit code enables…", "regenerating shows the new codes…").

## ZEN-027 — A failed security-status read rendered an empty screen (fixed)

- **Severity / confidence:** MEDIUM (mobile UX, dead end) / CONFIRMED
- **Evidence:** `mobile-app/src/screens/SecurityScreen.tsx` — `loadStatus()` sets `error`, but the
  error was rendered only inside the `status && phase === "idle"` panel. When `/auth/me` failed,
  `status` stayed `null`, so the whole panel (including the language setting) disappeared: the
  teacher saw a bare header with no message and no way to retry.
- **Fix:** a `!loading && !status` card renders the failure with a `Retry` that re-runs the read.
  Covered by `SecurityScreen.test.tsx` ("a status that cannot be loaded says so and can be retried").

## ZEN-024 — 20 reachable legacy pages duplicate modern pages

See `02_FRONTEND_UI_UX_AUDIT.md` §7. `RouteReachability.test.ts` allowlists 11 legacy prefixes as
unreachable; the rest remain reachable and duplicate finance/students/inventory/library/cafeteria/HR
workflows with different UI and validation.
