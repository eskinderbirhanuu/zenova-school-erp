# TODO_NEXT (ordered by importance)

1. **Rotate the four secrets** committed in `docs/ai-engineering/CURRENT_STATUS.md`
   (names only: `DB_PASSWORD`, `REDIS_PASSWORD`, `SECRET_KEY`, `MASTER_SETUP_KEY`).
2. **Task 2 — team portals** (greenfield; see TEAMS_AS_IS.md). Suggested split:
   schema + permission matrix test → login entry per team → six dashboards →
   owner screen to manage team users.
3. **Task 3 — Afaan Oromoo locale + full translation.** Today `frontend/src/lib/i18n.ts`
   has only `en`/`am`; `om` does not exist. Needs: audit script, `om` copy,
   glossary, REVIEW spreadsheets, Ethiopic font check in PDFs.
4. **Task 4 — real device run**: Expo build + emulator/phone flows (offline,
   licence-blocked message, token expiry) and the en/am/om screenshots.
5. **Task 1 screenshots**: render the restored login at 1440px and 360px and
   commit `EVIDENCE/login/old.png` vs `current.png` (needs a local stack).
6. B1–B6 product bugs (notification dismiss, finance entry tab, teacher
   write/edit, messaging, team dashboards, school-structure presets) — none
   checked in this pass.
7. A-14 has no dedicated test (installer key constant-time compare is in code).
8. Two commits from `feature/round3-real-school` are not merged into the
   integration branch (`8bc1689`, `7ccbcd4` — licence-matrix script + docs).
