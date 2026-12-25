# 03 — Forms and Input Test Matrix

**Execution status:** no form was submitted at runtime. There was no isolated, running stack
(Docker daemon unavailable) and the audit rules forbid pointing tests at production data.
Everything below is therefore **source-level**: the frontend control, the backend schema that
receives it, and the service behaviour that follows. A runtime test matrix is specified so the
implementation agent can execute it against a scratch stack.

---

## 1. Control inventory (frontend, all 244 routes)

Scan of every `page.tsx` for `<Input`, `<select`, `<Textarea`:

| Measure | Count |
|---|---|
| Pages containing at least one form control | **81** |
| `<Input>` instances | **242** |
| raw `<select>` instances | **59** |
| `<Textarea>` instances | 3 |
| `<Label>` instances | 112 |
| `<form onSubmit>` pages | 38 (40 files reference `onSubmit`) |
| Inputs with `required` | 84 |
| Inputs with `min` / `max` | 34 / 19 |
| Inputs with `maxLength` | 10 |
| Inputs with `id` (label association) | 56 |
| Inputs with `aria-label` | 2 |
| Inputs with `type="email"` / `pattern` | **0 / 0** |
| Selects with `id` / `required` | 5 / 2 |

### Page-level inventory (81 form-bearing routes)

Counts are `Inputs / selects / textareas / labels`.

| Route | I/S/T/L |
|---|---|
| `/admin/academic-years` | 3/0/0/0 |
| `/admin/branches/[id]` | 5/0/0/0 |
| `/admin/branches/new` | 6/0/0/0 |
| `/admin/classes` | 5/0/0/3 |
| `/admin/directors/new` | 5/0/0/0 |
| `/admin/exports` | 2/0/0/2 |
| `/admin/password-recovery` | 2/0/1/0 |
| `/admin/school` | 10/0/0/0 |
| `/admin/settings` | 4/0/0/0 |
| `/admin/setup` | 0/1/0/0 |
| `/admin/students/register` | 0/7/0/0 |
| `/admin/subjects` | 2/0/0/3 |
| `/admin/telegram` | 1/0/0/0 |
| `/admin/timetable` | 0/6/0/0 |
| `/cafeteria/pos` | 1/0/0/0 |
| `/cafeteria/products` | 4/0/0/0 |
| `/corporate/card-design` | 10/0/0/12 |
| `/corporate/card-printing` | 2/2/0/0 |
| `/corporate/departments/new` | 2/0/1/3 |
| `/corporate/departments` | 1/0/0/0 |
| `/corporate/employees/[id]` | 4/2/0/6 |
| `/corporate/employees/new` | 4/2/0/6 |
| `/corporate/employees` | 1/0/0/0 |
| `/corporate/nfc-scan` | 1/1/0/0 |
| `/corporate/qr-scan` | 0/1/0/0 |
| `/director/audit` | 1/0/0/0 |
| `/director/registrars/new` | 4/0/0/0 |
| `/director/staff/new` | 4/2/0/0 |
| `/director/teachers/new` | 6/0/0/0 |
| `/finance/invoices/new` | 3/0/0/5 |
| `/finance/payments` | 3/0/0/6 |
| `/hr/employees` | 0/1/0/0 |
| `/hr/leave-requests/new` | 0/2/0/0 |
| `/hr/leave-requests` | 0/1/0/0 |
| `/inventory/items` | 6/0/0/0 |
| `/inventory/purchases` | 8/0/1/9 |
| `/inventory/suppliers/[supplierId]/statement` | 4/0/0/4 |
| `/inventory/suppliers` | 4/0/0/0 |
| `/academic/classes` (legacy) | 2/0/0/2 |
| `/academic/exams` (legacy) | 3/1/0/0 |
| `/academic/gradebook` (legacy) | 1/2/0/0 |
| `/academic/promotion` (legacy) | 0/2/0/0 |
| `/academic/sections` (legacy) | 2/0/0/3 |
| `/academic/subjects` (legacy) | 2/0/0/4 |
| `/academic/timetable-editor` (legacy) | 4/4/0/0 |
| `/academic/timetable` (legacy) | 0/2/0/0 |
| `/calendar` (legacy) | 5/2/0/0 |
| `/inventory/categories` (legacy) | 2/0/0/0 |
| `/procurement` (legacy) | 5/0/0/0 |
| `/library/books` | 5/1/0/0 |
| `/library/borrow` | 2/0/0/0 |
| `/parent/messages` | 2/0/0/3 |
| `/parent/profile` | 7/0/0/0 |
| `/activate/admin` | 8/0/0/0 |
| `/activate/branch` | 2/0/0/0 |
| `/activate/main` | 8/0/0/0 |
| `/activate` | 1/0/0/0 |
| `/activate/reset-password` | 4/0/0/0 |
| `/forgot-password` | 1/0/0/0 |
| `/login` | 2/0/0/0 |
| `/recovery/emergency` | 3/0/0/0 |
| `/reset-password` | 2/0/0/0 |
| `/registrar/documents` | 1/0/0/0 |
| `/registrar/nfc` | 3/0/0/0 |
| `/registrar/parents` | 1/0/0/0 |
| `/registrar/promotions` | 0/2/0/0 |
| `/registrar/students/[id]/edit` | 1/1/0/0 |
| `/registrar/students/new` | 4/2/0/0 |
| `/registrar/transfers` | 2/1/0/0 |
| `/super-admin/branches/new` | 6/0/0/7 |
| `/super-admin/licenses/new` | 1/1/0/4 |
| `/super-admin/login` | 2/0/0/0 |
| `/super-admin/schools/new` | 9/0/0/9 |
| `/super-admin/settings` | 11/3/0/16 |
| `/super-admin/support` | 1/0/0/0 |
| `/teacher/attendance/scanner` | 0/2/0/0 |
| `/teacher/grades/enter` | 1/0/0/2 |
| `/teacher/marksheet` | 0/3/0/0 |
| `/teacher/profile` | 8/0/0/0 |
| `/teacher/results` | 0/1/0/0 |
| `/parent/payments` | 0/1/0/0 |

---

## 2. Server-side validation of the highest-risk forms

Schemas read from `backend/app/schemas/*.py`.

### 2.1 Login (`/login`, `/super-admin/login`) — `LoginRequest`
| Field | Type | Constraints | Notes |
|---|---|---|---|
| `email` | `str \| None` | `max_length=255` | **Not `EmailStr`**; no format check |
| `employee_id` | `str \| None` | `max_length=50` | Alternative identifier |
| `password` | `str` | `min_length=8`, `max_length=128` | Rejects < 8 before any auth work |
| `device_fingerprint` | `str \| None` | `max_length=64` | Optional |

Server: brute-force counter (`_check_brute_force`, per IP + per identifier), rate limit
5/300 s (`LOGIN_RATE_LIMIT`), constant-time password verify via passlib, generic 401 message
("Invalid email/employee_id or password") — no user enumeration on this path.

### 2.2 Student registration (`/registrar/students/new`, `/admin/students/register`) — `StudentCreate`
| Field | Constraints |
|---|---|
| `first_name`, `last_name` | `min_length=2`, `max_length=100` (required) |
| `middle_name` | `min_length=1` (create) / `min_length=2` (update) — **inconsistent** |
| `gender` | `pattern="^(male|female)$"` (lowercase only) |
| `date_of_birth` | `date` (required, no range check — future dates accepted) |
| `grade_id`, `section_id`, `academic_year_id` | optional strings, **not validated to exist in the caller's school** |
| `blood_group` | `pattern="^(A[+-]\|B[+-]\|AB[+-]\|O[+-])$"` |
| `school_id`, `branch_id` | accepted but **overridden** by `create_student` for non-superusers (tenant pinning — correct) |
| `address`, `nationality`, `stream`, `medical_notes`, `photo_url`, `emergency_contact` | optional, unbounded strings |

### 2.3 Invoice creation (`/finance/invoices/new`) — `InvoiceCreate`
| Field | Constraints |
|---|---|
| `student_id` | required string, **no existence/tenant check before write** |
| `academic_year_id` | required string, no existence check |
| `due_date` | `date`, no `>= issue_date` check |
| `lines` | `list[dict]` — **untyped**; service subscripts `line["amount"]` and `line["description"]` |

### 2.4 Payment recording (`/finance/payments`) — `PaymentCreate`
| Field | Constraints |
|---|---|
| `invoice_id`, `student_id` | optional |
| `amount` | `Decimal` — **no `gt=0`, no max** |
| `payment_method` | `max_length=50` (free text, not an enum) |
| `payment_date` | `date`, period check via `_check_period` |
| `idempotency_key` | required by the endpoint (`400` if missing); unique per school |

### 2.5 School creation (`/super-admin/schools/new`) — `SchoolCreateRequest`
`name` 2–255, `code` 2–50, `email`/`website`/`logo_url`/`address`/`phone` optional and
**unvalidated** (no `EmailStr`, no URL validation), `license_key` optional (creates a MAIN
licence row; duplicate key → 409).

### 2.6 Licence creation (`/super-admin/licenses/new`) — `LicenseCreateRequest`
`key` 10–255 (no format check), `license_type` free string (case-normalised in service),
`valid_from`/`valid_until` optional datetimes with **no ordering check**, `max_users` optional
int (**can be 0 or negative**), `school_id` optional.

### 2.7 Installer super-admin (`/installer/super-admin`) — `InitializeSuperAdminRequest`
`fingerprint`, `master_setup_key`, `super_admin_license`, `email`, `password` are all bare
required strings: **no password strength check, no email format check**, on the most
privileged account in the product (ZEN-017).

### 2.8 School admin setup (`/setup/admin`) — `SetupAdminRequest`
`full_name` 2–255, `email` `max_length=255` (**no format**), `password` 8–128 (no complexity —
`validate_password_strength` is **not** called here, unlike `/auth/register`).

---

## 3. Test matrix (defined, not executed)

For every field the applicable subset of the following cases is defined. "Expected" is derived
from the schema/service above, never invented.

| ID | Category | Expected behaviour | Status |
|---|---|---|---|
| T-01 | Valid ordinary input | 200/201 + persisted row | NOT EXECUTED |
| T-02 | Empty string on required field | 422 (Pydantic) | NOT EXECUTED |
| T-03 | Missing required key | 422 | NOT EXECUTED |
| T-04 | Whitespace-only required text | **Accepted** (no strip in most schemas) — see F-03 | Source-verified |
| T-05 | Leading/trailing whitespace | Stored as-is (emails not normalised/lower-cased) | Source-verified |
| T-06 | Boundary min / max | 422 outside `min_length`/`max_length` where declared | Source-verified |
| T-07 | Boundary int/decimal (e.g. `max_users=0`, `amount=-50`) | **Accepted** (`max_users`, `amount` unconstrained) | Source-verified (ZEN-016) |
| T-08 | Wrong data type (`"abc"` for int/date) | 422 | Source-verified |
| T-09 | Malformed email | **Accepted** (`email: str`) | Source-verified (ZEN-010) |
| T-10 | Amharic/Unicode text | Accepted (no ASCII constraint) | Source-verified |
| T-11 | Very long input | 422 only where `max_length` declared; free-text fields unbounded | Source-verified |
| T-12 | Duplicate unique value (school code, email, licence key) | 409 | Source-verified (service `ConflictException`) |
| T-13 | Invalid dropdown value | 422 where `pattern`/enum exists (gender, status); otherwise **accepted** | Source-verified |
| T-14 | Invalid date range (`due_date < issue_date`) | **Accepted** | Source-verified |
| T-15 | File upload type/size | `UploadLimitMiddleware` caps size; MIME type not validated | Partly source-verified |
| T-16 | Repeated submission | Payments: `idempotency_key` required → replay-safe. Invoices/students: **no dedupe** | Source-verified |
| T-17 | Unauthorised submission | Route-level `require_permission` → 403 | Source-verified per route |
| T-18 | `lines[]` missing `amount`/`description` | **500 KeyError** (ZEN-015) | Source-verified |
| T-19 | CSRF header missing on mutation | 403 `AUTH_CSRF_INVALID` | Source-verified |
| T-20 | 4xx/5xx shape | `{detail, code, request_id}` for `AppException`; bare `{detail}` for `HTTPException` | Source-verified |

---

## 4. Findings from the form audit

**F-01 (HIGH, CONFIRMED, ZEN-015).** `POST /api/v1/invoices` persists before validating the
student and accepts untyped lines.
`finance_service.create_invoice` (`backend/app/services/finance_service.py:289-318`) computes
`total` from `line["amount"]`, inserts invoice + lines, calls `db.commit()` at line 309, and
only then looks the student up — raising `NotFoundException` **after** the commit. Result:
an invoice row survives a 404 response, and a line missing `description`/`amount` raises
`KeyError` → 500 instead of 422.

**F-02 (MEDIUM, CONFIRMED, ZEN-016).** `PaymentCreate.amount` has no positivity constraint and
`record_payment` never checks it. A negative amount reduces `invoice.paid_amount`, writes a
negative payment row and posts a journal entry (only the `> total_amount` overpayment guard
exists).

**F-03 (LOW, source).** No schema strips whitespace; `middle_name` differs between create
(`min_length=1`) and update (`min_length=2`), so a single-character middle name can be created
but not re-saved.

**F-04 (MEDIUM, CONFIRMED, ZEN-017).** The installer creates `is_superuser=True` with a
schema that validates neither password strength nor email format.

**F-05 (LOW, source).** `StudentCreate.grade_id/section_id/academic_year_id` are not verified
to belong to the caller's school before insertion; only `school_id` is pinned. A foreign
`section_id` would create a student referencing another tenant's section (FK satisfied,
tenant filter later hides the section, producing a student with no visible section).

---

## 5. What remains unverified

- No field was submitted to a live endpoint; T-01 … T-20 are **plans**, not results.
- File-upload validation (`UploadLimitMiddleware`) was read but not exercised.
- Mobile forms (`mobile-app/src/screens/*`) were reviewed only for API wiring, not field-level
  validation; they reuse the same backend schemas, so backend findings apply, but the
  client-side behaviour was not tested.
