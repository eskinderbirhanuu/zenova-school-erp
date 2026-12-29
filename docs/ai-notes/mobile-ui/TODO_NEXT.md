# TODO_NEXT — mobile UI redesign (after 2026-12-29)

Ordered by value. Nothing here needs a new dependency.

1. **Redesign the remaining screens with the UI kit** (tokens, `Card`, `Badge`, `TextField`, `PrimaryButton/SecondaryButton`, `ListRow`, `BottomSheet`, `LanguageSwitch`, `EmptyState/ErrorState`):
   - `MFAScreen.tsx` (6-digit code field 56 pt, phase cards, inline error) — strip must stay ABSENT.
   - `UpdateRequiredScreen.tsx` — keep copy pinned by `UpdateRequiredScreen.test.tsx`, strip absent.
   - `StaffLoginScreen.tsx`, `StaffDashboardScreen.tsx` — strip absent.
   - `ParentPortal.tsx`, `StudentPortal.tsx`, `TeacherPortal.tsx` — strip absent (payment, fee, receipt, QR scanner live here).
   - `NotificationsScreen.tsx`, `AnnouncementsScreen.tsx`, `SecurityScreen.tsx`, `QrScanScreen.tsx`.
   - Run `node scripts/audit-design.mjs --strict` after each screen; keep `npm test` green (482 tests).
2. **Control Center partners page (web)** — backend API exists (`/api/v1/partners` GET/PUT/POST/PATCH/DELETE + audit + `show_to_students`); add the Next.js page under `control-center/frontend/src/app/` (list, active/url/schedule/sort_order, show-to-students toggle, delete), visible only to owner/admin and the sales team (the API returns 403 for other teams).
3. **Oromo translations for the rest of the app** — 205 base keys still fall back to English (the 80 keys used on redesigned screens are translated, all marked NEEDS_REVIEW in `docs/i18n/REVIEW_OM.csv`). Needs a native speaker; add keys to `const om` in `mobile-app/src/i18n/index.tsx` and checklist rows to `REVIEW_OM.csv`. Amharic strings added in this work: see `docs/i18n/REVIEW_AM.csv`.
4. **Screenshots for login/home/portals** — start a reachable Control Center + school backend (or the mobile e2e container stack) and extend `docs/ui/mobile-2026-12-29/screenshot.mjs` with scenarios for login, home and one portal; login can then be captured at 360/390/768, dark/light, am/en/om.
5. **On-device check** — BLOCKED here (no Android emulator or iOS simulator). On a real device/emulator: run `npx expo start`, check the strip height above the safe area, keyboard hide/show, reduced motion (dots only), background stop, tap target sizes and Ethiopic font rendering.
6. Optional polish noted in review: at 360 pt with the long Oromo label the partner name truncates ("ethio tele…"); consider showing the tagline only (or a shorter label) under 340 pt, or cap dots at 5 with a counter.
