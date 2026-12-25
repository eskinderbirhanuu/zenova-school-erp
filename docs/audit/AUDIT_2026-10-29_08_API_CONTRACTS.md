# Phase 7 — API & Service Contracts Audit (2026-10-29)

**Denominator:** 424 HTTP endpoints + 2 WS in school backend (57 router files), 38 CC endpoints, 23 LS endpoints. Depth: security/auth/licensing/heartbeat INSPECTED; full 424-route per-handler line audit remains pattern-level (disclosed).

## 1. Endpoint inventory (verified counts)

- School backend: 424 endpoint decorators (`@router.(get|post|put|patch|delete)`) + 2 WebSocket endpoints, 57 files under `app/api/v1/endpoints/`.
- Versioning: everything under `/api/v1/` per AGENTS.md; feature modules add routers under v1. No `/api/v2` exists (none needed yet — note in 17).
- Public/unauthenticated set: 47 endpoints + 2 WS ≈ 49 of 426; remainder require auth; 10 licensed-feature routes (NFC/QR/attendance windows) — counts consistent with Stage A.

## 2. Contract conventions (verified)

| Convention | Evidence | Status |
|---|---|---|
| Cookie session (HTTP-only) | `/auth/login` returns `access_token: null`; `_set_session_cookies` sets cookies; curl needs `-c/-b` | VERIFIED |
| CSRF | `/api/v1/auth/csrf-token` mints token cookie; mutations require `X-CSRF-Token` header; machine-to-machine paths exempted (`constants.py`: `/license/ping`, `/license/school-verify`, `/heartbeat`) | VERIFIED |
| Pagination envelope | Some endpoints return `{items:[...]}`; others plain arrays — handled client-side by `unwrapPaginated` (21 hooks) | DUAL CONVENTION (risk noted) |
| WS auth | `ws.py` accepts `access_token` cookie (query `token` supported for non-browser clients); registered in `router.py` | VERIFIED |
| Error shape | `{detail: {code: "PERM_001"|"CONFLICT"|…, message}}`-style structured errors; sanitized 500s (no internals leaked) — enforced by exception handlers in `main.py` | VERIFIED |

## 3. Cross-service contracts (deep-read)

1. **Org-as-license-authority** (`license_authority.py`): `GET /license/ping`, `POST /license/school-verify` (delegates `verify_license`, returns valid/license_type/status/valid_until/max_users), `POST /heartbeat` (HMAC-SHA256 of `school_code` with `SYNC_SECRET`/`HEARTBEAT_SECRET` when set; accepts without secret for compatibility — flag in 10). School side: `license_authority_client.py` verifies at startup, caches `license:status` in Redis (TTL 1800s) — stale-cache operational trap documented (clear via redis DEL or restart).
2. **Heartbeat → control directives:** school heartbeat every 1h; org derives `{suspend, force_verify, message}` from license status; school `apply_remote_control()` writes/clears Redis cache. Persisted org-side in `SchoolHeartbeat` (migration `ab1c2d3e4f50`).
3. **CC APU public API:** `POST /api/v1/public/schools/resolve` (branding + features; active customers; domain `LIKE 'code.%'` or exact), `GET /api/v1/public/config` (remote_config.json). `ResolveResult.kind` distinguishes found/not_found/network/config/invalid — mobile shows correct error semantics.
4. **FCM push:** `FEATURE_PUSH`-gated device-token endpoints; service-account OAuth2 JWT relay; pref-respecting; prunes `UNREGISTERED` tokens. Needs `FCM_PROJECT_ID` + `FCM_CREDENTIALS_JSON` per school (deploy prerequisite, documented).

## 4. Contract defects / risks (this stage)

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| API-1 | MEDIUM | Dual pagination envelope (array vs `{items}`) — every new endpoint must be manually classified; 21-hook unwrap is a workaround, not a fix | `use-api.ts`, queries.ts |
| API-2 | MEDIUM | 4 dead frontend hooks call non-existent endpoints (ZEN-039, cross-ref 16) | `queries.ts` |
| API-3 | LOW | Heartbeat accepts requests without HMAC when secret unset — intentional bootstrapping fallback; must be forced ON in production configs | `license_authority.py:79-120` |
| API-4 | LOW | `/wallet/my/transactions` vs `/wallet/{student_id}/transactions` route-order regression class — fixed and now guarded by `test_my_route_matches_before_wallet_student_id_route` (finance_router.routes matching, FastAPI 0.138-compatible) | `finance.py` |
| API-5 | INFO | `NEXT_PUBLIC_WS_URL` in school-erp compose defaults `ws://localhost:8000/ws` — path differs from actual `/api/v1/ws/notifications`; compose file under `school-erp/` is the legacy/template stack, but drift should be corrected | `school-erp/docker-compose.yml:84` |

## 5. Verified-good contract hygiene

- Response-schema `from_attributes` sweep (32 schemas) + regression scanner test — closes the silent-500-on-list-endpoints class.
- Route-order guard tests for parameterized-vs-static collisions.
- Case-insensitive license type; `school_id` now honored on license create (no silent field drop).
- Structured error codes (`PERM_001`, `CONFLICT`, 409 pre-checks in corporate service) — consistent machine-readable failures.
