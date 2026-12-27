# FINAL REPORT — capy/portals-i18n-2026-12-27

Base: `origin/integration/2026-12-26` @ b88db0c.

| task | result | what was measured |
|------|--------|-------------------|
| 1 — restore old school login | **PASS (code + tests), screenshots missing** | login page back to the `3fb6063` markup, labels via i18n, corner LanguageSwitch, a11y ids kept. `login-page.test.tsx` 3/3, `formLabelAssociation` 48/48, frontend suite 290/290, tsc clean. No screenshots (no local stack). |
| 2 — Control Center team portals | **NOT STARTED** | `TEAMS_AS_IS.md`: one `StaffUser.role` string, no team model, no team routes. Design sketch + split written. |
| 3 — Amharic + Afaan Oromoo | **NOT STARTED (exception: login page labels)** | i18n module has `en`/`am` only; `om` absent. Audit script, glossary, REVIEW sheets not written. |
| 4 — mobile app test | **PARTIAL** | tsc was failing (16 missing token exports) → fixed; `npm test` 438/438; device flows BLOCKED (no emulator). |
| 5 — verify previous claims | **DONE** | `VERIFICATION.md` table with measured evidence: 1384 backend / 178 CC / 290 web / 438 mobile tests, one Alembic head + fresh upgrade + downgrade on PostgreSQL 16, secrets finding, backup/restore run. |

Commits on the branch: Task 1 login restore, mobile token fix, docs
(STATE/LOG/DECISIONS/TEAMS_AS_IS/MOBILE_APP_TEST/VERIFICATION/TODO_NEXT).

Honest note: tasks 2 and 3 are large features and were not attempted beyond the
reconnaissance and the design note; they are listed in TODO_NEXT.md.
