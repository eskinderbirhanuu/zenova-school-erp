# Database and Persistence Verification

**Environment:** suites run against SQLite test databases created by the project's own fixtures. **No
PostgreSQL instance was connected**, no migration was applied to a live database, and no production data
was read.

## 1. Schema inventory

| Item | Measured |
|---|---|
| Model modules (`backend/app/models`) | 88 |
| `__tablename__` declarations | **121** |
| Alembic revisions | **50** |
| Roots / heads | **1 / 1** (`g7h8i9j0k1l2_remote_suspend_persistence`) |
| Merge revisions | present (tuple `down_revisions`) — explains earlier "3 heads" error |
| Revisions with no-op `downgrade()` | **3**: `3f5a9c1d2e4b`, `b4c5d6e7f8a0`, `fe06878765f8` |
| RLS policies | **0** |
| Tenant columns | `school_id` on core models; intentionally absent on corporate models (ZEN-018 decision) |

## 2. Verified integrity behaviour

| Behaviour | Verdict | Evidence |
|---|---|---|
| Invoice cannot persist for a non-existent/foreign student | **PASS** | `finance_service.py:339-343` validates before insert; commit at `:364`; regression tests exist |
| Invoice lines must have description + positive numeric amount | **PASS** | `:300-328` raises `BadRequestException`, no 500 |
| Payment amount must be > 0 | **PASS** | `schemas/finance.py:159` `Field(gt=0)`; service also guards |
| Payment idempotency | **PASS** | `idempotency_key` on payments; tests |
| Attendance batch idempotency | **PASS** | `attendance_batch` + `X-Idempotency-Key`; replay test |
| Report-card ownership enforcement | **PASS** | `_require_card_access`; phase-3 tests |
| User role change restricted to same-school roles | **PASS** | `test_users_tenant_scope.py` |
| `/roles` cannot leak another school's custom roles | **PASS** | same test file |
| QR validation scoped to caller school | **PASS** | `test_qr_tenant_scope.py` |
| Corporate data is platform-scoped | **PASS (by decision)** | `test_corporate_tenant_scope.py` (14) |
| Student import linkage integrity | **FAIL** | `user_id`/`registered_by` accepted from body (VER-001); per-row rollback can discard staged rows (VER-003) |

## 3. Tenant isolation assessment

- Every core query is scoped by `school_id` in the service layer; several regression tests pin the
  fixed leaks (users, roles, QR).
- **No database-level isolation exists.** There is no RLS, no per-tenant DB role, and nothing prevents a
  future query from omitting the filter. SEC-1/DB-1 remains **OPEN** with the correct framing: this is
  *risk*, not a demonstrated leak.
- Corporate models have no `school_id`; that is an accepted product decision (platform tenant), pinned by
  tests so a future change must be deliberate.

## 4. Migration governance

- Chain is linear and complete: one root, one head, merge node present.
- Three downgrades are `pass`, violating the documented "every migration must be reversible" rule for
  enum additions, NFC UID hashing and the merge node. These are **known and acceptable** only if
  documented as irreversible; they are currently silent. (ZEN-022, INFO.)
- No migration was executed in this audit, so runtime reversibility remains **NOT EXECUTED**.

## 5. Persistence tests not executed

| Test | Status | Why |
|---|---|---|
| Live PostgreSQL constraint behaviour | BLOCKED | no live DB |
| RLS/tenant policy tests | BLOCKED | no policies exist to test |
| Migration upgrade→downgrade→upgrade cycle | NOT EXECUTED | would require a disposable DB |
| Concurrency/duplicate-submit under load | NOT EXECUTED | no load harness |
| Cross-tenant request reproduction | BLOCKED | needs seeded multi-school deployment |

The suites do exercise ORM persistence paths, uniqueness and relationships in SQLite, which is why the
table above can mark individual flows **PASS (test)**. SQLite cannot prove PostgreSQL-specific
behaviour (numeric rounding, enum types, `server_default`, partial indexes).
