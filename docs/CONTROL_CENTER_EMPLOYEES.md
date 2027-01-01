# Control Center — Employees and team dashboards

**Status:** Implemented · **Scope:** `control-center/backend` + `control-center/frontend`

The Control Center hires employees into vendor teams. Each employee has their
own sign-in door, their own dashboard, and no access to the owner console.

## Model

- An **employee** is a `StaffUser` with `team` (finance, printing, support,
  operations, sales, developer) plus a profile: `full_name`, `title`.
- `team = NULL` (or `"owner"`/`"admin"`) is the **owner**: unrestricted.
- The permission matrix lives in `control-center/backend/app/core/team_permissions.py`.
  Each team holds exactly one permission key (for example `finance.view`).
- Existing databases get the new columns from `init_db()` →
  `_ensure_staff_columns()` (portable `ALTER TABLE ADD COLUMN`, idempotent).

## Flow

1. **Hire** — owner opens **Employees** in the Control Center sidebar
   (`/team/staff`), enters full name, email, job title and team.
   `POST /api/v1/team/staff` returns a one-time password once.
2. **First sign-in** — the employee opens `/team/<team>/login`, enters the
   one-time password, then completes the steps on the same page:
   change password → set up authenticator (QR + setup key) → save recovery
   codes. The flow ends on the employee's team dashboard.
   A wrong team page returns the same `Invalid credentials` as a wrong password.
3. **Work** — `/team/<team>` shows only that team's data and actions, for
   example Finance: invoices, payments, renewals, CSV export;
   Printing: print queue, reprint, batch CSV; Support: tickets and notes;
   Sales: leads, pipeline, licence requests; Operations: incidents;
   Developer: read-only health.
4. **Owner view** — the owner can open every team dashboard from the
   **Team dashboards** links on the Employees page.
5. **Employee signs in at the main console** — the shell checks
   `GET /api/v1/team/me` and redirects a non-owner account to `/team/<team>`.

## Recovery (owner action)

- `POST /api/v1/team/staff/{id}/reset-password` → new one-time password
  (shown once, forced change at next login).
- `POST /api/v1/team/staff/{id}/reset-mfa` → clears TOTP and recovery codes so
  the employee can enrol a new phone.
- Both are owner-only and audited (`staff.reset_password`, `staff.reset_mfa`).
- Server shell break-glass: `python -m app.cli create-team-user --email … --team …
  [--name …] [--title …]`, `set-team`, `reset-admin-password`, `reset-mfa`.

## Least privilege on the main console API

`require_owner` (in `app/api/v1/endpoints/auth.py`) closes the owner console
API to team accounts. It is applied to:

- `/api/v1/customers/*`
- `/api/v1/licenses/*` (except `POST /{id}/reveal`, which keeps its own team
  allow-list: owner, support, sales, with password re-entry and audit)
- `/api/v1/monitoring/*`
- `/api/v1/updates/*` (the public `/latest` stays open)
- `/api/v1/health/services`

A team employee calling those gets `403 Not allowed for your team — use your
team portal`. The legacy environment admin (no `StaffUser` row) is treated as
owner, so existing deployments keep working.

## API summary

| Method | Path | Who |
|---|---|---|
| GET | `/api/v1/team/me` | any signed-in staff account |
| GET | `/api/v1/team/staff` | owner |
| POST | `/api/v1/team/staff` | owner |
| PATCH | `/api/v1/team/staff/{id}` | owner |
| POST | `/api/v1/team/staff/{id}/reset-password` | owner |
| POST | `/api/v1/team/staff/{id}/reset-mfa` | owner |
| GET | `/api/v1/team/<team>/summary` | that team only (owner: all) |
| POST/PATCH | `/api/v1/team/<team>/…` | that team only (owner: all) |

`POST /api/v1/auth/login` returns `team` and `is_owner` with the final session
token.

## Tests

- `control-center/backend/tests/test_team_employees.py` (15): hire with
  profile, profile edit and validation, owner-only staff screen, password/MFA
  reset, owner console API closed to every team, owner and env admin still
  allowed, reveal allow-list unchanged, full first-login onboarding flow, CLI
  profile flags.
- Existing team suites: `test_team_portals.py`, `test_team_finance.py`,
  `test_team_support.py`, `test_team_sales.py`,
  `test_team_printing_operations.py`, `test_team_developer.py`.
- Full Control Center backend suite: **285 passed**.
- Control Center frontend: `tsc --noEmit` exit 0; `npm run build` exit 0.

## UI routes

| Route | Page |
|---|---|
| `/team/staff` | Owner: Employees (hire, profile, team, reset, enable/disable) |
| `/team/<team>/login` | Employee sign-in + first-login flow |
| `/team/<team>` | Employee team dashboard |
