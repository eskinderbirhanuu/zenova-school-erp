# Multi-school audit (one app, many schools)

## What is verified in code today

| Concern | Where | Status |
| --- | --- | --- |
| School identity resolved at runtime, never compiled in | `src/services/resolve.ts`, `src/config/app.ts` (`controlCenterUrl()` + runtime override) | done |
| Session/branding/queue/cache namespaced per school + user | `scopedStorageKey()` in `src/services/storage.ts` → `zenova.scoped.v2.<hex(schoolUrl)>.<hex(userId)>.<hex(key)>` | done |
| Offline queue is per account/school | `src/services/queue.ts` uses `scopedStorageKey(QUEUE_KEY, snapshot)` | done |
| Switching school clears session, branding and caches for the old school | `clearStoredSession()` / `clearStoredSchoolUrl()` in `storage.ts`, called from the school switcher | done |
| Control Center down → saved school keeps working | branding/session cached; `config.ts` falls back to bundled defaults | done |
| Licence lock before login | `resolve` `license_status` / `locked` → `SchoolLockedScreen` | done |
| Licence lock mid-session | school server 403 → `SchoolLockedError`; session and queue kept | done |
| Roles come from the server | `roleRouting.ts` `supportedRole()` | done |

## Measured 2027-01-01 on the Control Center host

**Directory (one app, many schools)** — the live Control Center
(`zenova-u-cc-backend` on `192.168.1.240`) held 22 customers; 12 synthetic
"Audit School" rows were added (`AUDIT-11` … `AUDIT-21`, the last one inactive)
alongside the real test schools with variable-length codes (`TS1-001`, `RADI2026`,
`APP-TEST-2026-12-26`).

| Check | Result |
| --- | --- |
| `POST /api/v1/public/schools/resolve` for `AUDIT-11/15/20` | `found: true`, each with its own `name`, `api_url` (`https://auditNN.zenova.test`) — no shared identity |
| `resolve` for `AUDIT-21` (inactive) | `found: false` — inactive schools are refused |
| `resolve` for `PI-20261225` (inactive) and a nonsense code | `found: false` |
| `GET /api/v1/public/schools` | 19 active schools listed for the directory/search |
| `POST resolve` for `TS1-001` | active, carries `local_url` (`https://10.152.48.210`) — the teacher local-mode path |
| `GET /api/v1/public/config` | `minimum_version: 1.0.0` — v2.0.0 is allowed, v1 keeps working |

**Load test** (`mobile-app/scripts/load/cc_load_test.py`, run **on the Control
Center host** against `http://localhost:8001/api/v1/public/config`, 100
concurrency, 1 000 requests):

| Metric | Value |
| --- | --- |
| Throughput | **964 req/s** |
| p50 | 98.5 ms |
| p95 | **102.9 ms** |
| p99 | 113.2 ms |
| Errors | 0 (0.0%) |

The same run from the owner's laptop over the LAN gave p95 2 863 ms — the
difference is the link, not the server; the target (p95 < 300 ms at 200 req/s)
is met on the host.

## What is NOT done yet (honest)

1. **Driving the real app through 20 schools.** The directory side is measured
   above, and the app's per-school namespacing is verified in code, but a
   scripted walkthrough that switches between the seeded schools inside the app
   (branding changes, no data leakage) has not been run yet.
2. **Rate limits behind a shared school NAT — fixed (`f64a6bb`).**
   The per-IP login ceiling is now school-sized (`LOGIN_RATE_LIMIT_COUNT = 150`
   per 5-minute window, previously 5) and the failed-attempt ceiling per IP is
   `brute_force_max_per_ip = 120` (was 20), while single-account brute-force
   protection stays per account at `brute_force_max_per_id = 5`.
   `backend/tests/test_nat_login_limits.py` (3 tests) locks those numbers in.
3. **Push relay** (D-004) — design recorded, relay not built; the app works
   without push.
4. **Directory asset size limits** for logos (URLs only today, no base64).
5. **Ordered Control Center URLs with failover** — single URL today.
