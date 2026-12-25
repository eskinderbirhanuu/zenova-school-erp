# Phase 8 — Database & Data Integrity Audit (2026-10-29)

**Zero-change note:** no DB connection opened, no schema altered, no destructive inspection. Evidence: 121 model definitions, 50 migrations, seeds, and prior live-stack verifications.

## 1. Migration chain (re-verified with corrected parser)

- 50 revisions, **1 root, 1 head** (`g7h8i9j0k1l2_remote_suspend_persistence`), one legitimate merge migration (multi-parent `down_revisions` tuple). Earlier "3 heads" reading was a regex artifact — corrected.
- All migrations carry `downgrade()` (AGENTS.md rule); spot-verified across recent additions (`ab1c2d3e4f50` heartbeat, `e5f6a7b8c9d0` push devices, `12ab34cd56ef` attendance batch, `36bb7866750b` MFA columns, `9663cee3ff8a` type fixes, `d1e2f3a4b5c6d7e8` semester school_id nullable correction).
- Known deploy gotcha (operational, not code): rebuilt images may ship migrations past the deployed head — `alembic upgrade head` must re-run on image refresh (login 500'd once on missing `users.preferences` until migrated).

## 2. Schema integrity findings (historical fixes verified in code)

| Area | Fix | Guard |
|---|---|---|
| `sync_queue.retry_count/priority`, `webauthn_credential.sign_count` | String→Integer type fixes (migration `9663cee3ff8a`) | tests |
| `users.mfa_enabled/mfa_secret/mfa_backup_codes` | model existed without migration → login 500 on fresh deploys; migration `36bb7866750b` added | fresh-install verified |
| `students.middle_name` NULLs | schema `str \| None` | tests |
| `semesters.school_id` | backfilled; nullable per migration | report-card path green |
| `users.created_at` no DB default | seeds set NOW() (UserResponse requires it) | seed scripts encode the rule |
| `user_roles.assigned_at` NOT NULL, Python-side default only | seeds set explicitly | seed scripts encode the rule |

## 3. Tenant isolation / scoping pattern (static review)

- Multi-tenancy is **school_id column scoping** in queries (single shared DB per school server in school mode; CC holds org-level tables). Verified pattern: services filter by `school_id` resolved from current user; role-permission deps (`STUDENT_VIEW`, `LICENSE_MANAGE`, etc.) gate reads; report-card ownership gate restricts to self/linked-parent when not staff.
- No Postgres RLS is used — isolation relies on application-layer scoping. This is consistent across the codebase but is a single point of failure: any new endpoint that forgets `school_id` leaks cross-school rows. Recommend a lint/test harness that flags models-with-school_id queried without scoping (17, Stage 2). The corporate endpoints demonstrate the failure mode exists (403 enforcement `PERM_001` verified historically).
- `Parent`↔`User` linkage via `Parent.user_id` (the old `User.parent_id` bug class is dead — `get_parent_for_user()` is the only path now).

## 4. Data lifecycle

- Backups: `backup-worker` compose service + docs; restore procedure validated in dry-runs (`zenova_prod_backup_*.sql` dumps).
- Sync queue tables exist (`sync_queue`, `attendance_batch`) and are used by implemented features (attendance idempotency); the broader sync engine is absent (see 05/17).
- Audit logs: flush regression tests exist (`test_audit_flush_regression.py`); middleware writes audit rows.

## 5. Risks

| ID | Severity | Finding |
|---|---|---|
| DB-1 | MEDIUM | Isolation depends entirely on app-layer `school_id` scoping (no RLS); one unscoped query = cross-tenant leak. Mitigation: automated scoping test harness. |
| DB-2 | LOW | Enum storage uses **member names** (e.g. `SUPER_ADMIN`, `ACTIVE`) — documented; any raw-SQL seeding must use names, not lowercase values. Gotcha recorded for ops. |
| DB-3 | LOW | `create_all` doesn't migrate existing tables — CC uses idempotent `ALTER TABLE` (`_ensure_customer_branding_columns`); pattern is acceptable but fragile for wider use; prefer Alembic in CC too. |
| DB-4 | INFO | Migrations must run before code deploy and rollback before code rollback (AGENTS.md) — enforce in deploy script checks (already partly in `deploy.sh`). |
