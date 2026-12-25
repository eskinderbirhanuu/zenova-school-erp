# 11 — Test and Coverage Summary

All commands below were executed during this audit from the repository root unless a `cd` is
shown. Exit codes are the ones observed. No source file was modified.

## 1. Executed suites

| # | Command | Result | Exit |
|---|---|---|---|
| 1 | `cd backend && ../.venv312/Scripts/python.exe -m pytest tests/ -q --no-header -p no:cacheprovider` | **715 passed**, 6 warnings, 135 s (56 test modules, 706 `def test_` + parametrizations) | 0 |
| 2 | `cd frontend && npx vitest run` | **138 passed** in 18 files, 191 s | 0 |
| 3 | `cd frontend && npx tsc --noEmit` | no output (clean) | 0 |
| 4 | `cd mobile-app && npm test` (`node --test src/**/*.test.ts`) | **288 passed**, 0 failed, 18 s | 0 |
| 5 | `cd mobile-app && npm run typecheck` | no output | 0 |
| 6 | `cd mobile-app && npm run typecheck:tests` | no output | 0 |
| 7 | `cd control-center/backend && ../../.venv312/Scripts/python.exe -m pytest tests/ -q` | **96 passed, 1 failed** — `test_audit_and_lifecycle.py::test_license_lifecycle_is_audited` (`assert 'license.suspend' == 'license.revoke'`). A repeat of the *same* command gave **97 passed**, so the suite is **flaky**: 1 failure in 2 full runs (ZEN-004) | **1** (0 on repeat) |
| 8 | same test file, single test in isolation | **1 passed** → proves order/timing dependence (ZEN-004) | 0 |
| 9 | `cd license-server && ../.venv312/Scripts/python.exe -m pytest tests/ -q` | **27 passed** | 0 |
| 10 | `.venv312/Scripts/python.exe scripts/audit-fe-api-wiring.py` | 258 frontend call sites, 424 backend routes, 0 mismatched, 1 unresolved dynamic (`${BASE_URL}/auth/refresh` → exists) | 0 |
| 11 | `python -m alembic heads` / `alembic current` | 1 head `g7h8i9j0k1l2`; DB at `f1b0c3d4e5f6` (1 behind) | 0 |

> Note on #2: a first attempt used `vitest run --reporter=basic`, which failed with `ERR_LOAD_URL`
> because that reporter no longer exists in this vitest version. That was **my invocation error**,
> not a product failure; the plain run (#2) is the recorded result.
>
> Note on #4: after this measurement the mobile suite gained a React test-renderer
> harness (`mobile-app/scripts/test/react-harness.ts`) with tests for the four
> modules it unlocks — `useCachedResource`, `useAppFonts`, `useReducedMotion`,
> `push` — and a `.tsx` transpile hook, so a real screen is now rendered and
> asserted (`UpdateRequiredScreen`, `AnnouncementsScreen`, `NotificationsScreen`,
> `ParentPortal`, `StudentPortal` — dashboards, finance, receipts and pay flow —
> `TeacherPortal`: roster, timetable, attendance mark/fix/queue and marksheet —
> `QrScanScreen`: camera permission states, scan/verify, marking outcomes,
> refusals and failures — `MFAScreen`: verify, setup bootstrap with QR and
> manual secret, backup codes and failures — `SecurityScreen`: status load
> and retry, MFA enable with QR/secret, code confirm, disable and regeneration —
> and `StaffLoginScreen`: sign-in (honest busy state, Control Center target,
> hand-over and token persist), wrong password with retry, and the school
> mismatch — a school account is refused by the Control Center without a
> sign-in, a token, or any effect on the per-school session).
> `npm test` reports **434 passed**; `npm run coverage` reports **36 of 36 source
> `.ts` modules loaded by a test** (was 32, lines 99.41%, branches 94.04%,
> functions 96.44%). `.tsx` screens are
> exercised by those render tests but excluded from the percentage gate: a React
> file's function count includes every inline handler, so a 95% function gate
> would require pressing every control. Every other row in this table is
> unchanged.
>
> That work also caught two product defects the old stub hid. (1) `createStyleProxy`
> memoised the style overlay by style object only, so a module-level stylesheet
> pinned the first read — the bundled Ethiopic font could never appear after a
> late font load. The memo is now reset through an overlay key (`styleProxy.ts`,
> `theme.tsx`), covered by two new proxy tests. (2) In `TeacherPortal`, the
> attendance success/error line was rendered only inside the "mark new" branch,
> so correcting a mark in "fix a mark" mode produced no confirmation and, worse,
> a failed correction showed no error at all (ZEN-025); the feedback line now
> renders above both modes. (3) `SecurityScreen` set both of its MFA success
> messages in state that the backup-codes phase never rendered (ZEN-026), and a
> failed `/auth/me` read rendered nothing at all — no message, no retry (ZEN-027).
> Both are fixed and covered by `SecurityScreen.test.tsx`.

## 2. Analysis scripts executed (read-only, no repo files written)

| Purpose | Method | Result |
|---|---|---|
| Route inventory | import `app.main:app`, walk `app.routes` | 424 `APIRoute`s (424 method entries — every route declares one method), 341 unique paths, +2 `WebSocketRoute`s = **426** total; 0 duplicate path+method |
| Route-resolution (shadowing) | `route.matches(scope)` in declaration order over all 291 static routes (re-run 2026-10-26) | **exactly 3 unreachable** (ZEN-001 `students/export-excel`→`get_student`, ZEN-002 `licenses/device-changes`→`get_license`, ZEN-003 `teachers/me`→`update_teacher`) |
| Dependency/permission classification | walk `route.dependant.dependencies`, inspect closures | 377 requiring a user; 47 public HTTP (49 with 2 WebSocket); of those 5 have only the handler as a dependency and 42 carry a rate-limit/secret/CSRF dependency; 10 licensed-feature routes |
| Tenant-filter heuristic (endpoints) | AST, 426 handlers, tenant models | 0 unscoped |
| Tenant-filter heuristic (services) | AST, 286 querying functions | 0 unscoped |
| Mobile→backend wiring | regex over `apiGet/apiPost/...` + route table | 30 call sites, 0 unresolved |
| Form-control attribute coverage | regex over all `page.tsx` | 242 inputs / 59 selects / 84 required / 56 ids / 2 aria-labels / 0 aria-invalid / 0 type=email / 0 pattern |
| Navigation coverage | `navigation.ts` hrefs vs 244 routes | 151 nav entries; 34 non-legacy routes without nav; **4 with zero inbound links** |
| Migration reversibility | AST of `downgrade()` bodies | 3 no-op downgrades |
| Auth algorithm-confusion | in-process `python-jose` experiment with a forged HS256 token and an RSA public key | **rejected** (`JWKError`) → not exploitable |

## 3. Not executed (with blockers)

| Suite | Blocker |
|---|---|
| `frontend/e2e/*.spec.ts` (Playwright, 10 files) | Requires a running frontend + backend + Postgres + Redis; Docker daemon not running in this environment (`npipe … cannot find the file specified`) and starting services is out of scope |
| `mobile-app/scripts/e2e` (4 suites, seeds data) | Same — needs a live stack |
| `deploy/e2e-verify.sh` | Needs a docker compose stack |
| `.github/workflows/e2e.yml` | CI-only |
| `frontend npm run build` | Not run: long WASM/webpack build; `tsc --noEmit` (clean) and 138 unit tests were used instead. **Production build health is unverified.** |
| `pip-audit` / `npm audit` | Not installed; installing is out of scope. Advisory claims in ZEN-014 must be confirmed with `pip-audit`. |
| Load/performance measurement | No benchmark harness, no data. **No performance claim is made anywhere in this series.** |
| Browser/visual/a11y runtime checks | No browser session. |

## 4. Source-inspection coverage

| Area | Files inspected fully | Files partially inspected | Not inspected |
|---|---|---|---|
| `backend/app/api/v1/endpoints` | 12 (students, teachers, users, licenses, auth, setup, installer, finance, attendance, features, router, main) | 44 (via all-route analysis + targeted greps) | 0 unknown-untouched (all 56 appear in the machine analysis) |
| `backend/app/services` | 6 (auth, finance, student, audit-ish, license_crypto windows, heartbeat windows) | 53 | 0 (all scanned by the tenant heuristic) |
| `backend/app/models` | 6 | 82 (scanned for `school_id`, `deleted_at`, constraints) | 0 |
| `backend/app/core` | 5 (auth_deps, permissions, rate_limit, config-adjacent, main middleware) | 6 | 0 |
| `backend/migrations` | 6 | 44 (AST-scanned) | 0 |
| `frontend/src/app` | 35 routes read closely | 209 (structural scans) | 0 (all 244 in the scans) |
| `frontend/src/components` | 8 | 77 | 0 |
| `frontend/src/{hooks,services,lib,config}` | 9 | 4 | 0 |
| `mobile-app/src` | 5 | 30 (API-wiring scan) | screens/components not read line-by-line |
| `control-center/**` | 9 | 15 | frontend pages beyond customers/monitoring |
| `license-server/**` | 6 | 6 | — |
| `deploy/`, `k8s/`, `ci/` | 4 | 6 | 20+ (config inspected only where security-relevant) |
| `docs/` | 12 | — | ≈500 (not proofread) |

## 5. Findings → evidence → test coverage

| Finding | Currently covered by a test? |
|---|---|
| ZEN-001/002/003 (route shadowing) | **No** — this is why T-02 adds a guard |
| ZEN-004 (audit ordering) | Fails **intermittently** in the existing CC suite — 1 failure in 2 identical full runs, passes in isolation (so it is *detected*, not fixed) |
| ZEN-005 (CC default password) | No |
| ZEN-006 (public registration) | No (no test asserts the restriction beyond role names) |
| ZEN-007 (view-only) | No |
| ZEN-008 (role cookies) | No |
| ZEN-009/010 (a11y, format) | No |
| ZEN-011 (orphan pages) | Partially — `RouteReachability.test.ts` checks reachability, not inbound links |
| ZEN-012 (backup delete) | No |
| ZEN-013 (rate limiter) | Partly (`test_circuit_breaker.py`) |
| ZEN-014 (jose) | No |
| ZEN-015/016 (invoice/payment) | Partly — finance tests exist but not these paths |
| ZEN-017 (installer password) | No |
| ZEN-018 (corporate tenant) | No |
| ZEN-021 (feature flags) | Partly (`test_push_flag_deploy_contract.py`) |
| ZEN-022/023/024 | No |

## 6. Coverage honesty

The executed suites are real and green (except the CC one). They are **unit/mock-heavy**: the
backend conftest builds `MagicMock` DB sessions (`backend/tests/conftest.py`), so a green run
proves handler logic and contracts, not database behaviour. Any statement in this audit about
persistence is therefore marked "source-verified".
