# Per-screen review — mobile UI 2026-12-29

Rules: `docs/ai-notes/mobile-ui/skills/UI_RULES.md`. Evidence: unit tests (`mobile-app/src/**/*.test.tsx`), `scripts/audit-design.mjs --strict` (0 findings), screenshots in `before/` and `after/`.

| Screen | Redesigned | UI_RULES verdict | Evidence |
|---|---|---|---|
| First screen (SchoolSelect) | YES | **PASS** | `after/first-*` (18 files: 3 sizes × dark/light × am/en/om); `SchoolSelectScreen.test.tsx` (10); audit 0. One primary path, 56-pt input, 52-pt buttons, disabled state readable, language switch, partner strip at bottom, technical options in the sheet, no jargon on main path. |
| Login | YES | **PASS (tests only, not viewed on screenshot)** | `LoginScreen.test.tsx` (5); audit 0; needs a backend school to reach on web. |
| Home (parent/teacher/staff/student/staff-role) | YES | **PASS (tests only, not viewed on screenshot)** | `HomeScreen.test.tsx` (4); audit 0; partner strip rule tested in `partnerRules.test.ts` + `PartnerTicker.test.tsx`. |
| Partner strip (all screens it appears on) | YES | **PASS** | `PartnerTicker.test.tsx` (10), `partnerRules.test.ts` (8); visible in `after/first-*`; before has no strip. |
| MFA | NO | **FAIL against the new bar** (not redesigned; base design kept, audit 0, behaviour untouched) | TODO_NEXT |
| Update required / maintenance | NO | **FAIL against the new bar** (not redesigned) | TODO_NEXT |
| Staff login / Staff dashboard | NO | **FAIL against the new bar** (not redesigned) | TODO_NEXT |
| Parent / Student / Teacher portals | NO | **FAIL against the new bar** (not redesigned) | TODO_NEXT |
| Notifications / Announcements / Security / QR scan | NO | **FAIL against the new bar** (not redesigned) | TODO_NEXT |

## Observations from the screenshots
- BEFORE `first-390x844-dark-en.png`: the "Resolve school" button paints dark text on the brand blue (low contrast), the screen shows technical fields (School ID, local server address, manual address) on the main path, there is no language switch and no partner strip.
- AFTER `first-390x844-light-en.png` / `dark-en.png` / `light-am.png` / `360x740-dark-om.png`: brand bar + `አማ | EN | OM`, headline, one card (School code, Continue, Scan QR code, Search by school name), footer actions, partner strip labelled "Partners / አጋሮቻችን / Hiriyoota keenya" with one partner, dots and hide control.
- First screenshot pass showed truncated partner names at 390; the strip was compacted (monogram 28, dots 16-pt targets, hide target 36 + hit slop) and re-captured: "ethio telecom" fits at 390; at 360 with the long Oromo label the name truncates to "ethio tele…" (accepted in a 56-pt bar).
- AFTER screenshots were taken at the first-screen only; login/home/portal screenshots were not captured (need a reachable school backend).
