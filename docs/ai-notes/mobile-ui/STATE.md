# STATE — mobile UI redesign (updated at the end of the work, 2026-12-29)

Branch: `mobile-ui/freebuff-2026-12-29` · worktree `C:/Users/john/Pictures/ZENOVA.worktrees/freebuff-mobile-ui` · base `origin/capy/portals-i18n-2026-12-27` (`ba462ec`).
Prompts: `ZENOVA_MOBILE_APP_FULL_WITH_SKILLS_PROMPT.md` (PHASE S + PART 2) and `ZENOVA_MOBILE_APP_PRO_UIUX_PARTNER_STRIP_PROMPT.md`.
Status: **PARTIAL** — first screen, login, home, UI kit, partner strip, school QR scan, Oromo for these screens, Control Center partner API are done; other screens are not redesigned yet (see `TODO_NEXT.md`).

## Final numbers (measured in the worktree)
| Check | Baseline (`ba462ec`) | Final |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | exit 0 |
| `npx tsc -p tsconfig.tests.json --noEmit` | exit 0 | exit 0 |
| Mobile unit tests | 438 pass / 0 fail | **482 pass / 0 fail** (+44 new) |
| `node scripts/audit-design.mjs --strict` | 0 findings | **0 findings** (13/13 rules at 0) |
| Control Center backend `pytest tests` | — | **212 passed / 0 failed** (incl. 12 new partner tests) |
| Oromo keys | 0 (`om` did not exist) | 80 keys (all keys of redesigned screens); 0 English fallbacks on redesigned screens; 205 base keys still fall back to English |

## Done
- **PHASE S**: `skills/SOURCES.md` (5 repos, pinned SHAs, 7 skills NOT FOUND), `DIGESTS.md`, `UI_RULES.md` (57 rules), `EXAM.md`; reference HTML in `docs/ui/mobile-2026-12-29/reference/`.
- **Tokens**: `control` sizes (input 56, button 52, targetComfortable 48, partnerStrip 56, brandMark 36, segment 36, listRow 56, maxContentWidth 480), `motion.fade = 500`.
- **UI kit** (`src/components/ui/`): icon, card, badge, button (Primary/Secondary), text-field (56 pt, label = a11y label, inline error), segmented-control, language-switch (አማ | EN | OM), bottom-sheet, list-row, empty-state, error-state; all on `TapPressable`, tokens and `useTheme()` roles.
- **PartnerStrip** (`src/components/PartnerTicker.tsx`, alias `PartnerTicker`): 56-pt bar pinned at the bottom, always labelled "Partners", one partner at a time, 8 s cadence, 500 ms cross-fade, pause on touch, stops in background / keyboard / sheet / reduced motion (dots step the list under reduced motion), "Hide for today" (24 h, kv), partner bottom sheet, "Visit website" → "You are leaving ZENOVA" confirm → https-only `Linking.openURL`, never opens automatically, renders nothing with no partners.
- **Partner feed service** (`src/services/partners.ts`): client-side validation (`active`, `start_at`/`end_at`, `sort_order`, https-only logo/url, length limits, unknown fields dropped, max 20), `show_to_students` stored separately (default false), `canShowPartnerStrip()` rule, hide-for-today helpers; fallback list cached (existing tests preserved).
- **First screen** (`SchoolSelectScreen`): brand mark + wordmark + language switch; "Find your school" + helper; card with School code (56-pt input), primary Continue, secondary "Scan QR code" (camera icon); collapsed "Search by school name ›"; "Advanced settings" bottom sheet (local server address, manual school address, Control Center URL); "ZENOVA Staff"; partner strip at the bottom. All existing behaviour kept (resolve, lock message, inline errors, local URL store, manual entry, CC URL, search, staff entry).
- **School QR scanner** (`src/components/school-qr-scanner.tsx`) + `parseSchoolQrPayload()` (bare code, host, `zenova://school/CODE`, `https://host/?school=CODE`).
- **Login screen**: brand bar + language switch, one card (email/employee toggle, 56-pt fields, show/hide, inline error, primary Sign in, secondary Change school), partner strip (screen `login`).
- **Home screen**: hero + 2-column grid tiles on tokens/Card/Badge, role gates kept, partner strip (screen `home`, role-aware: STUDENT only when `show_to_students`).
- **i18n**: `Language = "en" | "am" | "om"`, `om` dictionary for all 80 keys used on redesigned screens, `t` falls back to `en`; `REVIEW_OM.csv` / `REVIEW_AM.csv` updated (NEEDS_REVIEW).
- **Control Center**: `GET /api/v1/public/partners` → `{partners:[{name,tagline?,description?,logo?,url?,sort_order}], show_to_students}` (active + in-schedule only, ordered, rate-limited, legacy list read); management `/api/v1/partners` GET/PUT/POST/PATCH/DELETE for owner/admin + sales team, strict validation, atomic file writes, audit records; `partners.json` migrated to the document shape; tests `tests/test_partners_admin.py` (12).
- **Tests added** (mobile): `ui-kit.test.tsx`, `PartnerTicker.test.tsx` (10), `partnerRules.test.ts` (8), `qrPayload.test.ts` (+3), `SchoolSelectScreen.test.tsx` (10), `LoginScreen.test.tsx` (5); RN stub extended (`AppState`, `Keyboard`, `Animated`, `Image`, `Modal`, `useWindowDimensions`, `Linking`).
- **Screenshots**: `docs/ui/mobile-2026-12-29/before/first-{360x740,390x844,768x1024}-{dark,light}-en.png` (6) and `after/first-…-{en,am,om}.png` (18); script `docs/ui/mobile-2026-12-29/screenshot.mjs`. Review in `docs/ui/mobile-2026-12-29/REVIEW.md`.

## Not done (see TODO_NEXT.md)
- Redesign of MFAScreen, UpdateRequiredScreen, StaffLoginScreen, StaffDashboardScreen, ParentPortal, StudentPortal, TeacherPortal, NotificationsScreen, AnnouncementsScreen, SecurityScreen, QrScanScreen (still the base design; audit still 0, behaviour untouched).
- Control Center web page for partners (backend API + tests exist; Next.js page not built).
- Oromo translations for the 205 base keys outside the redesigned screens.
- On-device verification: **BLOCKED** (no Android emulator or iOS simulator on this Windows machine).

## Notes
- `npm ci` exceeded 5 min on this network; `node_modules` was copied from the main checkout.
- Before screenshots came from a detached base worktree (`f1e70d8`); the first dev server kept serving a stale base bundle (DECISIONS D11).
