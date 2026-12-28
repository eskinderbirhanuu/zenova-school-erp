# STATE — 2026-12-27 (final for this window)

Status: **PARTIAL** — Phase 1 deployed and verified on both machines; Phases 2, 3, 4, 6 BLOCKED on owner (sudo / TOTP / domain / cert import); Phase 5 partial.

## UPDATE 2026-12-28 ~05:45Z
- **U offline since ~05:12Z**: ssh timeout, ping loss, Tailscale peer `john` offline. S still up (192.168.1.8 + 192.168.1.6, tailscale 100.113.41.12) and serving (https 307, live 200). Owner must check U physically.
- Phase 3: scratch test of `reset_admin_password.py` PASS on a copy of the school DB (`EVIDENCE/phase3-scratch.log`). Finding: `backend/.dockerignore` excluded `scripts/`, so the live S image lacks the CLI. Fixed `.dockerignore`; built derived image `zenova/backend:deploy-20261227c-b88db0c` on U (has `/app/scripts/reset_admin_password.py`) before U went offline; NOT shipped to S yet. `zenova/frontend:deploy-20261227c-b88db0c` tag alias exists on S (points at b image).
- CC recovery CLI confirmed in CC container (`python -m app.cli`: create-admin, reset-admin-password, reset-mfa, list-admins, status).
- Phase 2 read-only evidence: all U/S containers `restart: unless-stopped`; docker+containerd enabled; U watchdog timer active; S no timer; U zenova.service failed, S zenova-org.service failed.
- Phase 4 plan written: `PUBLIC_ACCESS_PLAN.md`.
- New/changed files this round: `backend/.dockerignore`, `docs/ai-notes/freebuff/PUBLIC_ACCESS_PLAN.md`, `EVIDENCE/phase3-scratch-test.sh`, `EVIDENCE/phase3-scratch.log`; DEPLOY_REPORT/LOG/MUST_DO_BY_OWNER updated.
- Code changes are NOT deployed to U or S (only docs + `.dockerignore` fix + the unshipped image c).

- Branch: `freebuff/deploy-2026-12-27` @ worktree `ZENOVA.worktrees/freebuff-deploy`
- Deployed SHA: `b88db0c` (`origin/integration/2026-12-26`), tag `deploy-20261227-b88db0c`
- U: CC backend/frontend + licence on new images, healthy, https 200. Compose backup `docker-compose.yml.bak-fb-20261227`.
- S: `ZENOVA_VERSION=deploy-20261227-b88db0c`, backend/frontend healthy, https 307, licence valid via `validate-public`, heartbeat reported.
- Rollback rehearsed on both (old images healthy, then forward).
- Open (owner): systemd install + reboot test; licence suspend/revoke chain tests (CC admin TOTP); login recovery run + leaked password rotation; public domain/Cloudflare; backup timers + encryption key; CA import on W + phone DNS.
- Deliverables: `DEPLOY_REPORT.md`, `ROLLBACK.md`, `BACKUP_RESTORE.md`, `MUST_DO_BY_OWNER.md`, `LOG.md`, `docs/KEY_BACKUP_AM.md`, `EVIDENCE/*`.
