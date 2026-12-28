# STATE — 2026-12-27 (final for this window)

Status: **PARTIAL** — Phase 1 deployed and verified on both machines; Phases 2, 3, 4, 6 BLOCKED on owner (sudo / TOTP / domain / cert import); Phase 5 partial.

## UPDATE 2026-12-28 ~05:55Z
- Phase 6 partial on W (headless Edge/Chromium via host-resolver-rules; no hosts file change): Edge → `ERR_CERT_AUTHORITY_INVALID` on both names (CA not in Windows Root store); router DNS returns no Address for the names. Login pages render with TLS ignored: CC 200 (Email/Password/Authenticator), school /login 200 (English/አማርኛ, Email/Employee ID), no horizontal overflow at 1366 and 390 px. Screenshots `EVIDENCE/screens/login/`.
- BUG FOUND + FIXED: school login called `/api/v1/api/v1/setup/school-branding` (404) → school name/logo missing. Fixed in `frontend/src/app/(public)/login/page.tsx`; tsc exit 0; frontend rebuilt on U as `zenova/frontend:deploy-20261228-b88db0c`; shipped (79MB gz) and S switched to `ZENOVA_VERSION=deploy-20261228-b88db0c` (backend tag alias of c). After switch: healthy, https 307, branding 200, login shows "High School 1" + logo; probe shows only expected 401 /auth/me.
- Root CA copied to `EVIDENCE/zenova-local-root.crt` for the owner.

## UPDATE 2026-12-28 ~05:45Z
- Signed heartbeat receiver test on U licence container (v2 scheme): valid sig → 200 received; tampered body/ts, stale ts, bad/missing sig, wrong X-Server-ID → 401; synthetic rows cleaned.
- Fixed: `zenova-u_license-data` volume was root-owned while new licence image runs uid 999 → SQLite readonly (38 error lines); chown via helper container + `docker restart zenova-u-license`; valid heartbeat now 200, 0 errors. Same fix for S `zenova-school1_uploads` (was root-owned, empty) → `/app/uploads` writable.
- Permissions: backup dumps 664→600, backup dirs 775→700 on U and S.
- Nightly backup scripts + units prepared on both hosts and test-run OK (U 4.8s: cc 14336B gz + license-data 6876B; S 37.5s: school 45130B gz + server-data 25907B + uploads 93B; sha256 + gzip checks OK). S boot unit + watchdog files in `/home/p/fb-systemd/`.
- Repo edit: `deploy/systemd/zenova-watchdog.sh` (optional extra compose files + `ZENOVA_WATCHDOG_INSECURE_TLS=1`).
- Evidence: `EVIDENCE/phase1b-heartbeat-perms-backup.txt`, `EVIDENCE/nightly-backup-{U,S}.sh`, `EVIDENCE/owner-files/*`.

## UPDATE 2026-12-28 ~05:40Z
- **U rebooted unplanned at 05:23Z and came back by itself** (boot 08:23:06 U local): all containers returned healthy with `restart: unless-stopped`, CC https 200, `app.cli status` OK. S stayed up during the outage (https 307, live 200). Evidence: `EVIDENCE/phase2-u-reboot.txt`.
- **S switched to `deploy-20261227c-b88db0c`** (backend c has `/app/scripts/reset_admin_password.py`; frontend c = alias of b). Healthy, CLI `--help` OK, nginx needed `-s reload` after backend recreate (502→307), heartbeat 05:29:50Z delivered, CC customer 7 seen, licence 7 ACTIVE.
- Phase 3: scratch test of `reset_admin_password.py` PASS on a copy of the school DB (`EVIDENCE/phase3-scratch.log`). Finding: `backend/.dockerignore` excluded `scripts/`, so the live S image lacks the CLI. Fixed `.dockerignore`; built derived image `zenova/backend:deploy-20261227c-b88db0c` on U (has `/app/scripts/reset_admin_password.py`) before U went offline; NOT shipped to S yet. `zenova/frontend:deploy-20261227c-b88db0c` tag alias exists on S (points at b image).
- CC recovery CLI confirmed in CC container (`python -m app.cli`: create-admin, reset-admin-password, reset-mfa, list-admins, status).
- Phase 2 read-only evidence: all U/S containers `restart: unless-stopped`; docker+containerd enabled; U watchdog timer active; S no timer; U zenova.service failed, S zenova-org.service failed.
- Phase 4 plan written: `PUBLIC_ACCESS_PLAN.md`.
- New/changed files this round: `backend/.dockerignore`, `docs/ai-notes/freebuff/PUBLIC_ACCESS_PLAN.md`, `EVIDENCE/phase3-scratch-test.sh`, `EVIDENCE/phase3-scratch.log`; DEPLOY_REPORT/LOG/MUST_DO_BY_OWNER updated.
- Code changes are NOT deployed to U or S (only docs + `.dockerignore` fix + the unshipped image c).

- Branch: `freebuff/deploy-2026-12-27` @ worktree `ZENOVA.worktrees/freebuff-deploy`
- Deployed SHA: `b88db0c` (`origin/integration/2026-12-26`); U images tag `deploy-20261227-b88db0c`; S tag `deploy-20261227c-b88db0c` (same code + recovery CLI script in backend; frontend c is a tag alias of b)
- U: CC backend/frontend + licence on new images, healthy, https 200. Compose backup `docker-compose.yml.bak-fb-20261227`.
- S: `ZENOVA_VERSION=deploy-20261227c-b88db0c`, backend/frontend healthy, https 307, licence valid, heartbeat reported.
- Rollback rehearsed on both (old images healthy, then forward).
- Open (owner): systemd install + reboot test; licence suspend/revoke chain tests (CC admin TOTP); login recovery run + leaked password rotation; public domain/Cloudflare; backup timers + encryption key; CA import on W + phone DNS.
- Deliverables: `DEPLOY_REPORT.md`, `ROLLBACK.md`, `BACKUP_RESTORE.md`, `MUST_DO_BY_OWNER.md`, `LOG.md`, `docs/KEY_BACKUP_AM.md`, `EVIDENCE/*`.
