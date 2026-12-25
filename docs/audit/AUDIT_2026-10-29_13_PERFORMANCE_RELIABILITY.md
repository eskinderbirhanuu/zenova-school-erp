# Phase 12 — Performance & Reliability Audit (2026-10-29)

**No performance measurements were taken this stage** (no load generation against any service — zero-change). This report documents structural performance/reliability characteristics found in source, plus the debounce/throttle assessment mandated by §12/§14. Any speed claims are avoided by design.

## 1. Backend patterns (source evidence)

| Pattern | Where | Reliability impact |
|---|---|---|
| N+1 elimination | 35+ fixes across endpoint files using `joinedload` (historical round) | Query counts bounded on list endpoints |
| Function decomposition | Large endpoint handlers split (historical round) | Maintainability; no runtime claim |
| Rate limiting | Login/MFA limiter (shared 5/300s/IP, env-tunable) | Protects auth surface; one-bucket operational caveat (SEC-5) |
| Health endpoints | `/health/live` + `/ready` (liveness vs readiness split) | Compose healthchecks gate dependencies; first `/health/live` after start is slow (~6-10s license cloud fallback) — documented poll budget |
| Graceful failure | Sanitized 500s; 409 pre-checks; idempotency keys (attendance, payments) | Replay-safe writes |
| Redis caching | `license:status` TTL 1800s; rate-limit buckets; suspend TTL 300s | Fast license checks; staleness trap documented |
| Background workers | sync-worker, backup-worker with `healthcheck: disable: true` (no HTTP server — fixed false-unhealthy class) | Honest health signaling |

## 2. Frontend patterns (source evidence)

| Pattern | Where | Impact |
|---|---|---|
| Pagination unwrap + per-hook data shape | `use-api.ts` (21 hooks) | Renders correct lists; envelope convention still dual (API-1) |
| Conditional query gating | `useSections` enabled-gate (`class_id`) | Prevents 422 storms and wasted requests |
| Static export / build | 230 pages build in ~80s; `ignoreBuildErrors` removed → type errors now fail builds | Regression safety |
| Standalone server quirk | `.next/static` must be re-copied into standalone path after rebuild or assets 404 (empty login shell) | Documented; script-able step (17) |
| Dev-mode API race | `beforeInteractive` runtime-config vs module-level `BASE_URL` in `next dev` — mitigated via `NEXT_PUBLIC_API_URL` build-arg + relaxed dev CSP | CI E2E reliable; prod unaffected |

## 3. Mobile patterns (source evidence)

- Offline queue (FIFO, replay), freshness badges, non-blocking remote-config fetch with fallback defaults, token-refresh interceptor on 401, SecureStore for overrides.
- Update gating via `maintenance_mode`/`minimum_version` with non-blocking config fetch.

## 4. Debounce/throttle assessment (mandate §12/§14 — locations documented, no code changed)

| Surface | Current state | Recommendation |
|---|---|---|
| Search inputs (super-admin licenses/schools, students lists) | Client-side filtering on fetched pages (search state filters local arrays) | Fine at current scale; server-side search when lists exceed page size |
| Attendance bulk save | Manual submit only | OK (idempotent) |
| Realtime UI (WS notifications) | Push-on-event, no polling loop | Good; throttle interactive events if realtime rooms are added later (Sites guidance) |
| NFC scan loop | Scan-triggered | OK |
| Timetable/dashboard widgets | No client polling; rely on navigation refetch | Acceptable; consider SWR-style revalidation if dashboards feel stale |
| CI/browser tests | Rate-limit bucket clears between suites | Operational throttle management documented |

**No unbounded polling loops found** in frontend/mobile source patterns reviewed — the app is navigation-driven rather than poll-driven.

## 5. Reliability risks (severity-ordered)

| ID | Severity | Risk |
|---|---|---|
| REL-1 | MEDIUM | First-start license cloud-verify fallback (~6-10s) can trip impatient healthchecks — start_period 60s in school compose is correct; verify CC compose parity |
| REL-2 | MEDIUM | DHCP backend IP drift → nginx 502 until manual reload (INF-1 cross-ref) — most likely production incident seen repeatedly in dry-runs |
| REL-3 | LOW | Standalone static-copy step is manual — script it into the build pipeline to remove a known outage mode |
| REL-4 | LOW | Redis as single cache/ratelimit/license-state point — restart clears buckets + license cache (documented recovery, acceptable for school scale) |

## 6. Measured facts on record (from prior validated runs, not new claims)

- 424 endpoints compile + full backend suite passes in minutes locally; frontend build 230 pages ~80s; mobile expo export bundles (599–991 modules across phases); full E2E 32/32 in ~9 min on CI-shaped stack. **No new performance numbers were generated this stage.**
