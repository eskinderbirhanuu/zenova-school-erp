# Running the Playwright E2E suite locally

## Quick start

```bash
# 1. Bring up the whole stack, seeded and E2E-ready (one command):
bash scripts/restart-dev-stack.sh

# 2. Start the frontend dev server (picks up frontend/.env.development):
cd frontend && npm run dev          # listens on :3000 by default

# 3. Run the suite:
cd frontend && npx playwright test --reporter=line
```

`playwright.config.ts` derives `baseURL` from `BASE_URL` (default
`http://localhost:3000`). If your dev server runs on another port, pass it:

```bash
BASE_URL=http://localhost:52758 npx playwright test
```

## Gotchas (each of these has cost debugging time — check them first)

1. **Login rate limit.** All specs share ONE source-IP bucket with the
   backend's default `LOGIN_RATE_LIMIT=5`/300s — later suites fail with
   timeouts (`auth.setup`, nfc, student were the visible casualties).
   `scripts/restart-dev-stack.sh` now starts uvicorn with
   `LOGIN_RATE_LIMIT=100` + `MFA_LOGIN_RATE_LIMIT=100` (CI does the same in
   `.github/workflows/e2e.yml`). If you start uvicorn manually, set both.

2. **E2E identity data.** `parent.spec.ts` needs `roleparent@zenova.app` +
   linked children DSTU0001/DSTU0002 + invoices — created only by
   `scripts/seed-e2e-users.py` (repo root, idempotent). CI seeds it in
   `e2e.yml`; locally `restart-dev-stack.sh` runs it for you (or run
   `python scripts/seed-e2e-users.py` manually with the backend venv).
   Defaults: `role*@zenova.app` / `DryrunTest123!`, plus
   `admin@zenova.app` / `admin123` for `auth.setup`.

3. **Dev-mode API routing needs BOTH env vars.** In `next dev`, the
   `beforeInteractive` `/runtime-config.js` script can execute AFTER client
   module-eval, so `NEXT_PUBLIC_API_URL` must be set (inlined at dev-compile
   time) AND `ZENOVA_API_URL` must be ABSOLUTE for the `next.config.ts`
   rewrite. A relative `ZENOVA_API_URL=/api/v1` makes the rewrite
   self-referential → Next returns 404 HTML for every proxied API call.
   `frontend/.env.development` (gitignored) holds both; mirror the same
   pattern in `.github/workflows/e2e.yml` when changing ports.

## Debugging a failure

- Artifacts land in `frontend/test-results/<spec>-<test>-<browser>/`
  (`error-context.md`, screenshot). With `CI=true`, retries=2; a failure
  that survives retries is real.
- Full suite takes ~10–15 min on a dev server (per-page compiles) — run it
  in the background and poll, a 10-min sync shell timeout WILL kill the
  runner's parent (the runner itself survives and finishes; its output does
  not — always redirect to a log file).
- MFA-protected accounts: `auth.setup` uses `admin@zenova.app`, which must
  have MFA disabled (the seeds do this).
