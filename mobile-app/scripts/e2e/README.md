# Mobile API E2E suite

Node-runnable E2E suites that exercise the backend API exactly the way the
mobile app (`mobile-app/src/services/*`) does. Plain `node` — no test
framework, no extra dependencies.

## Suites

| Suite | Covers |
|---|---|
| `portals.mjs` | Parent login (HttpOnly cookies), `/parent-portal/*`, `/parent-payments/*`, preferences GET/PUT (CSRF), CSRF enforcement on payments, notifications, student portal, cross-role ownership gate |
| `mfa.mjs` | Full MFA flow: setup → verify (10 backup codes) → re-login `mfa_required`+`mfa_token` → `/auth/mfa/login` with local TOTP (current + previous window) → disable cleanup |
| `teacher.mjs` | `/teachers/me/subjects`, `/teachers/me/students` (+ section/subject filters, 403 unassigned section), `/timetable/by-teacher`, `/exam-results/marksheet` |
| `attendance.mjs` | `POST /attendance/bulk` with `X-Idempotency-Key`: bulk create, idempotent replay, double-mark protection, tenant validation |
| `staff.mjs` | ZENOVA staff flow against the **Control Center**: login (bad creds 401 → `invalid`, success → bearer token), `/auth/verify`, `/monitoring/dashboard` (fleet overview parse), `/monitoring/schools` (drill-down shape, UTC-labelled `last_seen_at`), cross-endpoint online-count consistency, `classifyLastSeen` ↔ `online` agreement, online-first ordering — all applied through the app's real `src/services/staffModel.ts` classifiers |

These suites cover the **API paths** the app uses. Pure logic (queue backoff, dark
scheme mapping, Ethiopic typography, QR payload parsing, role routing, branding
contrast) is covered by the unit suite instead:

```bash
cd mobile-app && npm test          # node:test + type-stripping, 64 tests
npm run typecheck                  # app sources
npm run typecheck:tests            # tests (separate tsconfig: Node types only)
```

## Run

```bash
# everything (seeds teacher data first, then runs all 4 suites)
npm run test:e2e

# everything INSIDE the deployment containers (see below) — no host port
# ambiguity, no host venv needed
npm run test:e2e:container

# a single suite (teacher/attendance need .seed-ids.json — run test:e2e once,
# or set E2E_SEED_IDS to the JSON printed by scripts/seed-teacher-e2e.py)
npm run test:e2e:portals
npm run test:e2e:mfa
npm run test:e2e:teacher
npm run test:e2e:attendance

# the staff flow — targets the CONTROL CENTER, not a school backend
npm run test:e2e:staff
```

## In-container mode (`--in-container`)

`npm run test:e2e:container` (or `npm run test:e2e -- --in-container`) runs
the SAME suites with all seeding and suite execution inside the deployment
containers — this avoids host port ambiguity (a host `localhost:8000` may hit
a DIFFERENT running backend; `localhost:5432` may be the wrong postgres):

- **Seeds** run in the BACKEND container: `docker cp` the seed scripts in,
  then `docker compose exec -T backend sh -c "cd /tmp && python ..."`. The
  container already has `DATABASE_URL` in its environment (seed scripts are
  dotenv-optional) — no host venv needed.
- **Suites** run in the FRONTEND container (Next standalone ships node with
  global fetch) against `http://backend:8000/api/v1` over the compose network
  — the service name is unambiguous (the backend container itself has no
  node, so the frontend container is the runner).
- Seed ids are captured fresh from the backend container's output and handed
  to the frontend container via a host temp file + `docker cp`.
- The login rate-limit bucket is cleared in redis between suites (5/300s per
  source IP — all suites share the frontend container's IP).

Behavior mirrors `deploy/e2e-verify.sh` (which wraps this same flow for the
deploy pipeline). Exit codes: 0 all pass, 1 suite failure, 2 precondition
failure (backend/frontend container not running, or node lacks fetch).

Flags: `--compose F` (default `deploy/docker-compose.vps.yml` — the only
stack with a frontend container), `--env-file F` (default `deploy/.env.vps`,
provides `REDIS_PASSWORD` for rate-limit clearing), `--suite X` (single
suite). On Git Bash, container paths are only passed mid-string via
`sh -c "cd /dir && ..."` or after a `cid:` prefix in `docker cp` — leading-
slash arguments would be mangled by MSYS path conversion.

Prerequisites: backend uvicorn on `:8000` (`cd backend && python -m uvicorn
app.main:app`), and a repo venv python for seeding (auto-detected:
`.venv312` or `backend/.venv`; override with `E2E_PYTHON`).

## Fresh-database support

The runner seeds everything it needs, so the suite works even after a DB
reset:

```bash
# from the repo root — wipes the E2E graph (transactional, live data safe)
.venv312/Scripts/python.exe scripts/reset-e2e-data.py

# restores school + roles + 4 role users + parent/student profiles + links
.venv312/Scripts/python.exe scripts/seed-e2e-users.py

# then the runner re-seeds idempotently and runs everything
cd mobile-app && npm run test:e2e
```

`reset-e2e-data.py` deletes only E2E-owned rows (role* users, DSTU/STU-E2E
students, E2E-ACAD school, teacher-seed scaffolding) and rolls back whole on
any FK blockage. `seed-e2e-users.py` is additive/get-or-create — safe to run
anytime; the runner calls it automatically.

## Env vars (CI-ready)

| Var | Default |
|---|---|
| `E2E_BASE_URL` | `http://localhost:8000/api/v1` |
| `E2E_PASSWORD` | `DryrunTest123!` |
| `E2E_PARENT_EMAIL` | `roleparent@zenova.app` |
| `E2E_STUDENT_EMAIL` | `rolestudent@zenova.app` |
| `E2E_ADMIN_EMAIL` | `roleadmin@zenova.app` |
| `E2E_TEACHER_EMAIL` | `roleteacher@zenova.app` |
| `E2E_PYTHON` | auto-detected repo venv python |
| `E2E_CC_URL` | `http://localhost:8001` (staff suite) |
| `E2E_CC_EMAIL` | `admin@zenova.app` (staff suite) |
| `E2E_CC_PASSWORD` | `change-me` (staff suite) |

## The staff suite (Control Center)

`npm run test:e2e:staff` runs against the ZENOVA Control Center (not the
school backend), mirroring `src/services/staff.ts`: staff sign in with an
email/password pair (`POST /api/v1/auth/login` → bearer token) and the staff
dashboard reads `/api/v1/monitoring/dashboard` + `/api/v1/monitoring/schools`.
It sends exactly ONE wrong-password attempt — the CC rate-limits login
failures 10/5min per IP, so a 429 probe would lock out real logins for five
minutes.

For a meaningful drill-down on a fresh CC, seed deterministic demo rows first
(idempotent, additive — never touches existing customers):

```bash
cd control-center/backend
DATABASE_URL=sqlite:///./cc-e2e.db \
  ../../.venv312/Scripts/python.exe ../../mobile-app/scripts/e2e/seed-cc-demo.py
cd ../.. && cd mobile-app
E2E_CC_URL=http://localhost:8001 npm run test:e2e:staff
```

The three seeds cover every presence state the dashboard renders:
`CC-E2E-ONLINE` (heard from now → green dot), `CC-E2E-STALE` (30 days →
offline with a last-seen bucket) and `CC-E2E-NEVER` (never reported →
"Never reported", offline, no version chip).

## Running against a deployed stack (in-container seeding)

`deploy/e2e-verify.sh` runs the SAME suites with NO host node/python needed —
everything executes inside the deployment containers:

- **Seeds** run in the BACKEND container: `docker cp` the seed scripts in,
  then `docker compose exec -T backend sh -c "cd /tmp && python ..."`. The
  container already has `DATABASE_URL` in its environment (the seed scripts
  are dotenv-optional), plus psycopg2/passlib and the app package for
  bcrypt — so no repo venv is required.
- **Suites** run in the FRONTEND container (Next standalone ships node with
  global fetch), talking to `http://backend:8000/api/v1` over the compose
  network — no TLS/self-signed issues and no `localhost` port ambiguity
  (a host `curl localhost:8000` may hit a DIFFERENT running backend; the
  compose-network service name is unambiguous).
- Seed ids are handed from the backend container to the frontend container
  via a host temp file + `docker cp` → `/tmp/e2e/.seed-ids.json`.
- The login rate-limit bucket is cleared in redis between suites (5/300s per
  source IP — all suites share the frontend container's IP).

Usage: `bash deploy/e2e-verify.sh [--env-file F] [--compose F] [--suite X]
[--strict]` — exit 0 all pass, 1 suite failure, 2 precondition failure.

> Note: leading-slash container-path arguments get mangled by MSYS path
> conversion in Git Bash — pass container paths inside `sh -c "cd /dir &&
> ..."` instead (mid-string slashes are never converted).

## Caveats

- **Attendance window**: `POST /attendance/bulk` is gated server-side to
  08:00–10:00 Ethiopian time (UTC+3). Outside the window the endpoint 403s by
  design; `attendance.mjs` reports SKIP and exits 0 in that case. To exercise
  the full positive path, restart the backend with
  `ATTENDANCE_WINDOW_START=00:00 ATTENDANCE_WINDOW_END=23:59`.
- **Seeding**: `scripts/seed-teacher-e2e.py` (repo root) is idempotent and
  additive — safe to re-run. The runner writes its id output to
  `.seed-ids.json` (ephemeral, gitignored).
- **Cleanup**: `cleanup-attendance.py` hard-deletes today's attendance rows
  for the seeded E2E students and all `e2e-att-*` idempotency batches before
  the attendance suite runs, keeping re-runs deterministic. The MFA suite
  disables MFA on the admin user at the end so it is also re-runnable.
