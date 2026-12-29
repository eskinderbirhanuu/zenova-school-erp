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
TASK 3 — am/om (and Tigrinya) everywhere: DONE — all three apps ship
  en/am/om/ti through pick(COPY, lang). Tigrinya: `ti` in both helpers and
  switches, mobile cycle en -> am -> om -> ti, ti copy in all 285/285 files
  (docs/i18n/TIGRINYA.md), REVIEW_TI.csv (3741 rows). Audit budget: frontend 12, control-center 0, mobile-app 0;
  the 12 are placeholder examples (Abebe/Kebede/Girma, TEACHER, PARENT,
  STUDENT) and the option names English/Spanish/French/German. School frontend
  tsc clean, vitest 290/290, next build green; Control Center tsc clean and
  next build green; mobile-app tsc clean, 438/438, and it now carries its whole
  Afaan Oromoo dictionary (263 keys) with the language cycle in login and
  security. scripts/i18n_review_export.mjs exports 3740 am / 3736 om rows to
  REVIEW_AM.csv / REVIEW_OM.csv for a native speaker. Browser evidence: school
  login (en/am/om, 1440px; am at 360px) and Control Center login (en/am/om).
TASK 4 — mobile app: PARTIAL — token fix, tsc clean, 438 tests; no device run.
TASK 5 — verification: DONE (VERIFICATION.md).
