# Phase 6 — Forms & Inputs Audit (2026-10-29)

**Method:** static inventory of form surfaces + validation contracts (frontend `form` state vs backend Pydantic schemas); prior live walkthrough evidence cited. No data mutated.

## 1. Form inventory (denominators)

| Surface group | Forms | Validation evidence |
|---|---|---|
| Auth | login (email/password), MFA code (6-digit), MFA setup/verify, backup-code confirm | `login/page.tsx`, `mfa-flow.tsx`; backend `LoginRequest`, `mfa_code` field naming verified |
| Installer | super-admin activation (master key + license + password), school install (School ID + license) | `MainSchoolInstallerPage.tsx` (single implementation after duplicate-declaration fix); master-key field is `type="password"` (Playwright selector gotcha recorded) |
| Super-admin | school create (name, code, logo URL, website, license key), license create (type case-insensitive, school link), admin create (`/setup/admin`) | `LicenseCreateRequest.school_id`, `SchoolCreateRequest.website/logo_url/license_key` fixes verified in schemas |
| Registrar | student create (wizard 3-step), bulk import (RAW LIST payload), student edit | gender enum `male\|female` lowercase, `address` string, `middle_name: str \| None` (NULL-safe fix) |
| Finance | invoice create, payment record, fee types/structures, budgets | payment idempotency keys (replay returns same ids — by design) |
| Academic | year/semester/class/section/subject/exam types/exams/results, report-card generate | `useSections` gated on `class_id` (422 fix); `total_pct` Decimal coercion fix in `grading.py` |
| Attendance | bulk entry (Present/Absent/Late/Excused), fix-a-mark PATCH | X-Idempotency-Key + `attendance_batch` table; window gate 08:00–10:00 EAT |
| Settings/other | announcements, events, corporate dept/employee, library, inventory, cafeteria products/orders | CRUD feat-check historically green |

## 2. Verified input-handling strengths

1. **Server-side Pydantic validation everywhere** — 422s are structured; the historical 422/500 bug class (schema↔model drift: `middle_name`, `max_users` type, `ExamTypeResponse.from_attributes`) is now guarded by regression test `test_response_schema_from_attributes.py` (scans all `model_validate` usages).
2. **Idempotency:** attendance bulk + payments accept replay safely (verified historically on live stack).
3. **Enum strictness:** license `LicenseType(...strip().lower())` — user input case no longer fatal.

## 3. Input-handling risks (evidence-backed)

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| FORM-1 | MEDIUM | Bulk import payload is a **raw list**, not `{students:[...]}` — undocumented contract; a `{...}` wrapper yields confusing 422 | `students.py` import endpoint; live verification 2026-08-18 |
| FORM-2 | MEDIUM | No client-side schema validation layer (zod/yup) on most forms — errors arrive only from server; UX slow on failure, but no security impact | hooks/forms spot-read |
| FORM-3 | LOW | File inputs (imports, logos) lack MIME/size pre-validation client-side; server limits not documented in API docs | import page, schools/new logo URL (URL field, not upload — OK) |
| FORM-4 | LOW | `LICENSE_SERVER_URL` env aliasing gotcha (compose passes `ZENOVA_LICENSE_SERVER`) is fixed in compose but the dual-name config remains a footgun for new deployments | `config.py`, compose mapping |
| FORM-5 | INFO | Rate-limited shared login bucket (5/300s/IP) applies to form-driven CI tests — operational, documented in 13/14 | work-state + config |

## 4. Cross-field/cross-service contract checks

- Register wizard requires valid `class_id` for sections fetch — enabled-gate prevents the 422 class; mirrors backend required-param contract.
- School-create ↔ license-create is transactional in `license_service.create_school` (license row + `main_license_key` set; duplicate key → 409) — no orphaned licenses from partial submits (verified by tests `TestCreateSchoolWithLicense`).
- MFA bootstrap chain (login → `mfa_setup_required` → setup → verify → backup codes) validated end-to-end on live VM historically; schema fields (`mfa_token`, `mfa_setup_required`) present in `schemas/auth.py`.

## 5. Test matrix recommendation (for implementation stage, not executed here)

Per form surface: happy path, invalid enum, missing required, replay (idempotent surfaces), rate-limit behavior, permission denial (403 shape), and pagination-envelope shape for list-backed selects. The 32 `from_attributes` regression test already covers one whole class; extend the same scan pattern to request schemas (`…CreateRequest` vs model columns) — recommend in 17.
