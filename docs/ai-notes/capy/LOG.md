# CAPY LOG

- 2026-12-27 16:30 UTC: worktree ../zenova-capy-wt created on capy/portals-i18n-2026-12-27 from origin/integration/2026-12-26 (b88db0c).
- 16:35 Task 1: restored the 3fb6063 login markup; labels go through pick(COPY, lang); LanguageSwitch added top-right; role="alert" on the error box; id/htmlFor on both fields.
- 16:50 Task 1 tests: login-page.test.tsx 3/3 (Amharic submit label is "ይግቡ" — test updated from "ግባ"), formLabelAssociation 48/48, frontend suite 288/290 before the a11y ids and 290/290 after.
- 17:20 Task 3 start: scripts/i18n_audit.mjs written; AUDIT.md counts frontend 2875 / CC 296 / mobile 7.
- 17:30 om locale plumbed (Lang, LANGS, pick fallback, LanguageSwitch); om copy for login, 404, offline; GLOSSARY.md + REVIEW_AM/OM.csv; frontend 290/290, tsc clean.
- 18:05 Task 2 backend: team_permissions.py, staff.team column + ALTER, team endpoints, login team gate; tests/test_team_portals.py 13 passed; CC backend 191 passed.
- 18:15 Task 2 frontend: /team/<team>/login and /team/<team> pages; CC frontend tsc clean. Branch pushed (c0116d8).
- 18:45 Task 2 owner screen: admin_auth.create_team_user + GET/POST /team/staff + PATCH /team/staff/{id} (owner only, audited, self-disable refused); /team/staff page; 4 tests; CC 195 passed. Commit 632c864.
- 18:55 Task 2 real data: finance/operations/sales/support summaries return live rows (licence ledger, 30-day renewals, fleet with last heartbeat, prospects); printing and tickets say plainly they are not modelled. CLI create-team-user + set-team. Team page renders rows as tables and links owners to /team/staff. cc 197 passed. Commit 2605e8f.
- 19:05 Task 1 evidence: local `next dev` on :21500 renders the restored login correctly at 1440px and 360px in English. Note: the dev server on this Windows box does not hydrate any page (no React handlers on /login, /offline or 404), so the language switch cannot be exercised there; production build used instead.
- 19:55 Task 1 evidence landed: production build + standalone server on :21501; Playwright captured en/am/om at 1440px and am at 360px into docs/ai-notes/capy/EVIDENCE/login/. Fixed the hardcoded English welcome subtitle (now t.welcomeSub / t.schoolSub).
- 05:40 (2026-12-28) Task 3 continues in the Control Center: added control-center/frontend/src/lib/i18n.ts (Lang en|am|om, pick, useLang) + LanguageSwitch; translated the login screen (all five steps), sidebar, header, dashboard page and 404 into Amharic and Afaan Oromoo. Browser-verified from a production build: login switches and persists across reload; evidence docs/ai-notes/capy/EVIDENCE/cc-login/ (en/am/om). Audit script now ignores the locale dictionaries, so the budget counts untranslated UI only: frontend 2873, control-center 277, mobile 7.
