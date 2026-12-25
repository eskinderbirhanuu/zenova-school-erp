# 05 — Database and Tenant Isolation

## 1. Model inventory

| Measure | Value | How measured |
|---|---|---|
| Model modules in `backend/app/models` | 88 modules (89 files incl. `__init__.py`) | `ls` / file count |
| Modules declaring `school_id` | **78** | content scan |
| Modules without `school_id` | **10** — see §2 | content scan |
| Modules declaring `deleted_at` (soft delete) | 86 of 88 | content scan |
| `unique=True` column declarations | 36 | content scan |
| `ForeignKey(...)` declarations | 294 | content scan |
| `school_id` columns with `nullable=False` | 80 declarations | content scan |
| `school_id` declarations with `index=True` | 38 | content scan |

## 2. Models without tenant scoping (by design vs by omission)

| Model | Why it has no `school_id` | Verdict |
|---|---|---|
| `user_role.py`, `role_permission.py` | Join tables; the parent rows carry the tenant | OK |
| `currency.py` | Global reference data | OK |
| `heartbeat.py` | Fleet telemetry (one row per reporting school, keyed by school_code) | OK |
| `sync_inbound.py` | Sync bookkeeping keyed by payload id | OK (verify callers) |
| `device_fingerprint.py` | Keyed by `user_id` | OK |
| `webauthn_credential.py` | Keyed by `user_id` | OK |
| `conflict_log.py` | Keyed by entity id | OK |
| `corporate_department.py`, `corporate_employee.py` | **No tenant column at all** — access gated only by role permissions | **ZEN-018**, documented in `docs/KNOWN_LIMITATIONS.md` §1 |

## 3. Tenant-isolation audit method and result

Two independent, reproducible checks were run (read-only, no DB writes):

1. **Endpoint AST scan** — for every route handler that calls `.query(<model>)` on a model that
   has `school_id`, assert the function body mentions `school_id`.
   *Result:* 426 handlers scanned, 143 perform direct queries, **0** query a tenant model without
   mentioning `school_id`.
2. **Service AST scan** — same test for every function in `backend/app/services`.
   *Result:* 286 querying functions, **0** missing a `school_id` argument or mention.

**Limitation (stated deliberately):** this is a heuristic. A function that scopes one model and
then loads a related model through a relationship (e.g. `invoice.student.school_id`) would pass
while still trusting the relationship. The repository's own isolation tests partially cover that
gap: `tests/test_tenant_isolation.py` (16 tests), `test_users_tenant_scope.py` (6),
`test_qr_tenant_scope.py` (5), `test_my_wallet_transactions.py` (8) — all passing.

Spot verifications of object-level authorisation read in full:

- `PATCH /users/{user_id}` — rejects a target from another school (`users.py:129`), blocks
  `SUPER_ADMIN` assignment, and rejects a role owned by another school (`users.py:139-152`).
- `POST /students` — body `school_id`/`branch_id` honoured **only for superusers**
  (`students.py:38-41`); everyone else is pinned to their own tenant.
- `GET /students/{id}` — 404 for a foreign student, plus `assert_student_accessible` for
  parent/student accounts (`students.py:112-131`).
- Finance — invoices/payments filter `school_id`; `record_payment` rejects a foreign
  `invoice_id` with 404 (never silently accepted).

**Exception found:** `create_invoice` commits the invoice before resolving the student, so a
foreign/unknown `student_id` produces a persisted invoice plus a 404 (ZEN-015, `04` §3).

## 4. Referential integrity and constraints

- Strong points: composite `UniqueConstraint`s for tenant-scoped uniqueness —
  `uq_payments_school_payment_number`, `uq_payments_school_idempotency_key`,
  `uq_role_school_name`, `uq_prefix_school_year`, `uq_attendance_batch_key`.
- `users.email` and `users.employee_id` are globally unique (correct for a multi-school login
  that resolves the user first and the school second).
- **Missing constraint class:** no DB-level `CHECK` for monetary positivity or for
  `debit = credit`; both are enforced only in service code, and the service does not enforce
  payment positivity (ZEN-016).
- **No DB-level Row-Level Security** (documented; tenancy is application code only). A single
  missed `school_id` filter would leak across schools — which is exactly why the AST scans and
  the isolation test suite matter.

## 5. Migrations

| Measure | Value |
|---|---|
| Migration files | 50 |
| Heads | **1** (`g7h8i9j0k1l2`, "Persist remote suspend directives beyond Redis TTL") |
| `op.create_table` calls | 121 |
| Migrations with `downgrade()` | 50 (all define it) |
| Migrations whose `downgrade()` is a bare `pass` | **3** |
| Local DB revision (`alembic current`) | `f1b0c3d4e5f6` — **one revision behind head** |

The three no-op downgrades are
`3f5a9c1d2e4b_add_license_enum_values.py` (Postgres enum addition),
`b4c5d6e7f8a0_hash_existing_nfc_card_uids.py` (data transformation), and
`fe06878765f8_merge_password_recovery_and_indexes.py` (a merge node, legitimately empty).
`AGENTS.md` requires every migration to be reversible; two of the three cannot be reversed
without data loss and should be documented as such rather than left silently empty (**ZEN-022**
covers the drift finding; the no-op downgrades are an INFO item in `09`).

`alembic current` shows the **local development database is one migration behind head**
(`users.preferences` was added by `f1b0c3d4e5f6` in the same tree that ships
`g7h8i9j0k1l2`). This is environment drift, not a code defect — but any test that touches
`/users/me/preferences` against that DB would fail. It also confirms the deploy checklist item
"run migrations before code" matters: a rebuilt image shipping a new revision against an
un-migrated DB is the failure mode recorded in `AGENTS.md` (login 500 on missing
`users.preferences`).

## 6. Data-integrity findings

| # | Finding | Evidence | Severity |
|---|---|---|---|
| D-1 | Invoice persisted before student validation; `lines` untyped (`KeyError` → 500) | `finance_service.py:289-318` | HIGH |
| D-2 | Negative payment amount accepted; reduces invoice balance and posts a journal entry | `finance_service.py:392-417`; `PaymentCreate.amount: Decimal` | MEDIUM |
| D-3 | `max_users` on a licence accepts 0/negative | `schemas/license.py:32` | LOW |
| D-4 | `grade_id`/`section_id`/`academic_year_id` on a student are not validated against the caller's school | `schemas/student.py:25-27`, `student_service.create_student` | LOW |
| D-5 | `COALESCE`-style drift risk: `CafeteriaOrder.total` stored independently of its items (documented) | `docs/MODULES.md` | LOW (known) |

## 7. Not verified

- No schema was introspected from a live database (only Alembic metadata and model source);
  a model/migration mismatch outside the tested paths would not have been caught.
- No index/query-plan analysis was performed; index coverage for reporting queries is unknown.
- Data-volume behaviour (20 000 students) was not measured.
