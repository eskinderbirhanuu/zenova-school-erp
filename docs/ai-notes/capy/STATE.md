# CAPY STATE (capy/portals-i18n-2026-12-27)

Base: origin/integration/2026-12-26 @ b88db0c. Branch pushed (tip 2f2de67).

TASK 1 — old school login restored: DONE (code + tests; screenshots not produced).
TASK 2 — team portals: DONE for what the data model supports.
  Backend: staff.team column (+idempotent ALTER), permission matrix, per-team
  summary, /team/me, login team gate, owner-only staff API
  (GET/POST /team/staff, PATCH /team/staff/{id}) with audit rows.
  CLI: create-team-user --email --team, set-team --email --team.
  Frontend: /team/<team>/login, /team/<team> (counts + real tables),
  /team/staff (owner screen). CC backend 197 passed; CC frontend tsc clean.
  Honest gaps: there is no invoice, ticket or print-job table in the Control
  Center, so finance shows the licence ledger + 30-day renewals, operations
  shows the live fleet, sales shows prospects, and printing/support say plainly
  that nothing records jobs/tickets yet. No Playwright tour per team.
TASK 3 — am/om everywhere: PARTIAL — om locale plumbed in both frontends; the
  Control Center is translated (login, chrome, dashboard, schools, licenses,
  settings, monitoring, updates, detail pages, team pages) — audit 296 -> 98;
  school frontend: login, 404, offline, the shell, the registrar and admin
  student registration forms, the school setup wizard, inventory purchases,
  the parent payment centre, and the super-admin settings and monitoring pages
  are translated; 2645 strings remain in English (docs/i18n/WORKLIST.md lists
  every file, most strings first). GLOSSARY.md, REVIEW sheets,
  docs/i18n/README.md (how to continue). Full translation NOT done.
TASK 4 — mobile app: PARTIAL — token fix, tsc clean, 438 tests; no device run.
TASK 5 — verification: DONE (VERIFICATION.md).
