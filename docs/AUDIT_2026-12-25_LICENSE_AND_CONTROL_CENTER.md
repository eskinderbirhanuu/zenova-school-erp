# ZENOVA — Audit 2026-12-25: licence + Control Center, run live on this PC

**Scope:** the licence lifecycle end to end (Control Center → licence server → school
installer → school runtime → heartbeat → suspend/reactivate) and the Control Center's
own API/UI path, executed against three live processes on the Windows PC:

| Process | Port | Database |
|---|---|---|
| Control Center backend | 8001 | `zenova_control` (PostgreSQL 5432) |
| licence server (`license-server/`) | 8002 | `zenova_cloud.db` (SQLite) |
| school backend | 8000 | `zenova_audit` (fresh → alembic head), then `zenova_e2e` |
| school frontend (Next dev) | 52759 | — |

Branches: `feature/two-machine-license-test` was checked out in the main folder and
`feature/round3-real-school` is newer (2026-12-25 14:23). The audit worktree
`../ZENOVA-audit` was created from `feature/round3-real-school`.

---

## Findings

### F1 — P0 — the Control Center cannot start on `feature/two-machine-license-test` (FIXED by using round3)

*Symptom:* `python -m uvicorn app.main:app` in `control-center/backend` exits with

```
ImportError: cannot import name 'license_status' from 'app.services'
```

*Root cause:* `app/api/v1/endpoints/customers.py:19` and `partners.py:18` import
`app.services.license_status`, but that module does not exist on this branch. It does
exist on `feature/round3-real-school` (87 lines: `status_of`, `status_for`,
`statuses_for`, `is_locked`, `lock_message`, `UNKNOWN`).

*Impact:* the whole Control Center backend is dead on that branch — no login, no
licences, no heartbeat.

*Resolution:* the audit ran from a worktree at `feature/round3-real-school`
(which carries the module and the newer lease/fleet code). Before shipping a build
from `feature/two-machine-license-test` this file must be merged in.

### F2 — P0 — `installer/initialize-main` returns HTTP 500 on a fresh school (FIXED)

*Symptom:* after a Control Center licence was created and validated, `POST
/api/v1/installer/initialize-main` returned **500**.

*Root cause (server traceback):*
`sqlalchemy.exc.DataError: value too long for type character varying(255)` on

```
UPDATE licenses SET machine_fingerprint=..., hardware_id=..., ...
```

`licenses.hardware_id` was `VARCHAR(255)`, but `bind_license_to_hardware`
(`license_crypto.py:1097`) writes `encode_hardware_components(...)` — base64 of the
8-component JSON. On this Windows host that payload is **~344 characters**, so every
install on that host failed and a fresh school could never be activated.
The transaction rolled back cleanly (no half-provisioned school/licence row).

*Fix (in `../ZENOVA-audit`):*

- Alembic `d8a3b1c5e7f2_widen_license_hardware_id_to_text.py` — `licenses.hardware_id`
  `VARCHAR(255)` → `TEXT` (reversible).
- `app/models/license.py` — column is `Text`.
- `tests/test_license_hardware_id_capacity.py` — asserts the column is unbounded and
  documents that a realistic full payload is > 255 chars.

*Verified:* after `alembic upgrade head`, `initialize-main` returned **201**
(`SRV-573061543EC7`), admin login 200, `/api/v1/dashboard/overview` 200,
`/licenses/status/current` 200.

### F3 — P1 — the checked-out frontend crashes every role page (round3 has the fix)

*Symptom:* in the main folder (`feature/two-machine-license-test`) every `/admin/*`
page renders the error boundary ("Something went wrong — An unexpected error occurred
while loading this page").

*Root cause (browser console):*

```
ReferenceError: previousFocusRef is not defined
    at RoleLayout.useEffect (role-layout.tsx:370:20)
```

`frontend/src/components/layout/role-layout.tsx` uses `previousFocusRef.current` at
lines 221/226-228 but the `useRef` declaration is missing on this branch. It is
present on `feature/round3-real-school` (line 209: `const previousFocusRef = useRef<HTMLElement | null>(null)`).

*Impact:* the school ERP UI is unusable for every role on that branch.
*Resolution:* audit used the round3 worktree (admin dashboard renders normally).

### F4 — P2 — licence timestamps shift by the host's UTC offset (FIXED)

`licenses.expires_at` / `issued_at` / `activated_at` are PostgreSQL `timestamp without
time zone`. `generate-key` passes an aware UTC datetime (`2027-12-31T00:00:00Z`) and
psycopg2 stores it converted to the server's local zone; reading it back and
`.replace(tzinfo=UTC)` then treats the shifted value as UTC.

Observed on this PC (UTC+3): licence created with `expires_at 2027-12-31T00:00:00Z`
came back as `2027-12-31T03:00:00` on both the CC (`GET /licenses/1`) and the school
(`GET /licenses/status/current`). On a UTC container this is invisible, but on any
non-UTC host a licence expires 3 h late (or early for negative offsets).

*Fix:* `control-center/backend/app/database.py` now pins every PostgreSQL connection to UTC
(`SET TIME ZONE 'UTC'` on connect), so an aware UTC value lands in the naive column as UTC.
Verified live: a licence issued with `2027-12-31T00:00:00Z` now reads back `2027-12-31T00:00:00`
(was `03:00:00`). Rows written before the fix keep the old shifted value.

### F5 — P2 — suspended licence message says "deactivated" (FIXED)

`POST /api/v1/licenses/validate-public` returns
`{"valid": false, "message": "License is deactivated", "status": "suspended"}`
for a suspended licence (`_validate_local_license` hits the `not lic.is_active` branch
before the `status != ACTIVE` one). The status field is right; the human message is
wrong and reads like a revoked/destroyed licence.

*Fix:* the message now names the row's state — `License is suspended` / `License is revoked`.
Regression test: `test_suspended_and_revoked_messages_name_the_actual_state` in
`control-center/backend/tests/test_license_validation.py`. Verified live for suspended.

### F6 — P2 — login form leaks the password into the URL if JS is not hydrated (FIXED)

`frontend/src/app/(public)/login/page.tsx` renders `<form onSubmit={handleSubmit}>`
with no `method`/`action`. If React has not attached yet (cold dev compile, blocked
chunk, slow link), clicking **Sign In** performs the browser's default GET submit:
the URL becomes `/login?email=…&password=…` and the password sits in the address bar
and history.

Observed directly: opening the dev server via `127.0.0.1` (Next 16 blocks
cross-origin dev resources → no hydration) and clicking Sign In produced exactly that
URL. Via `localhost` hydration worked and the login was normal.

*Fix (one line):* `method="post"` added to the form in
`frontend/src/app/(public)/login/page.tsx` so the fallback never places credentials in
the query string.

### F7 — P2 — the school's Redis client requires Redis ≥ 6 (OPEN, docs/config)

`redis-py 8.0` sends `HELLO 3`; Redis 5 answers `unknown command HELLO`, so
`get_redis()` fails, the sticky `_redis_unavailable` flag sets, and **every login
returns 503** ("Rate-limit service temporarily unavailable" — fail-closed by design).

- This is intended behaviour for a Redis outage (auth limits fail closed), but the
  deployment docs must say Redis ≥ 6 is required (compose uses `redis:7-alpine` ✓).
- Developer note: when running the backend locally with an older Redis, pass
  `REDIS_URL=redis://127.0.0.1:6379/0?protocol=2`.

### F8 — P3 — `/installer/verify-license` skips the authority on loopback

`installer.py:196` treats any `LICENSE_SERVER_URL` containing `localhost`/`127.0.0.1`
as "no authority" and validates against the empty local table → `License key not
found` even when the Control Center (on the same host) knows the key. Fine for a
dev-only rule, but confusing: `initialize-main` then does call the authority and
succeeds. Suggest logging it or gating on `ENVIRONMENT == development`.

### F9 — P3 — Control Center test suite: 164 passed, 1 failed (environment)

`test_admin_bootstrap_mfa.py::test_full_flow_bootstrap_to_dashboard` asserts
`/auth/mfa/setup` returns an SVG QR; `segno` is in `requirements.txt` but not installed
in this environment → `totp_qr_svg` returns `""`. Behaviour is correct (the UI shows
the manual secret); installing the dependency makes the test pass.

---

## Verified working end-to-end (evidence)

Control Center admin bootstrap (DB admin created with `python -m app.cli create-admin`):

| Step | Result |
|---|---|
| `POST /auth/login` with one-time password | 200, `next_step: change_password` |
| `POST /auth/change-password` | 200, `next_step: mfa_setup` |
| `POST /auth/mfa/setup` + `/auth/mfa/confirm` (TOTP) | 200, 10 recovery codes, full token |
| `GET /auth/me` | 200 → `mfa_enabled: true`, `recovery_codes_remaining: 10` |
| `POST /customers` | 200 |
| `POST /licenses/generate-key` | 201, `ZNV-M-…-…` |
| `POST /licenses/validate-public` (right school) | `valid:true` (verified by licence server) |
| `validate-public` (wrong school) | `valid:false` "License does not belong to this school" |
| `POST /licenses/{id}/suspend` → validate | `valid:false` (see F5) |
| `POST /licenses/{id}/activate` → validate | `valid:true` |
| `POST /licenses/{id}/revoke` → validate | `valid:false` |
| `POST /public/schools/heartbeat` | `found:true`, features, `control.suspend=false` |
| heartbeat while suspended | `control.suspend=true`, message "License suspended — contact ZENOVA" |
| school `POST /installer/initialize-main` (from the authority) | **201** |
| school admin login → `/auth/me` → `/dashboard/overview` → `/licenses/status/current` | 200 |
| CC suspend → school `report_to_control_center` | "Remote control applied: license suspended" |
| `validate_license_at_startup` after suspend | `valid:false, policy_rejected:true`, `restrict_*: true` |
| CC reactivate → school heartbeat | `control.suspend=false`, validation `valid:true` again |

Also verified: the CC heartbeat updates `customers.last_seen_at` and
`agent_server_id`; the school heartbeats on startup and hourly (scheduler job
"License server heartbeat (every 1 h)").

## Environment notes for the next run

- Windows + local PostgreSQL at 5432 (`postgres`/`postgres` superuser can create the
  `zenova_control` DB; `zenova_user` cannot).
- No Redis was installed; a Redis 5 Windows build was used with
  `REDIS_URL=redis://127.0.0.1:6379/0?protocol=2` (see F7).
- Next dev on Windows: open the app with `http://localhost:<port>` (not `127.0.0.1`) —
  otherwise Next 16 blocks the dev chunks/HMR and the page never hydrates (F6).
- The school `LICENSE_SERVER_URL` pointing at the CC on the same host works for
  `initialize-main` and heartbeats (the authority contract); only
  `/installer/verify-license` skips it (F8).
