# MUST_DO_BY_OWNER

Things only the owner can do or decide:

1. **Merge / push the branch** — `mobile-ui/freebuff-2026-12-29` (worktree `C:/Users/john/Pictures/ZENOVA.worktrees/freebuff-mobile-ui`). It is based on `capy/portals-i18n-2026-12-27`; open a PR into that branch, not directly into `main`.
2. **Device test** — install the app on a real Android phone (or an emulator) and check: the partner strip sits above the safe area, hides when the keyboard opens, stops in the background, shows only dots under "Reduce motion", "Hide for today" lasts 24 h, "Visit website" asks before leaving. No emulator/simulator exists on this machine, so this was not run.
3. **Control Center deployment** — the partner API changes (`/api/v1/public/partners` new response shape, `/api/v1/partners` admin endpoints, `partners.json` new document shape) need the Control Center backend restarted/redeployed. The old shape (`{"partners":[...]}` without `show_to_students`) is still accepted by the mobile app; the new backend also still reads the old bare-list file.
4. **Native review of translations** — Oromo strings for the redesigned screens (80 keys, list in `docs/i18n/REVIEW_OM.csv`, rows `mobile.*`) and the Amharic additions (`REVIEW_AM.csv`). 205 older keys still fall back to English in Oromo until translated.
5. **Control Center web page for partners** — the backend CRUD + audit exists, the web page does not (see `TODO_NEXT.md` #2). Owner/admin and the sales team can use the API in the meantime.
6. **Remaining screens** — MFAScreen, UpdateRequired, StaffLogin, StaffDashboard, portals, Notifications, Announcements, Security, QR scan still use the previous design (unchanged behaviour, audit 0). Decide if they should be redesigned in a follow-up (plan in `TODO_NEXT.md` #1).

## Added 2026-12-30
7. **ZENOVA announcement text** — the bar at the bottom of the app is built but ships **off** (`control-center/backend/app/remote_config.json`: `announcement.enabled=false`, empty `text`). Write the line in `en`, `am`, `om`, `ti`, set `enabled: true`, restart/redeploy the Control Center. The app picks the active language, falls back to English, and shows nothing when off.
8. **Tigrinya review** — the 22 mobile redesign keys were translated into `ti` in this pass; rows are in `docs/i18n/REVIEW_TI.csv` (NEEDS_REVIEW). A native speaker should confirm them.
9. **Partner page gaps (unchanged)** — a non-authorized team (e.g. finance) still sees an enabled "Add partner" button and the show-to-students switch after the 403 message; and any write to `partners.json` drops `"description": null` keys. Server-side authorization is correct; the UI polish is open in `TODO_NEXT.md`.
