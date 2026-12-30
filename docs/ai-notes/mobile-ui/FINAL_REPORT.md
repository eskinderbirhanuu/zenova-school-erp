# FINAL REPORT — mobile UI redesign + partner strip (branch `mobile-ui/freebuff-2026-12-29`)

**Status: PARTIAL (በከፊል).** Presentation only — auth, token storage, school resolution, licence/school-lock, API contracts, queue/offline and push logic are unchanged.

## What was built
- **Design tokens**: `control` sizes (56 pt input, 52 pt buttons, 48 pt target, 56 pt strip, 36 pt brand mark/segment, 56 pt row, 480 pt max content), `motion.fade = 500`.
- **UI kit** on `TapPressable`, `createThemedStyles`/`useTheme()` roles and tokens: icon family, card, badge, primary/secondary button, text field, segmented control, language switch (አማ | EN | OM), bottom sheet, list row, empty state, error state.
- **Partner strip** (`PartnerStrip`, alias `PartnerTicker`): 56-pt bar pinned at the bottom outside the scroll, always labelled (Partners / አጋሮቻችን / Hiriyoota keenya), one partner at a time, 8 s cadence, 500 ms cross-fade, pause on touch, stops in background/keyboard/sheet, no auto-rotation under reduced motion (dots step), "Hide for today" 24 h, tap → sheet → "Visit website" → "You are leaving ZENOVA" confirm → https-only; renders nothing with no partners. Visibility rule `canShowPartnerStrip()`: school-select, login, Home (parents/teachers/staff); STUDENT only when Control Center `show_to_students` is true (default false); never MFA, update-required, staff login, portals (payment/fee/receipt/QR scanner), keyboard open, licence-blocked/update-required (those never render the strip).
- **First screen**: top bar (mark + ZENOVA + አማ | EN | OM); "Find your school" + helper; card: School code (56 pt), primary Continue, secondary Scan QR code (camera icon); collapsed "Search by school name ›"; "Advanced settings" sheet (local server address, manual school address, Control Center URL, save); "ZENOVA staff"; partner strip. School QR scanning via `SchoolQrScanner` + `parseSchoolQrPayload()`; resolve/lock/error/manual/local-URL/search/staff paths kept.
- **Login screen** and **Home screen** redesigned with the kit; partner strip on both.
- **i18n**: `en`, `am`, `om` (167 `om` keys: all keys used on the redesigned screens, `t` falls back to `en`); new strings in all three; review rows in `docs/i18n/REVIEW_AM.csv` and `REVIEW_OM.csv` (NEEDS_REVIEW).
- **Redesigned screens (later commits)**: MFA, Update required, Staff login, Staff dashboard, Notifications, Announcements, Security (am/en/om language card, backup codes grid), QR scanner (dark camera overlay, kit result cards), and the shared portal chrome (`PortalScreen`: 48-pt Back, 480 frame, themed loading/error states, retry button, Card-based cards). Partner strip stays absent on all of them.
- **Control Center web**: `/partners` page (list, add/edit, delete, active, schedule status, `show_to_students` switch) and a Partners item in the sidebar, en/am/om.
- **Control Center**: `GET /api/v1/public/partners` → `{partners, show_to_students}` with active/schedule/sort_order filtering, public fields only, rate limit, legacy list read; management API `/api/v1/partners` (GET/PUT/POST/PATCH/DELETE) for owner/admin + sales team, strict validation, atomic file, audit on every write; 12 new backend tests.

## Checks run (in worktree, final state)
- `npx tsc --noEmit` → exit 0.
- `npx tsc -p tsconfig.tests.json --noEmit` → exit 0.
- Mobile tests (`node --test` via hooks): **482 pass / 0 fail** (baseline 438; +44 new tests: ui kit, PartnerStrip, partner rules, school QR, SchoolSelect, Login).
- `node scripts/audit-design.mjs --strict` → **0 findings**, all 13 rules 0 (baseline 0).
- Control Center `python -m pytest tests` → **212 passed / 0 failed** (includes `tests/test_partners_admin.py`, `test_team_portals.py`, `test_security_apu.py`, `test_public_school_heartbeat.py`).
- Control Center frontend `tsc --noEmit` (worktree, `node_modules` linked from the main checkout) → exit 0 for the new `/partners` page and Sidebar change; the page was not opened in a browser.
- Screenshots: `docs/ui/mobile-2026-12-29/before/first-<size>-<scheme>-en.png` (6) and `after/first-<size>-<scheme>-<lang>.png` (18: 360×740, 390×844, 768×1024 × dark/light × am/en/om), headed Playwright via `docs/ui/mobile-2026-12-29/screenshot.mjs`; both sets were viewed.

## Not done / not verified
- **On-device testing: BLOCKED** - no Android emulator or iOS simulator on this Windows machine. Web (Expo web) screenshots and unit tests are the only evidence.
- Screenshots were captured for the first screen only (before/after). Login, Home, MFA, staff, security, notifications, QR scanner and portal screens were checked by unit tests + audit, not viewed as screenshots. The Control Center `/partners` page was typechecked, not opened in a browser.
- Parent / Student / Teacher portal bodies are still on the base screen styles; their shared chrome (header, Back, frame, loading/error states, cards, retry) is the new `PortalScreen`.
- Oromo: 118 older keys still fall back to English; the 167 keys of the redesigned screens are translated and marked NEEDS_REVIEW.
- Branch is committed locally and pushed to `origin` as `mobile-ui/freebuff-2026-12-29` only.

## Evidence map
- Screenshots: `docs/ui/mobile-2026-12-29/{before,after}/` · per-screen review: `docs/ui/mobile-2026-12-29/REVIEW.md`
- Decisions: `docs/ai-notes/mobile-ui/DECISIONS.md` (D1–D11) · log: `LOG.md` · next: `TODO_NEXT.md` · owner actions: `MUST_DO_BY_OWNER.md`
- Skills: `docs/ai-notes/mobile-ui/skills/{SOURCES,DIGESTS,UI_RULES,EXAM}.md`
