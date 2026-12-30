# STATE — mobile UI redesign (updated at the end of the work, 2026-12-29)

Branch: `mobile-ui/freebuff-2026-12-29` · worktree `C:/Users/john/Pictures/ZENOVA.worktrees/freebuff-mobile-ui` · base `origin/capy/portals-i18n-2026-12-27` (`ba462ec`).
Prompts: `ZENOVA_MOBILE_APP_FULL_WITH_SKILLS_PROMPT.md` (PHASE S + PART 2) and `ZENOVA_MOBILE_APP_PRO_UIUX_PARTNER_STRIP_PROMPT.md`.
Status: **PARTIAL** — first screen, login, home, UI kit, partner strip, school QR scan, MFA, update-required, staff login/dashboard, notifications, announcements, security, QR scanner, portal chrome, Oromo for all redesigned screens, Control Center partner API + partners page are done; the three portal bodies (parent/student/teacher) still use the base styles (see `TODO_NEXT.md`).

## Final numbers (measured in the worktree)
| Check | Baseline (`ba462ec`) | Final |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | exit 0 |
| `npx tsc -p tsconfig.tests.json --noEmit` | exit 0 | exit 0 |
| Mobile unit tests | 438 pass / 0 fail | **482 pass / 0 fail** (+44 new) |
| `node scripts/audit-design.mjs --strict` | 0 findings | **0 findings** (13/13 rules at 0) |
| Control Center backend `pytest tests` | — | **212 passed / 0 failed** (incl. 12 new partner tests) |
| Oromo keys | 0 (`om` did not exist) | 167 keys (all keys of redesigned screens); 0 English fallbacks on redesigned screens; 118 base keys still fall back to English |
| Control Center frontend `tsc --noEmit` (worktree, node_modules linked from main) | — | exit 0 (new `/partners` page + Sidebar) |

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
- Body redesign of `ParentPortal.tsx`, `StudentPortal.tsx`, `TeacherPortal.tsx` (their shared chrome is the new `PortalScreen`; bodies still use base styles; tests pass, audit 0).
- Oromo translations for the 118 base keys outside the redesigned screens.
- On-device verification: **BLOCKED** (no Android emulator or iOS simulator on this Windows machine).
- Screenshots for login/home/portals/staff screens not captured (need a reachable school backend).

## Notes
- `npm ci` exceeded 5 min on this network; `node_modules` was copied from the main checkout.
- Before screenshots came from a detached base worktree (`f1e70d8`); the first dev server kept serving a stale base bundle (DECISIONS D11).
## Later passes on 2026-12-29 (commits `c622cdd`, `11ac70c`, `3a6a35e`)
- `MFAScreen`, `UpdateRequiredScreen`, `StaffLoginScreen`, `StaffDashboardScreen` on the kit (`PrimaryButton`/`SecondaryButton` gained optional `accessibilityLabel` so the label stays stable while busy).
- `PortalScreen` rewritten (48-pt Back, 480 frame, themed states, retry button, `Card` SectionCard) and used by portals, notifications, announcements, security, QR scanner.
- `AnnouncementsScreen`, `NotificationsScreen`, `SecurityScreen`, `QrScanScreen`, `BackupCodesGrid` on the kit; security language card now offers am/en/om through `LanguageSwitch`.
- `om`: 87 more keys (167 total); review rows appended to `docs/i18n/REVIEW_OM.csv`.
- Control Center web: `control-center/frontend/src/app/partners/page.tsx` (list, add/edit, delete, active, schedule status, `show_to_students` switch via PUT) + Sidebar entry + en/am/om copy; typecheck clean; not run in a browser.
- Full mobile suite after these changes: 482 pass / 0 fail; tsc (app + tests) exit 0; `audit-design.mjs --strict` 0 findings.

## Later pass 2026-12-30 — merge with `capy/final-2026-12-30` + ZENOVA announcement bar
- Merged `origin/capy/final-2026-12-30` (184 commits: Tigrinya on frontend/CC/mobile, full base `om`, docs). Conflicts: i18n dictionary, LoginScreen, SecurityScreen, ethiopicFont, REVIEW_AM/OM — details in DECISIONS D12.
- Languages on redesigned screens: `en`, `am`, `om` (capy full dictionary), `ti` (capy partial + 22 redesign keys added here, NEEDS_REVIEW). `LanguageSwitch` has 4 options.
- ZENOVA announcement bar (DECISIONS D13): CC `/api/v1/public/config` → `announcement {enabled, text{en,am,om,ti}}` (sanitized, default off); mobile `AnnouncementBar` above the partner strip on school-select/login/home; 24 h hide; hidden with keyboard; nothing renders when off/empty. Default `remote_config.json` ships it off with empty text.
- Numbers: mobile `tsc` (app + tests) 0; `audit-design --strict` 0; mobile tests **490/490**; CC backend **213 passed**; CC frontend `tsc` 0; school frontend `tsc` 0.
- Still open: portal bodies (legacy base styles), `/partners` 403 controls remain enabled, `partners.json` write drops `description: null`, on-device checks BLOCKED.

## Later pass 2026-12-30 — licence authority on Cloudflare (merge + check)
- Merged `integration/capy-licence-2026-12-30` (`licence-remote/particle1-2026-12-28` into `capy/final-2026-12-30`) as `9dccf52` — clean, no conflicts, `mobile-app` untouched. Brings `cloudflare/licence-worker/` (Worker `zenova-licence-api`, D1 `zenova-licence`), heartbeat over `ZENOVA_AUTHORITY_URLS`, licence status `authority_url`/`checked_at`, CC team pages + key reveal, licence-remote docs (DECISIONS D14).
- Licence location: `https://zenova-licence-api.zenova-licence.workers.dev` (`/api/v1/license/ping`, `/api/v1/license/school-verify` HMAC, `/api/v1/heartbeat`, `/api/v1/licence-sync`). D1 fed by the 5-minute sync timer on U.
- Verified live from this machine: ping 200 via curl and via the app's `ping_license_authority()`; unsigned verify 401; app's signed `verify_license_remote()` accepted by a local server running the Worker's exact HMAC check and returns the full licence body (valid/plan/valid_until/max_users/features/school_code/school_name). Local test secrets give 401 at the live Worker (stale copies; live secret only on U/S). Mobile app reads licence state via CC `/public/schools/resolve` (`locked`, `license_status`, `lock_message`, `features`), not from the Worker directly.
- Tests: backend authority/heartbeat subset 53 passed; CC `test_public_school_heartbeat` 15 + `test_fleet_view` 19 passed; mobile `schoolLock`/`resolve` 19 passed.
- Gap: no env template in git names the Worker host (`school-erp/.env.example` still `.zenova.test`, `backend/.env.example` still `superadmin.free.nf`); the cut-over lives only in the schools' `.env` on U/S. TODO_NEXT #7.

## Later pass 2026-12-30 — language pill, logo marquee, portal bodies, full browser walkthrough
- **LanguageSwitch (D15)**: one compact pill (globe + current short code) opens a 4-language BottomSheet; language changes only when the user taps a language row. No horizontal tabs in the top bar.
- **PartnerStrip (D16)**: slow right-to-left logo marquee in the 56-pt bottom strip (26 s per pass, linear, native driver); logo-only tile when an https logo exists, else monogram + name; duplicate visual set hidden from a11y; pauses on touch/sheet/keyboard/background; reduced motion = one static partner + dots. Placement rule unchanged (never on MFA, password, QR, payment/fee/receipt, keyboard, licence-blocked/update, staff login/dashboard, portals; STUDENT Home only when `show_to_students`).
- **Portal bodies (D17)**: `PortalScreen` gained `PortalTabs` (FlatList pills), `StatTile`, `DetailRow`, `EmptyNote`; Parent/Student/Teacher portals rewritten on `useTheme()`/tokens/kit. Every existing test copy string kept; portal tests 35/35.
- **Browser walkthrough**: all screens viewed in Expo web (Playwright) → 38 screenshots in `docs/ui/mobile-2026-12-29/final/`; see REVIEW.md. Marquee measured moving right-to-left (`translateX` −75 → −154 over 2.5 s); language sheet has 4 options and changes only on pick; strip absent on student Home and all portals.
- **Live School ERP (S, `https://192.168.1.6`)**: app resolved a school pointing at live S (through a local pass-through for CORS), probed `/api/v1/health/live` (200) and submitted the login form (401), rendering live S's `Invalid email/employee_id or password` (AUTH_001) in the login field.
- **Fixes found in the browser (D18)**: App.tsx notification subscription cleanup crash (`unsub is not a function`) fixed (same listener); staff dashboard `{count}` metric labels formatted; Security language pill no longer stretches; duplicate "Pay now" card title removed; Amharic partner label box widened; `PortalTabs` uses FlatList (audit advisory cleared).
- **Checks**: `npx tsc --noEmit` 0; `npx tsc -p tsconfig.tests.json --noEmit` 0; `audit-design.mjs --strict` 0 findings; mobile suite **490 pass / 0 fail**.
- **Still open**: CC `/partners` 403 controls + `partners.json` null field (TODO_NEXT #1), CC announcement editor (#2), on-device checks BLOCKED (#3), Oromo/Tigrinya native review (#4), licence env templates (#5), live pilot sign-in with a valid account (#6).
