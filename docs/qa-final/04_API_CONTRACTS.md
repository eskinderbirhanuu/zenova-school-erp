# Phase 4 — API contract sweep (D)

Harness: `scripts/qa-api-contract.py`. Logs in once as ADMIN, loads the OpenAPI document
from the backend, then issues every **parameterless GET** endpoint and records the status
distribution. Read-only: no POST/PUT/DELETE is ever sent by this harness.

OpenAPI is served only inside the backend container (`GET :8000/openapi.json`); nginx does
not expose it publicly (`/openapi.json` → 307 to HTTPS, `/api/v1/openapi.json` → 404).
That is a deliberate non-exposure, not a defect, and the harness reads the spec via
`docker exec` into `deploy/backups/qa-final/tmp/openapi.json`.

**Endpoints exercised: 148** (all GETs without path parameters; parameterised routes need
real entity ids and are covered by the page sweeps and backend tests).

## Result on HTTPS with a real session

Status distribution: `{200: 108, 400: 7, 403: 19, 404: 6, 422: 7, 500: 1}`

| Status | Count | Meaning |
|---|---|---|
| 200 | 108 | fine |
| 400 | 7 | guarded domain errors (e.g. "no parent profile linked to this user") |
| 403 | 19 | correct permission denials for ADMIN (corporate, licences, sync conflicts) |
| 404 | 6 | `student-portal/*` and `teachers/me/*` "profile not found" for an ADMIN session |
| 422 | 7 | endpoint requires a query parameter the harness cannot invent |
| 500 | 1 | **real defect — B13** |

No 405s: every declared GET route is actually mounted as GET (catches route-ordering and
duplicate-router mistakes such as the `/announcements` and `/wallet/my/transactions`
shadowing found in earlier rounds).

## B13 — payments Excel export 500 (P1, fixed)

- `GET /api/v1/payments/export-excel` → `{"detail":"Internal server error","code":"INT_001"}`.
- Traceback: `AttributeError: 'Payment' object has no attribute 'status'` at
  `finance.py:532` — the row builder reads `p.status`, but `payments` has no `status`
  column (the model exposes `journal_entry_id`, `deleted_at`, amounts and dates).
- **Fix:** derive the exported state from the ledger link —
  `"posted" if p.journal_entry_id else "recorded"`.
- **Regression test:** `backend/tests/test_payments_export_status_regression.py` (3 tests:
  no journal entry, with journal entry, empty list). Passing.
- Live re-check after redeploy: status 200 with an `application/vnd.openxmlformats…`
  spreadsheet payload.

## Harness lesson (not a product defect)

The first two runs against `http://localhost:8080` reported 124–136 × 401. Cause: session
cookies are `Secure`, and Python's `http.cookiejar` refuses to send `Secure` cookies over
plain HTTP, so every authenticated call looked anonymous. Re-running against
`https://localhost` (self-signed, verification disabled in the harness only) produced the
distribution above. The browser never hits this because it talks to `https://` in
production and treats `localhost` as trustworthy.
