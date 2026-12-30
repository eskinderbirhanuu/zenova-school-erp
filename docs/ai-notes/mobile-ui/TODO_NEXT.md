# TODO_NEXT - mobile UI redesign (after 2026-12-30)

Ordered by value. Nothing here needs a new dependency.

1. **Redesign the bodies of the three portals** - `ParentPortal.tsx`, `StudentPortal.tsx`, `TeacherPortal.tsx` still use base styles inside the new `PortalScreen` chrome. Keep the strip ABSENT and `ParentPortal/StudentPortal/TeacherPortal.test.tsx` green; run `node scripts/audit-design.mjs --strict`.
2. **Control Center `/partners` polish (from the browser test)** - after a 403 on load, hide/disable the "Add partner" button and the show-to-students switch (server already blocks; currently the controls stay enabled and fail again). Preserve explicit `null` optional fields (`description`) when writing `partners.json`.
3. **Announcement editor in the Control Center** - the ZENOVA announcement is edited in `remote_config.json` today (`announcement.enabled`, `announcement.text.{en,am,om,ti}`). Add a small owner/admin card so the owner can type and toggle it from the web UI.
4. **Screenshots** for login/home/announcement bar/portals/staff/notifications/security/QR - need a reachable school backend; extend `docs/ui/mobile-2026-12-29/screenshot.mjs`. The announcement bar and the 4-language switch were only tested in unit tests, not viewed on screen.
5. **On-device check** - BLOCKED here (no Android emulator or iOS simulator): strip + announcement height above the safe area, keyboard hide/show, reduced motion, Ethiopic (am + ti) font rendering, tap target sizes.
6. **Native review of Oromo/Tigrinya** - `om` now covers the whole app (capy dictionary); `ti` covers the base keys plus the 22 redesign keys (NEEDS_REVIEW in `docs/i18n/REVIEW_TI.csv`). Oromo wording for some base keys changed with the merge (capy dictionary is now authoritative).
