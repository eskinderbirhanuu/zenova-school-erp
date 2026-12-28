# LOG — deployment 2026-12-27

- Phase 0: fetch/prune; no `origin/review/*`; target SHA `b88db0c`; single Alembic head `b7c9d1e5a2f4`; pytest 1382 passed / 2 failed (Windows cp1252, pass with PYTHONUTF8=1); tsc 0; vitest 290 passed; heartbeat signature covers ts+nonce+body hash. Inventory saved. Worktree `ZENOVA.worktrees/freebuff-deploy` on `freebuff/deploy-2026-12-27`.
- Phase 1 backups: U `cc_pre_deploy_20261227T122307Z.sql`, S `school_pre_deploy_20261227T122308Z.sql`, S `.env.fb-bak-20261227`. Restore drills PASS (U note: audit_logs 239/240).
- Builds on U (`--no-cache`, tag `deploy-20261227-b88db0c`): school backend/frontend, CC backend/frontend, licence server — all OK at 12:41Z. School images shipped to S (196MB) and loaded.
- S switch: candidate recreated live `zenova-school1` (COMPOSE_PROJECT_NAME collision, data intact); extra localhost ports removed; healthy; heartbeat/validate-public 200.
- S rollback rehearsal: first attempt used wrong version string (`rehearsal-1.1.3`), containers unchanged; re-run with `1.1.3` → healthy, forward → healthy.
- U candidate `fb-cand-u` blocked twice by fixed container names then by merged port bindings; fixed with `container_name` override and `ports: !override`; candidate healthy (backend 200, frontend 200, 6 tables). Removed.
- U switch: forward healthy, rollback to old tags healthy, forward-final healthy; compose backup `docker-compose.yml.bak-fb-20261227`.
- Live smoke: U https 200; S https 307, live 200; S log "License verified via licenses/validate-public (valid)"; CC customer 7 last_seen_at 12:50:11, licence 7 ACTIVE. Tamper/unsigned POST to `/api/v1/public/schools/heartbeat` with unknown school → refused {"found":false,"error":"unknown school"}. `/api/v1/heartbeat` on U → 404 (Caddy routes to cc-backend only); signed v3 receiver not exposed.
- Suspend/resume/expire/revoke tests: NOT run (need CC super_admin TOTP session). Documented for owner.
- Phases 2, 3, 4, 6: BLOCKED — see DEPLOY_REPORT.md and MUST_DO_BY_OWNER.md. Phase 5: partial; `docs/KEY_BACKUP_AM.md` written.
- Docs written; commit and push to `freebuff/deploy-2026-12-27` only (edb465f).
- 2026-12-28 05:00Z: read-only auto-start checks (restart=unless-stopped all, healthchecks, docker/containerd enabled, U watchdog active, S no timer). CC CLI `python -m app.cli` present.
- Found `backend/.dockerignore` excluded `scripts/` → recovery CLI missing from school image. Fixed `.dockerignore` (`scripts/*` + `!scripts/reset_admin_password.py`), rebuilt on U: `--no-cache` failed on Docker Hub timeout; derived image `zenova/backend:deploy-20261227c-b88db0c` built FROM b + CLI (4.7s), verified `/app/scripts/reset_admin_password.py` 0755 owner zenova. Frontend c tag alias made on S.
- 05:12Z: U went offline mid `docker save` (ssh timeout, ping loss, tailscale `john` offline). Image c not shipped; S stays on b and serves normally (307/200).
- Phase 3 scratch test on S: PASS (restore 123 tables, 4 users; CLI created admin; handover mode 600 owner zenova; pw matches; must_change_password True; mfa cleared; history 1; audit 2; second reset: new matches, old rejected; scratch cleaned).
- Phase 4 plan written (`PUBLIC_ACCESS_PLAN.md`). Docs updated, second commit/push (f0a2c53).
- 05:23Z U reboots on its own (boot 08:23:06 U local); 05:27Z reachable, all containers healthy via `restart: unless-stopped`, CC https 200, `app.cli status` OK — unplanned reboot-recovery proof for U.
- Shipped `zenova/backend:deploy-20261227c-b88db0c` to S (125MB gzip), loaded, S `.env` `ZENOVA_VERSION=deploy-20261227c-b88db0c`; backend/frontend healthy; `/app/scripts/reset_admin_password.py` present (0755 zenova), `--help` OK; https 502→307 after `nginx -s reload`; S heartbeat 05:29:50Z delivered; CC customer 7 last_seen_at updated, licence 7 ACTIVE.
