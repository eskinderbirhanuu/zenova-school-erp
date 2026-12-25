# ZENOVA Refinement — Live Implementation Checklist (2026-10-31)

**Branch:** `feature/mobile-design-audit-cleanup` · **Scope:** complete the remaining open audit
findings and harden the ecosystem without changing its architecture, data structures, or working
features.

**Evidence base (all read this session):**
`docs/audit/AUDIT_2026-10-29_16_FINDINGS_REGISTER.md` (+16A correction, which **withdraws ZEN-039/API-2**),
`docs/audit/deepseek-verification/` (independent re-verification 2026-10-30: verdicts, missed issues,
final system status), `PROJECT_CONTEXT.md`, `AGENTS.md` (architecture rules).

**Baseline at start of this round** (as recorded in `deepseek-verification/18_FINAL_REGRESSION_RESULTS.md`
and re-confirmed below): backend 879 · CC 117 · LS 27 · frontend vitest 205 · 0 shadowed routes · no P0 open.

---

## Status legend: ✅ done this round · 🔁 already fixed/verified in tree (with evidence) · 🚧 started · ⬜ planned · 🅿️ needs product/owner decision

## 1. Canonical findings (ZEN-###, VER-###)

| ID | Sev | Finding | Action this round | Status |
|---|---|---|---|---|
| ZEN-001/002/003 | P1 | Route shadowing (students, licenses, teachers) | None needed — `deepseek-verification/02` re-ran constructed-app route scan: **0 shadowed of 293** | 🔁 |
| ZEN-004 | — | CC audit-log ordering race | Tiebreaker present (`audit.py` created_at+id desc) | 🔁 |
| ZEN-005 | P1 | CC production default password | `config.py` refuses defaults/short keys | 🔁 |
| ZEN-006 | P2 | Public `/auth/register` accepts arbitrary `school_id` (no school validation, FK 500 on bogus id) | Validate `school_id` exists + school active; validate `branch_id` belongs to school; tests. Full invite-code flow = 🅿️ product decision (documented, not silently chosen) | 🚧 |
| ZEN-009 | P2 | Accessibility backlog (255 unlabeled controls, 117 labels w/o htmlFor) | Backlog reduction on high-traffic screens + focus-trap/live-region fixes; full sweep = screen-by-screen task | ⬜ |
| ZEN-013 | P3 | Non-atomic rate limiter (get→setex/incr race) | Atomic `INCR` + `EXPIRE NX`-equivalent Lua script; concurrency test | 🚧 |
| ZEN-020 | P3 | NFC lookup discloses卡片 registered/school → enumeration | Make registered & unknown-card responses uniform (generic message); keep per-school telemetry in audit log | ⬜ |
| ZEN-021 | P2 | Feature flags exist for only 2 of 8 optional modules | Add `feature_*` flags (Telebirr, NFC, QR, Library, Cafeteria, AI, SMS), `/config/features`, `useFeatures()`, nav “Coming Soon” gating | ⬜ |
| ZEN-022 | INFO | 3 no-op downgrades documented | Accept (documented); reversible-by-pattern audit remains | 🔁 |
| ZEN-023 | INFO | Doc contradictions | Corrected in-tree (Next 16.2.9, caching layer, heads); remaining doc polish with stage-9 docs | 🔁 |
| ZEN-024 | INFO | 244 pages / 37 `(legacy)` gated | Documented gate (`RouteReachability.test.ts`); archive decision = 🅿️ owner | 🅿️ |
| ZEN-031 | INFO | LS `@app.on_event("startup")` deprecated | Migrate `license-server/app/main.py` to `lifespan=` | ⬜ |
| ZEN-032 | LOW | 6 `datetime.utcnow()` in LS+CC tests | Replace with timezone-aware `now(UTC)` | ⬜ |
| ZEN-034 | LOW | Mobile `verifyStaffToken()` never clears token on `"rejected"` | Fix `mobile-app/src/services/staff.ts` | ⬜ |
| ZEN-036/037/038 | P3/P2 | CC hash-only startup; heartbeat legacy-HMAC default-off; two-bound freshness | Implemented by prior round (commits `ef15c00`, `1c452e7`), tests in `test_heartbeat_verification_hardening.py` (16) + `test_production_settings_hash_mode.py` (6) | ✅ (prior) |
| VER-001/003/004 | P2/P3 | Student import trust/rollback/false-success | Implemented by prior round (typed rows, two-phase insert, 422-on-all-fail), 27 tests | ✅ (prior) |
| VER-002 | P3 | Heartbeat replayable within freshness window (no dedup) | Redis-based replay cache keyed on (server_id, timestamp, signature digest), TTL = replay window; duplicate → 401; fail-open on Redis outage with warning; tests | 🚧 |
| ZEN-039 / API-2 | — | “4 dead hooks” | **WITHDRAWN** by 16A correction (all endpoints exist); no action. Contract coverage follows API-1 plan | 🔁 (withdrawn) |

## 2. Group findings (SEC / API / FORM / A11Y / INF / REL)

| ID | Sev | Finding | Action this round | Status |
|---|---|---|---|---|
| SEC-1 / DB-1 | P1 | Tenant isolation is app-layer only; no scoping harness | Static **scoping harness test**: scan service queries for models with `school_id` raised without tenant filter addition; runtime parametrized cross-school 404/empty harness = ⬜ (bigger; staged) | ⬜ (static harness first) |
| SEC-2 | P2 | No dependency-audit / secret-scanning in CI | Add `pip-audit` (backend, CC, LS), `npm audit` (frontend, CC FE), `gitleaks` to GA workflows | ⬜ |
| SEC-3 | LOW | Heartbeat accepted without HMAC when secret unset | Fixed (`license_authority.py` production 503) | 🔁 |
| SEC-4 | LOW | License/heartbeat proxied over internal plain HTTP | Accepted trade-off (LAN-only); document in deployment doc | 🔁 (accepted) |
| SEC-5 | P2 | Shared login/MFA bucket | Separate `login` vs `mfa_login` prefixes already in tree (auth.py:238/707) | ✅ (in-tree) |
| SEC-6 | INFO | `coreval` binaries unauditable | Release-process task (publish hashes); accept for now | 🅿️ |
| API-1 | P2 | Dual pagination envelope (plain array vs `{items,…}`) | Adopt `PaginatedResponse` as documented convention in `docs/API.md` + add unwrap guidance; endpoint sweep is staged work | ⬜ (docs + convention first) |
| FORM-1 | P2 | Bulk import expects raw list only; `{students:[…]}` → 422 | Accept BOTH envelope shapes (wrap `{"students":[…]}` into a list) + contract test + API.md note | 🚧 |
| FORM-2 | LOW | No client-side schema validation layer | Optional zod layer = staged UX work; server validation is authoritative and complete | ⬜ |
| FORM-3 | PARTIAL | File inputs lack limits (upload cap exists at 10MB) | JSON import row-cap server-side w/ test | ⬜ |
| FORM-4 | LOW | `ZENOVA_LICENSE_SERVER` vs `LICENSE_SERVER_URL` dual env names | Accept `ZENOVA_LICENSE_SERVER` as a validated alias in `Settings` (pydantic `AliasChoices`) + test; drop compose-only bridging | 🚧 |
| FORM-5 | INFO | Shared limiter bucket affects CI | Resolved by SEC-5 separation + env overrides (documented) | ✅ |
| A11Y-1 | P2 | No automated a11y tests | Add axe smoke to vitest (dev dependency, justified) on login/mfa/dashboard shells | ⬜ |
| A11Y-2 | P2 | Placeholder-as-label in legacy pages | Legacy tree is gated by design; targeted fixes only where pages are reachable | ⬜ |
| A11Y-3 | LOW | No `aria-live` on async toasts/feeds | Add `aria-live="polite"` to feed/alert widgets | ⬜ |
| A11Y-4 | LOW | MFA backup-codes dialog lacks focus trap | Implemented as designed-outcome: `mfa-flow.tsx` moves focus to the backup-codes region, announces it with `aria-live="polite"`, and Escape returns to login (no modal trap — the flow renders inline on the login card). Regression found + fixed 2026-11-03: the Escape handler was a `useEffect` declared AFTER the `phase === "load"` early return → Rules-of-Hooks violation (hook list desync, `MfaFlow.test.tsx` 2/3 failing). Effect moved above every early return; `MfaFlow.test.tsx` 3/3 green. | ✅ |
| A11Y-5 | INFO | Web contrast unaudited | Requires rendered pass; mobile layer enforced | ⬜ |
| INF-1 / REL-2 | P1 | DHCP backend IP drift → nginx 502 until manual reload | Switch upstream to compose-DNS name (`http://backend:8000`) in nginx confs + reload note | 🚧 |
| INF-2 | LOW | `nginx.cc.conf` lacks CSP/header parity | Port school header set (CSP, HSTS, nosniff, frame-options) | ⬜ |
| INF-3 | LOW | Legacy `school-erp/` PHP stack contradicts deploy model | Document as deprecated; deletion needs owner approval | 🅿️ |
| INF-4 | LOW | No post-`docker load` image-ID check in deploy scripts | Add image-id verification step to `deploy.sh` | ⬜ |
| INF-5 | INFO | No centralized monitoring | Deferred; health endpoints exist | 🅿️ |
| REL-1 | P2 | Healthcheck start_period parity | Both stacks `start_period: 60s` | ✅ |
| REL-3 | LOW | Manual `.next/static` copy after rebuild (empty-shell outage) | Script the copy into the frontend build/deploy path + verify in deploy.sh | 🚧 |
| REL-4 | LOW | Redis restart clears caches | Accepted + runbook already in docs | ✅ (accepted) |

## 3. Mandate-specific portal verification (Phase 2/4/5)

Portals are implemented and gated per role (evidence: work-state + `deepseek-verification/06/07` page
inventories: 244 frontend pages; parent/teacher/student portals APU Phase 1–3 complete; CC + LS suites
green). Runtime browser verification remains the standing “NOT EXECUTED” block of every audit — it
requires a disposable seeded stack and follows the static/contract fixes this round.

## 4. Dependency & risk notes

- ZEN-013 Lua script: requires EVAL on AES-managed Redis — fine locally/Compose; fallback to
  `INCR`+`EXPIRE NX` pipeline if script unavailable.
- VER-002 replay cache: fail-open on Redis outage (telemetry, not authorization); server never
  changes license state from the payload (`_build_control` reads DB) so worst case is noise.
- ZEN-006 school validation: reject only nonexistent/inactive school + mismatched branch — no
  onboarding-shape change. Invite/enrollment-code flow flagged as product decision.
- FORM-1: envelope change is additive (accept both shapes) → non-breaking for v1.
- FORM-4 alias: additive env name; existing `LICENSE_SERVER_URL` keeps working.
- Every change records file + reason in this checklist; CHANGELOG updated at the end.

## 5. Change log (append only)

- 2026-10-31 — checklist created (Phase 1 of the refinement mandate).
- 2026-11-03 — full-suite verification round on this host (no application change except one
  bug fix). Measured: backend **894 passed / 3 failed / 1 error (621s)**, frontend vitest
  **205 tests, 2 failed (203 passed)**, mobile **434/434**, Control Center **117/117**,
  license server **27/27**.
  - `frontend/src/components/auth/mfa-flow.tsx` — **Rules-of-Hooks violation fixed**
    (`useEffect` for the Escape key was declared after the `phase === "load"` early return,
    so the hook list desynchronised once setup finished). Effect moved above all early
    returns; `src/test/MfaFlow.test.tsx` re-run in isolation **3/3 green** (was 1/3).
    The full-suite failure count therefore drops to 0 for the frontend pending one re-run.
  - `backend/tests/test_mobile_logout_e2e.py` (untracked, new) — the 3 failures are
    environmental, not product: they are `@pytest.mark.asyncio` tests and this host runs
    pytest on a global `C:\Python314` interpreter that has **no `pytest-asyncio`** installed
    (it *is* declared in `backend/requirements.txt`, and no backend venv exists on the host).
    Action: create/repair the backend venv from `requirements.txt` before treating the suite
    as reproducible locally.
  - `backend/tests/test_school_control_channel_e2e.py` — 1 setup error: the spawned Control
    Center was not reachable on `127.0.0.1` within 30s (`ConnectTimeout`). Same
    Windows-host startup flake already recorded in
    `docs/audit/deepseek-verification` report 70 §3; needs a retry/skip guard to be
    trustworthy in local runs.
  - `docs/audit/deepseek-verification/20_CURRENT_TREE_REVALIDATION_2026-10-30.md` is
    **corrupt: 7,627 bytes, every byte `0x00`** — the report content is unrecoverable and
    must be regenerated or removed (not silently kept).
