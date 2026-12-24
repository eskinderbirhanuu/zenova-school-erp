# ZENOVA Round 3 — Fresh install state (customer package 1.1.0, commit `66a754b`)

Verified on S (school server) from the customer package built from `git archive HEAD`
(clean, LF line endings, `--no-cache` images, no overlay layers):

- package: `zenova-1.1.0.tar.gz`, sha256 `f4114ff60dcf5dbdb152b7d73d46df1ad9a7b945e203730cd43f45a0d87dd2b3`
- images: `zenova/backend:1.1.0` (`b30fa5fa13dc`), `zenova/frontend:1.1.0` (`2e4d17ff311f`)
- install: `bash install.sh` with `ZENOVA_LICENSE_SERVER=https://www.control.zenova.test`,
  `SCHOOL_HOST=www.highschool2.zenova.test`, `COMPOSE_PROJECT_NAME=zenova-school2`, `ZENOVA_VERSION=1.1.0`
- result: 5 containers healthy (`backend`, `db`, `frontend`, `nginx`, `redis`), API up.

## Why the demo school appeared in Round 2 (B0)

Cause (verified by reading the shipped files, not a product seed):

1. The demo rows (school, users, students, licence) were written **through the API by
   the Round 2 test scripts in `tmp/`**, not by the product. `backend/scripts/seed_local_demo.py`
   and `backend/scripts/seed_demo.py` exist in the repository for development, but
   `backend/.dockerignore` excludes `scripts/`, `tests/`, `keys/`, `*.pem`, `.env`, so
   they are **not in the backend image**.
2. The old database volume from the Round 1/2 tests was **reused** on S, so the rows
   created by those tests were still present after the new containers started.

Fix / guard (committed):

- `backend/tests/test_fresh_install_no_demo_data.py` (commit `779fb77`):
  - first start creates only system rows (currencies); a second start adds nothing;
  - `main.py` startup calls only `seed_currencies` (no demo/seed helper);
  - backend image context excludes `scripts/`, `tests/`, `keys/`, `*.pem`, `.env`;
    the entrypoint runs `alembic upgrade head` only and contains no `seed`;
  - customer package scripts (`school-erp/install.sh`, `docker-compose.yml`, …) never
    call a seed script;
  - no migration inserts demo users/students/schools.
- Round 3 installed S from a **wiped state** (old project containers, volumes and
  install directory removed first with `school-wipe.sh`), so the result below is a
  truly fresh database.

## Rows on first start (allowed system rows only)

Measured on S right after `install.sh` finished, before activation
(`tmp/round3-evidence/2026-12-22/`; DB row counts via `s_counts.sh`):

| Table | Rows | Why |
|-------|------|-----|
| `alembic_version` | 1 | migration head |
| `currencies` | 9 | default currency list (`seed_currencies`, ETB is base) |
| `schools` | 0 | school is created by activation/setup |
| `users` | 0 | no accounts exist before activation |
| `students` | 0 | no students |
| `parents` | 0 | no parents |
| `teacher_profiles` | 0 | no teachers |
| `academic_years`, `semesters`, `classes`, `sections`, `subjects` | 0 | created by the setup wizard |
| `invoices`, `payments`, `audit_logs`, `licenses` | 0 | no data, not activated |

API state at that point:

- `GET /api/v1/setup/status` → `{"license_verified":false,"school_created":false,"branch_created":false,"admin_created":false,"setup_complete":false}`
- `GET /api/v1/installer/status` → `{"server_identity_exists":false,"server_role":null,"setup_complete":false,"school_name":null,"has_master_key":false}`
- Opening `https://www.highschool2.zenova.test/` redirects to `/installer/school`
  and shows no login form (screenshot `tmp/round3-evidence/2026-12-22/school/01-fresh-root.png`,
  taken on the earlier rehearsal install; the final install was checked via the same
  endpoints and the activation run).

Roles are created at activation (`_ensure_roles`), not at install. The only other
thing the install creates is the local TLS material the operator places in `./ssl`
(`fullchain.pem`, `privkey.pem` — the customer's own certificate, not shipped in the
package).
