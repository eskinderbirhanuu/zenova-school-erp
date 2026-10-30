# Verification Coverage

Every number below is a denominator with a matching "inspected" figure. Nothing is claimed as
"complete" where the denominator was not enumerated.

## 1. Applications

| Component | Source available | Inspected | Runtime-tested this session |
|---|---|---|---|
| School ERP backend | yes | 57 router modules, 426 routes, 121 tables | yes — full pytest suite |
| School ERP frontend | yes | 244 pages, routing/middleware, a11y scan | yes — full vitest suite |
| Control Center backend | yes | 38 routes, config, audit, auth | yes — full pytest suite |
| Control Center frontend | yes | 8 pages, token storage | no (unit tests only) |
| License Server | yes | 22 routes, lifecycle, config | yes — full pytest suite |
| Mobile app | yes | 24 screens, staff/auth services | no (mobile suite not executed) |
| Deploy/infra | yes | compose (CC/VPS/ORG), nginx ×3, deploy scripts | no |
| `school-erp/` legacy tree | yes | compose + PHP wizard presence | no |

## 2. Backend

| Dimension | Denominator | Verified |
|---|---|---|
| Router modules | 57 | 57 counted; ~35 read in detail |
| HTTP routes (app objects) | 426 (293 static / 133 parameterized) | **426/426 resolution-tested** for shadowing |
| Route shadowing defects | — | **0** |
| WebSocket routes | 1 (`/api/v1/ws/notifications`) | registration confirmed |
| DB tables | 121 | 121 counted; schema/tenant pattern read |
| Migrations | 50 revisions | parsed: 1 root, 1 head, 3 no-op downgrades |
| RLS policies | 0 (none exist) | grep across code + migrations |
| Tests | 836 collected | **836 executed, 836 passed, exit 0** |

## 3. Frontend

| Dimension | Denominator | Verified |
|---|---|---|
| Pages (`page.tsx`) | 244 | 244 enumerated by route group |
| Middleware gate | 1 proxy | role derivation read |
| Screens with label-association test | 12 | test passes (48 assertions) |
| Controls lacking accessible name | measured | **255 in 78 files** |
| `<label>` without `htmlFor` | measured | **117** |
| `aria-invalid` usages | measured | 1 |
| `aria-live` regions (dashboard+ui) | measured | 2 |
| `type="email"` inputs | measured | 21 |
| axe/a11y rendered tests | 0 | none present |
| Tests | 21 files / 205 tests | **205 executed and passing** (196 in the full run + 9 in isolation after a worker-pool startup timeout) |

## 4. Control Center

38 backend routes, 8 frontend pages. Suite: **measured in `07` / `18`** (111 tests).
Production credential validation, audit ordering, token storage and API auth were read line-by-line.

## 5. License Server

22 HTTP routes. Lifecycle, startup hook and security tests read. Suite result recorded in `18`.

## 6. Mobile

24 screens enumerated; auth/staff/MFA/queue services read. **Mobile tests were not executed**
(Expo/Jest run not part of this session); no mobile claim in this package is presented as measured.

## 7. What was NOT verified (and why)

| Area | Status | Reason |
|---|---|---|
| Browser-rendered UI on every page/role | **NOT EXECUTED** | No browser session was driven; a page rendering cannot be inferred from source. |
| Live API calls against a running stack | **NOT EXECUTED** | No disposable seeded server was started; the suites use in-process TestClient/ASGI. |
| Live PostgreSQL behaviour, RLS, query plans | **BLOCKED** | Suites use SQLite; no live DB was connected. |
| Cross-tenant exploit reproduction | **BLOCKED** | Would require seeded multi-school data and live requests. |
| Deployment/nginx/TLS behaviour | **NOT EXECUTED** | Requires hosts; static config only. |
| Load/performance measurement | **NOT EXECUTED** | No k6/locust run; no timing claims made. |
| Mobile runtime | **NOT EXECUTED** | No emulator/device run. |
| Secret rotation / credential state | **NOT ASSESSED** | Out of scope and unsafe without owner action. |

## 8. Confidence statement

- Source-level findings: **HIGH** — file and line recorded, most re-tested.
- Route-resolution findings: **HIGH** — computed, not inferred.
- Test results: **HIGH** — commands and exit codes recorded.
- Runtime UI/DB/deployment behaviour: **NOT CLAIMED**.
