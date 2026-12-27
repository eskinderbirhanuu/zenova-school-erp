# MUST_DO_BY_OWNER

## 1. Secrets to rotate (names only)
`DB_PASSWORD`, `REDIS_PASSWORD`, `SECRET_KEY`, `MASTER_SETUP_KEY` — committed in
`docs/ai-engineering/CURRENT_STATUS.md` (lines 139-145), so they are in the git
history of several branches. Rotate on the school server and the Control Center,
then update each `.env` (mode 600) and `docker compose up -d`.

## 2. Commands only the owner can run
```bash
# on a Linux host with the repo: full builds (not run in this pass)
docker compose -f school-erp/docker-compose.yml build --no-cache
docker compose -f control-center/docker-compose.yml build --no-cache

# mobile app on a machine with an emulator/phone
cd mobile-app && npm ci && npx expo export && npx expo start
```

## 3. BLOCKED in this pass
- No local stack was started (ports 22000-22499 were reserved but the work did
  not get that far), so: login screenshots, first-login flow, B1-B6 bugs and the
  headed Playwright tour are all **not verified**.
- No emulator/phone: the mobile device flows are **not verified** (unit tests
  and typecheck are).
- Afaan Oromoo (`om`) does not exist in the i18n module yet — Task 3 is not done.
- Team portals (Task 2) are not started.
