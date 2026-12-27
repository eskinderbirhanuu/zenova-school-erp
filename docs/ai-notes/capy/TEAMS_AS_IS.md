# TEAMS_AS_IS — what the Control Center has today (Task 2 reconnaissance)

Measured on `capy/portals-i18n-2026-12-27` (base b88db0c).

## Backend (`control-center/backend`)
- One staff table: `app/models/staff.py::StaffUser` with a single free-text
  `role` column, default `"super_admin"`. No team table, no per-team
  permission model, no role enum.
- Endpoints: `auth.py`, `customers.py`, `health.py`, `licenses.py`,
  `monitoring.py`, `partners.py`, `updates.py`. There is no `teams` or
  `staff` management endpoint.
- Auth already has the hardened pieces Task 2 wants to reuse: forced password
  change on first login (`must_change_password`), TOTP MFA (`totp_secret`,
  `totp_enabled`), one-time recovery codes, lockout (`failed_attempts`,
  `locked_until`), audit log table.

## Frontend (`control-center/frontend`)
- Login screen: `src/app/components/LoginScreen.tsx` — one entry for everyone.
- No `/team/<team>/login` routes, no team dashboards, no team navigation.

## Conclusion
Teams do not exist in any form. Task 2 is greenfield work: a team/role model,
team-scoped permissions, per-team login entry, six dashboards, an owner screen
to manage team users, an Alembic-style migration (the CC uses `init_db()` +
`_ensure_*` ALTERs, not Alembic), permission tests and a Playwright tour.

## Proposed minimal design (not implemented in this pass)
1. `staff_users.team` (String, nullable) + `staff_users.permissions` (JSON list)
   so a team is data, not a code path. Migration adds the column and backfills
   existing rows with `team = NULL` (owner/admin).
2. `POST /api/v1/team-auth/login` (or `team` field on the existing login) that
   refuses when the caller's team does not match the entry page, without
   revealing whether the account exists.
3. A permission table per team in one module (`app/core/team_permissions.py`)
   with a matrix test (team x endpoint -> allowed/denied).
4. Six dashboards under `/team/<team>` reading only their own endpoints.
