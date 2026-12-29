# FINAL REPORT — capy/portals-i18n-2026-12-27

Base: `origin/integration/2026-12-26` @ b88db0c. Branch pushed; nothing here is
built or deployed.

| task | result | what was measured |
|------|--------|-------------------|
| 1 — restore the old school login | **PASS** | The `3fb6063` markup is back: Email / Employee ID tabs, Email Address, Password with show/hide, Sign In, Passkey, "Forgot your password?". Labels go through the i18n helper; corner language switch; `role="alert"` error box; `id`+`htmlFor` on both fields. `login-page.test.tsx` 3/3, frontend suite 290/290, `tsc` clean, `next build` 244 pages. Rendered in a browser from the production build: `docs/ai-notes/capy/EVIDENCE/login/` (1440px en/am/om + 360px am). Fixed on the way: the welcome subtitle was hardcoded English. |
| 2 — Control Center team portals | **PASS for what the data model supports** | Backend: `staff_users.team` column (+ idempotent ALTER), permission matrix (`app/core/team_permissions.py`), `/api/v1/team/<team>/summary`, `/api/v1/team/me`, login gate that answers exactly like a wrong password, owner-only staff API (`GET/POST /api/v1/team/staff`, `PATCH /api/v1/team/staff/{id}`) with audit rows and no self-disable. CLI: `create-team-user --email --team`, `set-team --email --team`. Frontend: `/team/<team>/login`, `/team/<team>` (counts + live tables), `/team/staff` owner screen. CC backend **197 passed**; CC frontend `tsc` clean and `next build` green. Honest limits: no invoice, ticket or print-job table exists in the Control Center, so finance shows the licence ledger + 30-day renewals, operations the live fleet, sales the prospects, and printing/support say plainly. No Playwright tour per team. |
| 3 — full Amharic + Afaan Oromoo (+ Tigrinya) | **PASS** | Four languages in all three apps (`en`, `am`, `om`, `ti`) through `pick(COPY, lang)` with English fallback. Budget from `node scripts/i18n_audit.mjs`: **frontend 12, control-center 0, mobile-app 0** — the 12 left are input placeholder examples (`Abebe`, `Kebede`, `Girma`, `TEACHER, PARENT, STUDENT`), the option names `English/Spanish/French/German`, and one regex artefact. Mobile app gained its whole Afaan Oromoo dictionary (263 keys) + the language cycle in login/security; `tsc` clean, `npm test` 438/438. Browser-verified language switching and reload persistence: school login (en/am/om at 1440px, am at 360px) and Control Center login (en/am/om). Tigrinya was added afterwards at the owner's request: `ti` in both helpers and both language switches, the mobile app language cycle en → am → om → ti with its own font rule, a `ti` copy block in all **285/285** files (`docs/i18n/TIGRINYA.md`), and the mobile dictionary translated (263 keys). `scripts/i18n_review_export.mjs` exports **3740 Amharic / 3736 Afaan Oromoo / 3741 Tigrinya** rows to `REVIEW_AM.csv` / `REVIEW_OM.csv` / `REVIEW_TI.csv` for a native speaker. |
| 4 — mobile app test | **PARTIAL** | `mobile-app/src/theme/tokens.ts` was missing 16 exports after the merge → restored; `tsc` clean; `npm test` **438 passed**. BLOCKED without hardware: `expo export`, emulator run, per-role login, offline, licence-blocked message, token expiry, en/am/om screenshots. |
| 5 — verify the earlier AI's claims | **DONE** | `VERIFICATION.md`: 1384 school backend / 197 CC / 290 web / 438 mobile tests, one Alembic head plus fresh `upgrade head` and `downgrade -1` on PostgreSQL 16, heartbeat signature tests, no licence bypass flags, backup/restore on PostgreSQL, the secrets finding. Three claims did not hold and are recorded as such (heartbeat refusals ignored by the sender, backup restore crash on PostgreSQL, 16 missing mobile token exports). |

## Not verified in this pass
- Any team page or per-team tour exercised against a running Control Center.
- An in-app translated screen in a browser: only the two login screens were driven (en/am/om). The translated pages are covered by `tsc`, vitest and the audit, not by a browser click-through.
- Mobile device flows, B1–B6, first-login flow end to end, `systemd-analyze`, pg_dump restore, gitleaks.
- Native-speaker reading of the Amharic / Afaan Oromoo wording (the review sheets are exported, not approved).

## Files added on the branch
`docs/i18n/{AUDIT.md,WORKLIST.md,GLOSSARY.md,README.md,REVIEW_AM.csv,REVIEW_OM.csv}`,
`docs/ai-notes/capy/{STATE,LOG,DECISIONS,TEAMS_AS_IS,MOBILE_APP_TEST,VERIFICATION,TODO_NEXT,MUST_DO_BY_OWNER,FINAL_REPORT}.md`,
`docs/ai-notes/capy/EVIDENCE/{login,cc-login}/*.png`,
`scripts/i18n_audit.mjs`, `scripts/i18n_review_export.mjs`,
`frontend/src/lib/i18n.ts`, `control-center/frontend/src/lib/i18n.ts`.
