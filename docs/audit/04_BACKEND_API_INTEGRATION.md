# 04 — Backend API Integration

## 1. Route inventory (measured, not estimated)

Produced by importing `app.main:app` and walking `app.routes` (read-only, no server started):

| Measure | Value |
|---|---|
| `APIRoute` objects | **424** |
| path + method entries | 428 |
| unique paths | 345 |
| endpoint modules | 56 (`backend/app/api/v1/endpoints/*.py`, plus `__init__.py`) |
| duplicate path+method pairs | **0** |
| static routes shadowed by an earlier parameterised route | **3** (§3) |
| authenticated vs public routes | 377 require a signed-in user; 47 are public (5 with no dependency at all, 42 rate-limited/secret-gated) — see `06` §1 |

Largest modules: `finance.py` (47 routes), `academic.py` (43), `nfc_v2.py` (18), `students.py` (16),
`auth.py` (16), `procurement.py` (15), `inventory.py` (14), `teachers.py`, `licenses.py`, `hr.py` (13 each).

## 2. Frontend ⇄ backend contract (measured)

The repository ships its own guard, `scripts/audit-fe-api-wiring.py`, plus the pytest guard
`backend/tests/test_frontend_api_wiring.py`. Both were executed:

```
$ .venv312/Scripts/python.exe scripts/audit-fe-api-wiring.py
frontend call sites : 258
backend routes      : 424
matched paths       : 257
MISMATCHED          : 0
--- unresolved dynamic (1) — needs manual check ---
  ${BASE_URL}/auth/refresh  -> frontend\src\services\api.ts
```

That one dynamic site resolves to `POST /api/v1/auth/refresh` (exists). **Result: no frontend
call points at a missing endpoint.** This is a genuine positive; do not "fix" it.

The mobile app is **not** covered by that guard (it calls `apiGet(baseUrl, path)` rather than
`api.get(path)`). A one-off equivalent scan was run for this audit:

| Measure | Value |
|---|---|
| mobile API call sites (`apiGet/apiPost/apiPatch/apiDelete`) | 30 |
| unresolved against the 424-route table | **0** (one apparent miss was a template-literal artefact: `/teachers/me/students${qs}`) |

**Gap worth closing later:** there is no CI guard for mobile→backend drift.

## 3. Confirmed defect: three unreachable routes (ZEN-001/002/003)

Starlette resolves routes in declaration order and `/{param}` matches any single segment. Three
static routes are declared *after* a parameterised route that captures them. Proof method:
`route.matches(scope)` walked in order over `app.router.routes` (no DB, no server):

```
GET    /api/v1/students/export-excel    -> ('get_student',      '/api/v1/students/{student_id}')
GET    /api/v1/licenses/device-changes  -> ('get_license',      '/api/v1/licenses/{license_id}')
PATCH  /api/v1/teachers/me              -> ('update_teacher',   '/api/v1/teachers/{teacher_id}')
```

Scan of **all 295 static routes** found exactly these three as unreachable — nothing else.

| # | Route | Declared | Shadowed by | Consumer | User-visible effect |
|---|---|---|---|---|---|
| ZEN-001 | `GET /students/export-excel` | `students.py:277` | `students.py:112` | `(registrar)/registrar/students/page.tsx:19`, `.../students/import/page.tsx:74`, `(admin)/admin/exports/page.tsx:12` | Student spreadsheet export returns **404 "Student not found"** |
| ZEN-002 | `GET /licenses/device-changes` | `licenses.py:163` | `licenses.py:81` | `frontend/src/services/api.ts:495` (`licenseService.deviceChanges`) | Device-changes list (nav entries at `config/navigation.ts:37,85`) returns **404 "License not found"** |
| ZEN-003 | `PATCH /teachers/me` | `teachers.py:237` | `teachers.py:72` | none found in `frontend/` or `mobile-app/` | Self-profile PATCH is dead code (404 "Teacher not found"); mobile uses `GET /teachers/me/profile` only |

Fix shape (for the plan): declare static sibling routes before the parameterised route in the
same module, or constrain the parameter (`{student_id:uuid}`), and add a guard test that walks
the route table the way §3 did.

## 4. Schema / response correctness

- **`from_attributes` coverage**: `backend/tests/test_response_schema_from_attributes.py` scans
  endpoints for `Model.model_validate(orm_obj)` usage and asserts `from_attributes=True`; it
  passes (this class of bug previously caused live 500s on `/exam-types`).
- **Response typing bug class already fixed**: `LicenseResponse.max_users` was `str` vs an
  `integer` column; current code uses the correct type and the schemas compile.
- **College of bare dicts**: `InvoiceCreate.lines: list[dict]` and `InvoiceResponse` (no lines)
  mean the invoice line contract is undocumented and unvalidated in OpenAPI — see ZEN-015.
- **Money types**: finance models use `DECIMAL(15,2)`; services convert with
  `Decimal(str(...))`, which is correct. `parent_payments` query params still take `float`
  (documented in `docs/KNOWN_LIMITATIONS.md` §5) — unverified in this pass beyond the doc.

## 5. Error handling and status codes

- Central handlers exist for `AppException` (returns `{detail, code, request_id}`) and
  `RequestValidationError` (mapped to `ErrorCode`); a generic 500 handler sanitises the body
  (`backend/app/main.py:174-220`).
- One gap: `decode_token` (`backend/app/services/auth_service.py:117-129`) catches only
  `JOSEError` subclasses of type `JWTError`; a crafted token whose header claims `HS256` while
  the server is configured with RSA keys raises `JWKError`, which is **not** caught → 500
  (ZEN-014). Not an authentication bypass (verified experimentally — see `06_SECURITY`), but it
  is an avoidable 500 and log-noise vector.
- `/api/v1/settings` PUT accepts an arbitrary JSON body and stores it (documented limitation,
  ZEN-019).

## 6. Pagination and filtering

- Paginated endpoints return `{items, total, page, page_size, total_pages}` via
  `build_paginated_response`; the frontend unwraps with `unwrapPaginated` (21 hooks fixed for
  this; `frontend/src/hooks/use-api.ts:5-13`).
- `limit` is capped at 200 in `users`, `invoices`, `payments` and `students`
  (`Query(50, ge=1, le=200)`); a 500 row was previously attempted in the super-admin licence
  page and produced 422 — the cap is real.
- List endpoints without pagination (e.g. `/teachers`, `/exam-results`) return full arrays;
  acceptable at current data volumes, a scaling risk at 20 000 students
  (`docs/audit/13_PERFORMANCE.md` already lists this; not re-measured here).

## 7. Integration gaps found

| # | Gap | Evidence | Severity |
|---|---|---|---|
| I-1 | Invoice created before student validation / untyped lines | §3 of `03`; `finance_service.py:289-318` | HIGH |
| I-2 | Negative payment accepted | `finance_service.py:383-426` | MEDIUM |
| I-3 | Installer password unconstrained | `installer.py:167-232` | MEDIUM |
| I-4 | No mobile→backend wiring guard in CI | only `scripts/audit-fe-api-wiring.py` (frontend) exists | LOW |
| I-5 | Mobile has no equivalent of `ResponseSchema.from_attributes` / route-shadow guard | — | LOW (no defect found, only missing safety) |

## 8. Not verified

- No endpoint was called against a database. Status codes quoted as "source-verified" come from
  reading the handler and service, not from a request.
- The 424-route permission classification was done from FastAPI's dependency tree; it proves
  *which dependency* runs, not that every permission string is semantically correct.
