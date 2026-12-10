# Control Center — Independent Verification

**Scope:** `control-center/backend` (FastAPI, 38 routes) and `control-center/frontend` (Next.js, 8 pages).
No Control Center instance was started; verification is source + test execution.

## 1. Surface

| Item | Count / detail |
|---|---|
| Backend routes | 38 |
| Frontend pages | 8: `/`, `/customers`, `/customers/[id]`, `/licenses`, `/licenses/[id]`, `/monitoring`, `/settings`, `/updates` |
| Auth | `HTTPBearer(auto_error=False)` with explicit 401; all admin routes require the bearer token |
| Token storage | `localStorage` (`useAuth.ts:11,45,55,69`) — a same-origin XSS would read it; no XSS demonstrated |
| Audit log | `services/audit.py` — ordered `created_at.desc(), id.desc()` |
| External calls | License Server client, heartbeat receiver, update storage |
| Tests | **111 passed, exit 0** (32.49 s) |

## 2. Findings status in Control Center

| ID | Verdict | Detail |
|---|---|---|
| ZEN-004 (audit ordering flake) | **FIXED — verified** | Monotonic `id` tiebreaker present with explanatory comment; suite green. The historical intermittent failure cannot recur from timestamp ties. |
| ZEN-005 (default license-server password) | **FIXED — verified** | Production refuses `ChangeMe123!`, other defaults, `CHANGE_ME…` prefixes and values <12 chars (`config.py:63-87`). |
| ZEN-036 (hash-only mode cannot start) | **OPEN — confirmed** | `config.py:55` still enforces a ≥12-char plaintext password unconditionally, while `:19` documents `SUPER_ADMIN_PASSWORD_HASH` as the alternative that ignores it. A hash-only production deployment exits at import. |
| ZEN-030 (integration tests ERROR) | **NOT REPRODUCED** | Suite ran 111/111 including the three integration tests that spawn a real License Server subprocess. Keep as monitor-only. |
| INT-1 (dual license authority) | **OPEN (design)** | The CC pins one authority via `LICENSE_SERVER_URL`; mixing Render LS and org authority is a configuration error with no startup guard. |
| INT-2 (mobile minimum_version) | **PARTIAL** | Version gating reads remote config; enforcement was not tested against a live CC. |

## 3. Authorization review

- Every admin router depends on the bearer token; `verify_token` was hardened earlier to
  `HTTPBearer(auto_error=False)` so missing tokens produce 401, not 500.
- School-facing tokens are minted with role `school` (not `super_admin`) — verified in the License Server
  code and its security tests.
- No endpoint was found that trusts a client-supplied tenant identifier for authorization.

## 4. Frontend review

- Pages are data-driven lists/forms; no service worker or offline mode.
- `localStorage` token is the main defence-in-depth concern; moving to an HttpOnly cookie would change
  the API contract and is a design decision, not a defect.
- `nginx.cc.conf` sets frame/nosniff/HSTS but **no CSP** (INF-2) — the only one of the three nginx configs
  without it.

## 5. Limitations

No login, navigation or licence action was performed against a running Control Center. The 111 tests
exercise the API in-process, including the LS subprocess integration; they do not prove browser
behaviour, TLS, or real database persistence.
