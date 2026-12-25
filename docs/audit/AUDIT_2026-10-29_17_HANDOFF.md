# Phases 16–17 — Remediation Roadmap & Implementation Handoff (2026-10-29)

**Audience:** a separate implementation AI or professional developer starting AFTER this audit. This document is self-contained: architecture recap, verified findings with paths, staged plan with acceptance criteria, constraints, and test requirements. **No code was changed by the audit.**

## 0. Ground rules for the implementer

1. Preserve existing working behavior; create a baseline (git tag + full test run) before stage 1.
2. Small, reviewable stages; run the affected test slice after each; document every change in `docs/CHANGELOG.md` (SemVer).
3. Repo conventions: `develop` integration branch, `feature/*` PRs; never commit to `main`; migrations always reversible; `/api/v1/` never breaking.
4. Working tree currently carries ~223 dirty entries of user work — **reconcile with the owner before branching**; do not discard anything.
5. Zero new dependencies without justification; every feature behind `FEATURE_*` flags per AGENTS.md.

## 1. System recap (what you are modifying)

- **Monorepo** `zenova-school-erp`: `backend/` (FastAPI, 424+2 endpoints, 121 models, 50 migrations, head `g7h8i9j0k1l2…`), `frontend/` (Next.js 15, 244 pages), `mobile-app/` (Expo 57, 30 screens), `control-center/` (FastAPI+Next), `license-server/` (FastAPI, Render), `deploy/` (compose+nginx).
- **Sessions** are HTTP-only cookies (`access_token: null` in login body — correct); CSRF via `/auth/csrf-token` + `X-CSRF-Token`; MFA bootstrap for privileged roles; WS auth via cookie.
- **Licensing** three-way (Render LS / org-as-authority / local fallback) with 1h heartbeats, control directives, Redis status cache (TTL 1800s).
- **APP_MODE** school|org split via `runtime-config.js` + `proxy.ts` middleware; nginx serves runtime config directly.

## 2. Staged remediation plan

### Stage 1 — Critical security & data-integrity (findings SEC-1/DB-1, SEC-3, SEC-4)
- Build a **scoped-query test harness**: for every service function touching a model with `school_id`, assert the query filters by the current user's school (parametrized test per endpoint hitting a second school's fixture row → expect 404/empty). Acceptance: harness passes on all list/read endpoints; CI job added.
- `config.py`: startup validation requires `SYNC_SECRET` when `APP_MODE=org` and heartbeat endpoint exposed (SEC-3). Acceptance: boot fails fast with clear error; docs updated.
- nginx: pin license/heartbeat proxy to internal network (SEC-4). Acceptance: external probe of `/license/ping` on 443 returns 404/denied.
- Tests: new harness + boot-validation tests; existing 624+ suite green.

### Stage 2 — Auth/authorization hardening (SEC-2, SEC-5, A11Y-1..5)
- CI: add pip-audit, npm audit, gitleaks jobs (SEC-2). Acceptance: jobs run and fail on known-vuln/gitleak.
- Rate-limit tuning: per-route buckets for `/auth/login` vs `/auth/mfa/login` in prod config (SEC-5); keep env overrides.
- A11y pass with `web-design-guidelines` skill: labels, aria-live, focus trap in `mfa-flow.tsx`; add jest-axe smoke tests to vitest (A11Y-1). Acceptance: axe smoke green on login/dashboard/registrar pages.

### Stage 3 — API contract cleanup (ZEN-039, API-1, FORM-1)
- Remove or implement the 4 dead hooks (`usePayroll`, `useWalletTransactions`, `useProcurementItems`, `useDeviceReviews`).
- Standardize list envelope `{items:[...]}` via a shared response helper + regression test scanning paginated list endpoints (mirror the `from_attributes` scanner pattern).
- Bulk import: accept `{students:[...]}` AND raw list (documented, FORM-1) or hard-switch with frontend update; add contract test.
- Acceptance: contract tests green; UI lists unaffected.

### Stage 4 — DB integrity (DB-2..4)
- Enum-name seeding documentation + seed-script assertion that enums use member names.
- Migrate CC branding-column `ALTER TABLE` pattern into Alembic for CC DB (or document why create_all-only is safe there).
- Add migration-drift check to deploy: assert deployed head == image head before service start (REL: prevents the `users.preferences`-style 500 class).

### Stage 5 — Critical workflows validation (FORM-*, REL-3)
- Script the `.next/static` standalone copy step into build/deploy (kills the empty-login-shell outage mode).
- End-to-end regression run: `deploy/e2e-verify.sh --keep` against a staged stack; Playwright 9-spec suite; acceptance: 0 failures, attendance window override path exercised.
- Form-level contract tests for import/registration/MFA bootstrap chains.

### Stage 6 — Offline/sync (the big one — use `sparc-methodology`)
- Implement the APU sync engine per `docs/APU_SYNC_ARCHITECTURE.md` + `APU_IMPLEMENTATION_PLAN.md` (both already scoped the design; code does NOT exist — do not fabricate, build it).
- Milestones: M1 device/session management; M2 durable change-log + conflict policy (last-write-wins + server authority); M3 mobile sync client replacing ad-hoc queue for general entities; M4 analytics/audit. Feature-flag each (`FEATURE_SYNC`).
- Acceptance: kill-network test on mobile — attendance + student reads survive; queue drains idempotently; CC dashboard shows sync backlog.

### Stage 7 — UI/UX & productization
- React Bits adoption limited per report 06 (≤3 surfaces, reduced-motion respected, wrapper component).
- Legacy route-group tree: decide keep/archive; the 4 dead hooks removal lands here if deferred.
- Placeholder-as-label fixes on legacy pages.

### Stage 8 — Infrastructure (INF-1..5, REL-1/2/4)
- Kill the DHCP-502 class: static lease OR nginx upstream via compose DNS name (`backend:8000`) — the latter is a one-line change with big payoff.
- `nginx.cc.conf` header parity; compose post-deploy image-id verification step; archive `school-erp/` legacy stack; optional uptime probe.
- Acceptance: reboot drill on school VM → 0 manual nginx reloads, all 7 containers healthy.

### Stage 9 — Documentation & maintenance
- Update `docs/DRY_RUN_CHECKLIST.md` (installer-based admin creation, not `admin@zenova.app/admin123`), API.md (raw-list import note, envelope convention), CC runbook (rate-limit buckets, Redis license-cache clearing, heartbeat SLA ~1h).
- Rotate dry-run credentials/keys that appeared in history (master setup key, test passwords) — they were valid on isolated test VMs only, but rotate on principle.
- TLS: document CA-signed path for production; keep self-signed for LAN-only.

## 3. Test requirements per stage (minimum)

| Stage | Tests |
|---|---|
| 1 | Scoped-query harness (new) + boot-validation unit tests + full backend suite |
| 2 | CI jobs green on clean branch; axe smoke suite (new) |
| 3 | Endpoint contract tests (new) + 21-hook vitest slice |
| 4 | Migration up/down on scratch DB; seed scripts idempotency |
| 5 | Playwright 9 specs + e2e-verify suites (portals/mfa/teacher/attendance) |
| 6 | Sync engine integration tests + kill-network device test |
| 7 | vitest + visual spot checks |
| 8 | Reboot drill + deploy script dry-run |
| 9 | Docs review sign-off |

## 4. Rollback / recovery considerations

- Every migration reversible (`downgrade`); deploy order: migrate → code, rollback order: code → migrate-down.
- DB backup before any deploy (`deploy.sh` step 2); restore drill before Stage 5 sign-off.
- Redis is cache/stateless-ish — restart-safe; license cache rebuilds on next heartbeat/verify.

## 5. Unresolved questions for the owner

1. Working-tree ownership: ~223 dirty entries include license-authority/CC-validation work — merge intent?
2. Sync-engine priority vs Stage 1–5 hardening (recommend hardening first).
3. Production TLS strategy (CA-signed vs LAN-only self-signed).
4. React Bits adoption appetite (recommend minimal).
5. Target scale per school (affects pagination/search decisions deferred as "fine at current scale").

## 6. What the audit did NOT verify (honesty list)

- No runtime security testing, no load tests, no live-service probes, no browser walkthrough this stage (prior validated runs cited).
- `coreval` binaries unaudited (trust boundary).
- Full 424-endpoint line-by-line review and 244-page line-by-line review remain pattern-level.
- Playwright/E2E suites not executed this stage (stack bring-up out of zero-change scope).
