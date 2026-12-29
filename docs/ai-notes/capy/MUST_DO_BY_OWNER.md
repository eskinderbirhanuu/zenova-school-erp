# MUST_DO_BY_OWNER

## 1. Secrets to rotate (names only)
`DB_PASSWORD`, `REDIS_PASSWORD`, `SECRET_KEY`, `MASTER_SETUP_KEY` — committed in
`docs/ai-engineering/CURRENT_STATUS.md` (lines 139-145), so they are in the git
history of several branches. Rotate on the school server and the Control Center,
then update each `.env` (mode 600) and `docker compose up -d`.

## 2. Review the translations before shipping
`docs/i18n/REVIEW_AM.csv` and `docs/i18n/REVIEW_OM.csv` list the copy that was
translated in this pass (login, 404, offline). A native speaker must approve
every row. The remaining UI strings are still English — see `docs/i18n/AUDIT.md`
for the exact count per file.

## 3. Commands only the owner can run
```bash
# build the Control Center frontend (only tsc was run in this pass)
cd control-center/frontend && npm run build

# mobile app on a machine with an emulator/phone
cd mobile-app && npm ci && npx expo export && npx expo start
```

## 4. BLOCKED in this pass
- No emulator/phone: the mobile device flows (per-role login, offline, licence
  message, token expiry) are **not verified** — unit tests and typecheck are.
- No running Control Center: the `/team/<team>` pages were never opened in a
  browser; the endpoints are covered by the FastAPI tests only.
- The Amharic and Afaan Oromoo copy is **machine-written and not approved** by a
  native speaker: read `docs/i18n/REVIEW_AM.csv` and `REVIEW_OM.csv` (3740 / 3736 rows).
- Only the two login screens were driven in a browser in am/om; the other
  translated screens were checked by typecheck, vitest and the audit script.
- B1–B6 known product bugs, the first-login flow, `systemd-analyze`, the
  pg_dump SQL restore and gitleaks were not checked in this pass.
