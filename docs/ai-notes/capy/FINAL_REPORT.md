# FINAL REPORT — capy/portals-i18n-2026-12-27

Base: `origin/integration/2026-12-26` @ b88db0c. Branch pushed (tip 06041ac).

| task | result | what was measured |
|------|--------|-------------------|
| 1 — restore the old school login | **PASS** | The `3fb6063` markup is back: Email / Employee ID tabs, Email Address, Password with show/hide, Sign In, Passkey, "Forgot your password?". Labels go through the i18n helper; corner language switch; `role="alert"` error box; `id`+`htmlFor` on both fields. `login-page.test.tsx` 3/3, frontend suite 290/290, `tsc` clean, `next build` 244 pages. Rendered in a browser from the production build: `docs/ai-notes/capy/EVIDENCE/login/` (1440px en/am/om + 360px am). Fixed on the way: the welcome subtitle was hardcoded English. |
| 2 — Control Center team portals | **PASS for what the data model supports** | Backend: `staff_users.team` column (+ idempotent ALTER), permission matrix (`app/core/team_permissions.py`), `/api/v1/team/<team>/summary`, `/api/v1/team/me`, login gate that answers exactly like a wrong password, owner-only staff API (`GET/POST /api/v1/team/staff`, `PATCH /api/v1/team/staff/{id}`) with audit rows and no self-disable. CLI: `create-team-user --email --team`, `set-team --email --team`. Frontend: `/team/<team>/login`, `/team/<team>` (counts + live tables), `/team/staff` owner screen. CC backend **197 passed**; CC frontend `tsc` clean. Honest limits: no invoice, ticket or print-job table exists in the Control Center, so finance shows the licence ledger + 30-day renewals, operations the live fleet, sales the prospects, and printing/support say so plainly. No Playwright tour per team; CC `next build` not run. |
| 3 — full Amharic + Afaan Oromoo | **PARTIAL** | Done: `Lang = en \| am \| om`, `pick()` falls back to English, `om` copy for login, 404 and offline, `scripts/i18n_audit.mjs` + `docs/i18n/AUDIT.md`, `GLOSSARY.md`, `REVIEW_AM.csv`, `REVIEW_OM.csv`. Verified in a browser: switch → አማርኛ / Afaan Oromoo changes the login copy and survives a reload. NOT done: the other 2875 (frontend) + 296 (Control Center) + 7 (mobile) strings are still English and the review sheets are stubs. |
| 4 — mobile app test | **PARTIAL** | `mobile-app/src/theme/tokens.ts` was missing 16 exports after the merge → restored; `tsc` clean; `npm test` **438 passed**. BLOCKED without hardware: `expo export`, emulator run, per-role login, offline, licence-blocked message, token expiry, en/am/om screenshots. |
| 5 — verify the earlier AI's claims | **DONE** | `VERIFICATION.md`: 1384 school backend / 197 CC / 290 web / 438 mobile tests, one Alembic head plus fresh `upgrade head` and `downgrade -1` on PostgreSQL 16, heartbeat signature tests, no licence bypass flags, backup/restore on PostgreSQL, the secrets finding. Three claims did not hold and are recorded as such (heartbeat refusals ignored by the sender, backup restore crash on PostgreSQL, 16 missing mobile token exports). |

## Not verified in this pass
- Control Center frontend `next build` (only `tsc`).
- Any team page exercised against a running Control Center (endpoints are covered by the FastAPI tests, not by a browser).
- Mobile device flows, B1–B6, first-login flow end to end, `systemd-analyze`, pg_dump restore, gitleaks.

## Files added on the branch
`docs/i18n/{AUDIT.md,GLOSSARY.md,REVIEW_AM.csv,REVIEW_OM.csv}`,
`docs/ai-notes/capy/{STATE,LOG,DECISIONS,TEAMS_AS_IS,MOBILE_APP_TEST,VERIFICATION,TODO_NEXT,MUST_DO_BY_OWNER,FINAL_REPORT}.md`,
`docs/ai-notes/capy/EVIDENCE/login/*.png`, `scripts/i18n_audit.mjs`.
