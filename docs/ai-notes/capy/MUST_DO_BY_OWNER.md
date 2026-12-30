# MUST_DO_BY_OWNER — 2026-12-30

1. **Rotate `SYNC_SECRET`** (Worker secret + U's `.env`). Anyone holding it can
   rewrite the whole `licences` table through `/api/v1/licence-sync`.
2. **Delete the merged `capy/*` branches** (96 of them are ancestors of
   `capy/portals-i18n-2026-12-27`, list in `BRANCH_MAP.md`). Nothing was deleted
   by the AI. Keep `main`, `licence-remote/particle1-2026-12-28`,
   `integration/capy-licence-2026-12-30`, `capy/final-2026-12-30`,
   `freebuff/*`, `mobile-ui/*`, `arena/*`, `review/*`.
3. **Cloudflare dashboard screenshots still needed**: account members / 2FA /
   recovery method, and the secrets list (names only). Everything else in the
   audit is already sourced.
4. **Buy an own domain** (or Workers Paid, $5/month, before ~500 schools) and
   put it first in `ZENOVA_AUTHORITY_URLS`, keeping the workers.dev host as the
   second entry.
5. **One primary rule**: document which Control Center machine is the writer.
   Never run the 5-minute D1 sync on a second machine.
6. **Give the school 1 / school 2 images the new tag** if not already done
   (`zenova/backend:lr-20261229` was shipped and verified on 2026-12-29).
