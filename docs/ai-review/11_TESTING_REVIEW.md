# Testing Review

## Existing Coverage
The backend has 37 `test_*.py` files covering auth, permissions, tenant isolation, finance, licensing, NFC, sync, MFA, password recovery, response schemas, parent/student/teacher flows, and regression cases. Frontend has dashboard unit tests and Playwright specs for auth, login, dashboard, admin, payments, NFC, teacher, student, and registrar workflows. The repository also contains Control Center and license-server tests.

## Commands Run
- `python -m pytest -q` in `backend/`: **PASS**, 546 tests passed; 8 dependency/deprecation warnings remain.
- `npm test` in `frontend/`: **PASS**, 21 tests passed using the configured single fork worker.
- `npm run type-check` in `frontend/`: **PASS**, no TypeScript errors.

## Missing/Insufficient Coverage
- HTTP-level cross-tenant negative tests for every module, not just service signatures.
- Concurrent duplicate payments and database uniqueness races.
- Sync sender authorization, body tampering, old-signature replay, actual apply semantics, and conflict resolution.
- Upload streaming/content sniffing, webhook replay, Redis outage rate limiting, secret rotation, and TLS failures.
- Complete frontend service contract tests and all role/expired-session/403/429 states.
- Production-like migration upgrade tests and query-plan/load tests.

## Recommendations
Keep CI blocking on backend/frontend baseline failures, add security regression suites, and require migration/API contract checks before deployment. Runtime and production coverage remains **UNVERIFIED — requires runtime verification**.
