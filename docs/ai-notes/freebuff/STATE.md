# STATE — 2026-12-27 (final for this window)

Status: **PARTIAL** — Phase 1 deployed and verified on both machines; Phases 2, 3, 4, 6 BLOCKED on owner (sudo / TOTP / domain / cert import); Phase 5 partial.

- Branch: `freebuff/deploy-2026-12-27` @ worktree `ZENOVA.worktrees/freebuff-deploy`
- Deployed SHA: `b88db0c` (`origin/integration/2026-12-26`), tag `deploy-20261227-b88db0c`
- U: CC backend/frontend + licence on new images, healthy, https 200. Compose backup `docker-compose.yml.bak-fb-20261227`.
- S: `ZENOVA_VERSION=deploy-20261227-b88db0c`, backend/frontend healthy, https 307, licence valid via `validate-public`, heartbeat reported.
- Rollback rehearsed on both (old images healthy, then forward).
- Open (owner): systemd install + reboot test; licence suspend/revoke chain tests (CC admin TOTP); login recovery run + leaked password rotation; public domain/Cloudflare; backup timers + encryption key; CA import on W + phone DNS.
- Deliverables: `DEPLOY_REPORT.md`, `ROLLBACK.md`, `BACKUP_RESTORE.md`, `MUST_DO_BY_OWNER.md`, `LOG.md`, `docs/KEY_BACKUP_AM.md`, `EVIDENCE/*`.
