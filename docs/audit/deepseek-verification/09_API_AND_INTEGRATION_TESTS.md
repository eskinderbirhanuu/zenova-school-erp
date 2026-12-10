# API and Integration Verification

## 1. Route surface (measured)

| Metric | Value |
|---|---|
| Decorated HTTP routes in endpoint modules | 424 (55 modules) |
| Route objects on the constructed app | **426** |
| Static routes | **293** |
| Parameterized routes | **133** |
| Shadowed static routes | **0** |
| WebSocket routes | 1 (`/api/v1/ws/notifications`) |
| Versioning | all app routers mounted under `/api/v1`; `/health/live`, `/health/ready` outside |

The shadowing scan reconstructs Starlette's declaration-order matching (including method checks and
automatic `HEAD`), which is the exact failure mode behind ZEN-001/002/003. Those three are now ordered
correctly and the scan finds no others.

## 2. Contracts verified

| Contract | Verdict | Evidence |
|---|---|---|
| Auth: cookie session, no token in login body | PASS | `_set_session_cookies`; curl needs a cookie jar |
| CSRF: `X-CSRF-Token` on mutations, exempt list limited | PASS (with note) | `constants.py:61-94`; `/auth/change-password` is exempt — impact requires knowing the current password, so recorded as an observation, not a finding |
| Rate limiting | PARTIAL | login 5/300s shared with MFA login; limiter read-modify-write (ZEN-013) |
| Role enforcement server-side | PASS | `require_permission` on routes; corporate 403 for school roles tested |
| Page-level role derivation | PASS | middleware uses signed token (`session-roles.ts`) |
| Pagination | **INCONSISTENT** | `PaginatedResponse{items,…}` and plain arrays coexist; 27 `unwrapPaginated` call sites (API-1) |
| Bulk import payload | **UNDOCUMENTED / UNSAFE** | raw list only; raw dicts → VER-001/003/004 |
| Registration | **OPEN** | accepts arbitrary `school_id`, no invite/verification (ZEN-006) |
| NFC public lookup | **PARTIAL** | rate-limited 60/min; discloses registration + school (ZEN-020) |
| Export endpoints | PASS (static) | static routes precede parameterized ones |
| Error mapping | PASS | typed exceptions → 400/403/404/409/422/503; sanitized 500s |
| Health | PASS | `/health/live`, `/health/ready` |

## 3. Cross-service integration

### School ERP ↔ Control Center / org license authority
- Contract: `POST /api/v1/heartbeat` (HMAC), `POST /api/v1/license/school-verify`, `GET /ping`.
- Verified: production refuses heartbeat when the secret is empty or a known placeholder; signature scheme
  binds timestamp + server ID + canonical body.
- **Open:** legacy `HMAC(school_code)` accepted first (ZEN-037); far-future timestamps accepted (ZEN-038);
  replay within the window has no dedup (VER-002).
- Config risk: `ZENOVA_LICENSE_SERVER` vs `LICENSE_SERVER_URL` (FORM-4) — bridged only in compose.
- Transport: self-signed HTTPS drove an internal plain-HTTP proxy path; TLS terminates at nginx (SEC-4).

### Control Center ↔ License Server
- CC authenticates to LS with `license_server_admin_password`; production now rejects shipped defaults
  (ZEN-005 fixed).
- CC integration tests spawn a real License Server subprocess and pass (part of the 111).

### School ERP ↔ Mobile (APU)
- Resolve/config endpoints exist; version-gating is non-blocking by design.
- Mobile runtime was not exercised; no claim made.

## 4. Test evidence

- Backend suite: **836 passed, exit 0** — covers auth, finance, attendance, exams, reports, licensing,
  parent/student portals, permissions, route-order and schema regressions.
- Control Center: **111 passed, exit 0**.
- License Server: **27 passed, exit 0**.
- No live HTTP call was made against a deployed stack; all API verification is ASGI-level or static.

## 5. Contract mismatches worth fixing first

1. Pagination envelope (API-1) — add a contract test that every list route returns the declared shape.
2. Bulk import body and row schema (FORM-1, VER-001) — replace `list[dict]` with a typed row model.
3. Registration `school_id` (ZEN-006) — validate existence or remove the field from the public contract.
4. Heartbeat verification (ZEN-037/038, VER-002) — one explicit verification function with named bounds.
