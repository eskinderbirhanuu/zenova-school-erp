# TODO_NEXT (ordered by importance)

1. **Rotate the four secrets** committed in `docs/ai-engineering/CURRENT_STATUS.md`
   (names only: `DB_PASSWORD`, `REDIS_PASSWORD`, `SECRET_KEY`, `MASTER_SETUP_KEY`).
2. **Native-speaker review of the am/om wording.** `docs/i18n/REVIEW_AM.csv`
   (3740 rows) and `REVIEW_OM.csv` (3736 rows) hold every translated string with
   its file and key. The copy is machine-written; nothing has been approved.
3. **Real device run of the mobile app**: Expo build + emulator/phone flows
   (offline, licence-blocked message, token expiry) and the en/am/om screenshots
   — BLOCKED without hardware.
4. **A browser click-through of translated in-app screens.** Only the two login
   screens were driven in a browser (en/am/om, evidence in EVIDENCE/). The
   translated pages are covered by tsc + vitest + the audit, not by a click.
5. **A per-team tour of the Control Center team pages** against a running stack
   (endpoints are covered by FastAPI tests only).
6. **Build + deploy this branch**: nothing from `capy/portals-i18n-2026-12-27`
   is built into an image or deployed.
7. B1–B6 product bugs (notification dismiss, finance entry tab, teacher
   write/edit, messaging, team dashboards, school-structure presets) — none
   checked in this pass.
8. A-14 has no dedicated test (installer key constant-time compare is in code).
9. Two commits from `feature/round3-real-school` are not merged into the
   integration branch (`8bc1689`, `7ccbcd4` — licence-matrix script + docs).
