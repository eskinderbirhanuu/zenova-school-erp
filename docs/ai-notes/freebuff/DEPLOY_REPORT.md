# ZENOVA deployment report — 2026-12-27

Branch: `freebuff/deploy-2026-12-27` (worktree `ZENOVA.worktrees/freebuff-deploy`)
Deployed SHA: `b88db0c` (`origin/integration/2026-12-26`)
Image tag: `deploy-20261227-b88db0c` (built with `docker build --no-cache` on U from a source archive of b88db0c)

No `origin/review/*` branch exists, so the minimum checks were run by me (see `EVIDENCE/phase0-*`):
- conflict markers: none in source
- one Alembic head: `b7c9d1e5a2f4` (54 revisions)
- backend pytest: 1382 passed, 2 failed (Windows cp1252 `UnicodeDecodeError` in `tests/test_auth_patterns.py`; rerun with `PYTHONUTF8=1` → 5 passed), 5 skipped
- frontend `tsc --noEmit`: exit 0; `vitest run`: 290 passed (39 files)
- heartbeat signature covers `school_code.server_id.license_key.timestamp.nonce.body_hash` (`backend/app/core/heartbeat_engine` → `heartbeat_auth.py`)

`origin/feature/ui-integration-2026-12-26` (b1987dc) was NOT deployed: UI-only, not merged with b88db0c.

## Status summary

| Phase | Status | Short reason |
|---|---|---|
| 1 — Deploy U + S | PASS (with notes) | Both machines on `deploy-20261227-b88db0c`, healthy, rollback rehearsed; suspend/revoke chain tests NOT run (need CC admin TOTP session) |
| 2 — Auto-start / reboot | BLOCKED | Needs `sudo` on U and S; reboot test not done |
| 3 — Login recovery | BLOCKED | CLI exists in the image; live run + root-only file needs sudo/root |
| 4 — Public access | BLOCKED | No `PUBLIC_DOMAIN`, no domain, no Cloudflare token |
| 5 — Key / backup protection | PARTIAL | Backups + restore drills done; nightly timer needs sudo; key backup doc written |
| 6 — Visible acceptance | BLOCKED | No headed Edge/Chrome tour on W, no phone test in this window; cert trust needs owner import |

## Phase 1 details

### U (Control Center + licence)
- Backup: `/home/john/backups/cc_pre_deploy_20261227T122307Z.sql` (60K, sha256 prefix `f2c025a3740061419dc5`). Restore drill into scratch DB: PASS (only `audit_logs` 239 vs 240 — one audit row written after the dump). Evidence: `EVIDENCE/phase1-restore-U.txt`.
- Images built: `control-center-backend`, `control-center-frontend`, `zenova/license-server` (`deploy-20261227-b88db0c`); school images built on U and shipped to S (gzip, 196MB, `docker load` OK).
- Candidate stack `fb-cand-u` (own volumes, ports 127.0.0.1:18001/13001): license, db, backend, frontend all healthy; backend live=200, frontend=200, 6 tables created. Evidence: `EVIDENCE/phase1-u-candidate.log`. Candidate removed afterwards.
- Switch: compose file backed up to `docker-compose.yml.bak-fb-20261227`; three image tags replaced; `docker compose up -d`; license/backend/frontend healthy, `https://127.0.0.1/` 200, `/api/v1/health/live` 200, 0 tracebacks. Evidence: `EVIDENCE/phase1-u-switch.log`.
- Rollback rehearsal: old tags (`security-20261227`, `clean-20261220`) healthy + 200, then forward to new tags healthy + 200. Old images kept.
- Little risk: the old `deploy/` CC stack on S (ports 8080/8443 + 8000) was not changed.

### S (School ERP)
- Backup: `/home/p/backups/school_pre_deploy_20261227T122308Z.sql` (323K, sha prefix `391f736182177f05dd05`); `.env` backup `/home/p/zenova-1.1.0/.env.fb-bak-20261227` (0600). Restore drill: PASS, 123 tables, 0 row-count mismatches. Evidence: `EVIDENCE/phase1-restore-S.txt`.
- Note: the candidate run on S recreated the live `zenova-school1` project containers because `.env` sets `COMPOSE_PROJECT_NAME=zenova-school1` (same pgdata volume, data intact, Alembic head unchanged `b7c9d1e5a2f4`). Extra localhost ports (18000/13000/15433) were removed by bringing the stack up with the base compose file only.
- Switch: `ZENOVA_VERSION=deploy-20261227-b88db0c` in `.env`, stack healthy, `https://127.0.0.1/` 307 → login, backend live=200.
- Rollback rehearsal: `ZENOVA_VERSION=1.1.3` → backend/frontend healthy (images `zenova/backend:1.1.3`, `zenova/frontend:1.1.3`), 307 + live 200; then forward to `deploy-20261227-b88db0c` healthy. Evidence: `EVIDENCE/phase1-s-switch-rollback.log`.

### Live smoke after switch (2026-12-27 ~13:00Z)
- U: `zenova-u-cc-backend`, `zenova-u-cc-frontend`, `zenova-u-license` healthy on new images; https 200; CC DB 6 tables.
- S: `zenova-school1-backend-1`, `-frontend-1` healthy on new images; https 307; live 200.
- S startup log: `License verified via licenses/validate-public at https://www.control.zenova.test (valid)` and `Reported startup heartbeat to the Control Center (startup): license_status=active`.
- CC DB: customer 7 `High School 1` (`HS1-R2`) `last_seen_at=2026-12-27 12:50:11`; licence 7 ACTIVE, `last_validated=2026-12-27 12:50:10`.
- S outbound calls to U: `POST /api/v1/licenses/validate-public` → 200, `POST /api/v1/public/schools/heartbeat` → 200. `GET /api/v1/license/ping`, `POST /api/v1/license/school-verify`, `POST /api/v1/license/verify` → 404 on U (old paths; school falls back).
- Tamper check: unsigned/bad-signature POST to `/api/v1/public/schools/heartbeat` with unknown school `FB-TEST` → `{"found":false,"error":"unknown school"}` (refused, no row written); `POST /api/v1/heartbeat` on U → 404 because Caddy routes all `/api/*` to cc-backend, not to the `zenova-u-license` container (which serves `/api/v1/license/ping` 200 and `/api/v1/heartbeat` 405 GET).

### Not run in Phase 1 (honest gaps)
- Signed heartbeat v3 tamper tests (bad body/timestamp/nonce/replay) on the receiver: the signed receiver path is not exposed by U's Caddy.
- suspend → S blocks, resume → works, expire → grace, revoke → blocked: CC admin API needs a DB super_admin login with TOTP (`staff_users` has 2 super_admins); I do not have that TOTP. Steps for the owner are in `MUST_DO_BY_OWNER.md`.

### Heartbeat generation pair
U and S both run b88db0c (`deploy-20261227-b88db0c`) — same generation.

## Phase 2 — BLOCKED (no sudo)
- Repo units: `deploy/systemd/zenova.service` (template, `__STACK_DIR__`, oneshot, `After=docker.service network-online.target`), `zenova-school.service` (hard-coded `/home/p/deploy-school` + `docker-compose.vps.yml` — does NOT match S's real stack), `zenova-org.service`, `zenova-watchdog.sh`, `zenova-watchdog@.timer`.
- U: `zenova.service` failed, `zenova-watchdog.timer` active. S: `zenova-org.service` failed, no timer, `zenova-school.service` not installed.
- Containers carry `restart: unless-stopped`; reboot was NOT tested. Commands in `MUST_DO_BY_OWNER.md`.

## Phase 3 — BLOCKED
- Break-glass CLI exists in the school backend image: `backend/scripts/reset_admin_password.py` (`--email`, `--quiet`, `--output`; default `/data/OWNER_HANDOVER.txt`, 0600; forces password change, clears MFA, writes an audit row). Not run on the live school DB in this window.
- CC admin recovery CLI exists in `control-center/backend` (create-admin path) — not run.
- Root-only `/root/zenova-first-login/` cannot be created without sudo.
- Password from `docs/TWO_MACHINE_TEST_REPORT.md` must be treated as leaked; rotation + history cleanup listed in `MUST_DO_BY_OWNER.md`.

## Phase 4 — BLOCKED
`deploy/names.env` has only `.test` names; no `PUBLIC_DOMAIN`, no real domain, no Cloudflare token. LAN names work (`www.control.zenova.test`, `www.highschool1.zenova.test`) with the local CA.

## Phase 5 — PARTIAL
- Licence signing key: never read. Instructions: `docs/KEY_BACKUP_AM.md`.
- Backups: pre-deploy dumps exist on both machines and restore drills PASS. `BACKUP_ENCRYPT_ENABLED` warns when `BACKUP_ENCRYPTION_KEY` is not set (S backups are plaintext on disk).
- Nightly systemd timers need sudo → `MUST_DO_BY_OWNER.md`. Restore steps: `BACKUP_RESTORE.md`.
- Permissions: S `/home/p/zenova-1.1.0/.env` is `0600 p`; `.env.fb-bak-20261227` `0600 p`; `.env.example` `0644` (no secrets).

## Phase 6 — BLOCKED
- No headed Edge/Chrome tour on W, no phone test, no real-school-from-zero run, no role pass screenshots, no mobile-app test in this window.
- Edge/Chrome will show a certificate warning for the `.test` names until the ZENOVA local root CA is imported on W (owner step, `MUST_DO_BY_OWNER.md`). Trust-disabling flags were not used.
- B1–B5 not re-tested here.
