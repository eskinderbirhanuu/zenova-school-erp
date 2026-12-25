# 12 — Handoff to the Implementation Agent

You are picking up a **Stage-A audit** of ZENOVA School ERP. The audit is complete enough to
start work; it is **not** a complete line-by-line review. Read this page, then
`00_AUDIT_INDEX.md`, `09_BUG_REGISTER.md`, `10_IMPLEMENTATION_PLAN.md`, and the repository
instruction files (`AGENTS.md`, `PROJECT_CONSTITUTION.md`, `PROJECT_CONTEXT.md`) before editing.

---

## 1. Verified architecture in one screen

```
backend/          FastAPI + SQLAlchemy 2 + PostgreSQL 16 + Redis 7, 426 routes (424 HTTP +
                  2 WebSocket; 56 router modules),
                  88 model modules, 50 Alembic migrations (single head g7h8i9j0k1l2).
                  Auth: HttpOnly cookies + CSRF double-submit; RBAC via require_permission;
                  tenancy: school_id filter in every tenant query (verified heuristically).
frontend/         Next.js App Router, 244 routes, TanStack Query, proxy.ts middleware for
                  role/mode gating; runtime config via /runtime-config.js.
mobile-app/       Expo SDK 57 + RN 0.86.2; resolves the school through the Control Center,
                  role portals for PARENT/STUDENT/TEACHER, FCM push, offline attendance queue.
control-center/   Private fleet/licence UI + API (customers, licences, updates, monitoring).
license-server/   Licence authority (admin + school auth, lifecycle, HMAC heartbeat).
deploy/           compose stacks (school / cc / org / three-system), nginx, install.sh,
                  e2e-verify.sh.
```

## 2. Current known failures (start here)

| Priority | Finding | One-line fix |
|---|---|---|
| 1 | **ZEN-001** student export 404 (route shadowed) | move the static route above `/students/{student_id}` |
| 1 | **ZEN-002** device-changes 404 (route shadowed) | same, in `licenses.py` |
| 1 | **ZEN-004** CC audit ordering flaky/wrong | add a monotonic tiebreaker column |
| 2 | **ZEN-012** backup deletes on one click | route through `ConfirmDialog` |
| 2 | **ZEN-015** invoice committed before validation | validate student + typed lines in-transaction |
| 2 | **ZEN-016** negative payments accepted | `Field(gt=0)` + service assert |
| 3 | **ZEN-011** 4 features unreachable from nav | add nav entries (or delete pages deliberately) |
| 3 | **ZEN-005** CC default LS password | fail fast in production |
| 3 | **ZEN-007** view-only LAN control unwired | attach the dependency, guarded by `TRUSTED_NETWORKS` |
| 4 | Security/a11y/architecture items | see `09` and `10` phases 3–5 |

## 3. Approved order of work

Phase 0 (guards) → Phase 1 (broken features) → Phase 2 (data integrity) → Phase 3 (security) →
Phase 4 (a11y/UX) → Phase 5 (architecture/docs). Do not reorder Phase 3 before Phase 1: the route
guards in Phase 0 make the Phase 1 fixes verifiable and prevent regressions.

## 4. Files and configurations you must preserve

- **Working tree:** 113 uncommitted entries existed before the audit
  (`mobile-app/package.json`, `backend/app/…`, `deploy/…`, `graphify-out/…`). Never reset, stash,
  or `git add -A`. Stage only files belonging to your task.
- **Do not touch:** `backend/keys/`, `*.env` files, `deploy/.env.vps`, `mobile-app/android/app/release.keystore`
  and `mobile-app/android/key.properties` (release signing — losing it breaks Play Store updates),
  `backend/app/licensing/embedded_key.h`, `.github/workflows/*`.
- **Generated/vendored:** `node_modules/`, `.venv*`, `__pycache__`, `.next`, `graphify-out/`
  (a hook regenerates it), `*.tar`, `*.so`, `*.dll`. Do not commit or "clean up" these casually.
- **Behaviour you must not break:** CSRF double-submit on `/api/`, cookie-based auth,
  `APP_MODE` school/org separation, licence fail-closed on suspension, offline grace on
  transport failure only, soft-delete + audit on mutations, `deploy/e2e-verify.sh` contract.

## 5. Acceptance criteria and testing requirements

- Every task in `10_IMPLEMENTATION_PLAN.md` has its own acceptance criteria — meet them
  literally. A task is not done because the code "looks right".
- Add the test named in the task **first** and watch it fail, then fix.
- Run: `cd backend && python -m pytest tests/ -q` (715 today), `cd frontend && npx vitest run`
  (138 today) + `npx tsc --noEmit`, `cd mobile-app && npm test` (288 today) +
  `npm run typecheck`, `cd license-server && python -m pytest tests/ -q` (27 today),
  `cd control-center/backend && python -m pytest tests/ -q` (96/1 today → must become 97/0 after T-12).
- If a suite cannot run (no Docker/DB), say so explicitly and do not claim a pass.
- Do **not** weaken or delete an existing test to make a change pass. If the expected behaviour
  genuinely changed, explain why in the report.

## 6. Explicit prohibitions

1. No unrelated rewrites, formatting sweeps, or "modernisation" of files you are not fixing.
2. No dependency upgrades other than the single one authorised in T-13.
3. Do not disable auth, CSRF, rate limits, or licence checks to make a test or demo pass.
4. Do not run migrations against any database other than a local/scratch one you created.
5. Do not fabricate results, screenshots, or test output.

## 7. How to report each completed task

Use this exact shape (it is what the audit trail expects):

```
TASK: T-04 (ZEN-001)
FILES CHANGED: backend/app/api/v1/endpoints/students.py, backend/tests/test_route_resolution_order.py
WHY: static route was shadowed by /students/{student_id}
CHANGE: moved the decorator above the parameterised route (no logic change)
TESTS ADDED: test_static_routes_resolve_to_themselves
COMMANDS + EXIT CODES:
  cd backend && python -m pytest tests/ -q        → 716 passed, exit 0
  cd frontend && npx vitest run                   → 138 passed, exit 0
NOT VERIFIED: real browser export against a seeded stack (no Docker here)
RISK / FOLLOW-UP: none
```

## 8. Open questions that need a human decision (do not guess)

1. **ZEN-006** — keep, restrict, or remove public `/auth/register`?
2. **ZEN-011** — should `/platform/admin` and `/platform/services` be exposed, or deleted?
3. **ZEN-007** — what CIDRs are "inside the school network" for the first pilot school, and is
   nginx/browser traffic proxied (affects `TRUSTED_PROXIES`)?
4. **ZEN-024** — delete or redirect the 20 reachable legacy pages?
5. **ZEN-021** — are Telebirr, AI Assistant and SMS Gateway still planned (i.e. should flags be
   added now), or should the docs be corrected instead?

## 9. Honest state of knowledge

- Route table, contracts, tenant heuristics, form attribute coverage and the executed suites are
  **measured** and reliable.
- Anything about *rendering*, *persistence*, *offline drills*, *multi-service licence propagation*
  and *performance* is **not measured**. Do not treat this audit as proof that those work.
