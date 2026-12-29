# STATE — mobile UI redesign (updated at every phase boundary)

Branch: `mobile-ui/freebuff-2026-12-29` · worktree `C:/Users/john/Pictures/ZENOVA.worktrees/freebuff-mobile-ui` · base `origin/capy/portals-i18n-2026-12-27` (`ba462ec`).
Prompt: `ZENOVA_MOBILE_APP_FULL_WITH_SKILLS_PROMPT.md` (PHASE S + PART 2) and `ZENOVA_MOBILE_APP_PRO_UIUX_PARTNER_STRIP_PROMPT.md`.

## Baseline (measured at `ba462ec`, before any code change)
- `npx tsc --noEmit` → exit 0, 0 errors.
- `npm test` (`node --test` with hooks) → **438 pass / 0 fail**, ~106 s.
- `node scripts/audit-design.mjs` → **0 findings**, all 13 rules at 0, budget OK.
- Screens (lines): SchoolSelect 374, Login 247, MFA 298, UpdateRequired 46, StaffLogin 205, Home 345, ParentPortal 492, StudentPortal 448, TeacherPortal 1062, Notifications 220, Announcements 57, Security 426, QrScan 436, StaffDashboard 261.
- Components: `Pressable` wrapper only; `PartnerTicker` = JS marquee (LoginScreen only).
- i18n: `en` + `am` only (no `om`).

## PHASE S — DONE
- 5 skill repos cloned to `~/skill-study/` (pinned SHAs in `skills/SOURCES.md`); 15 of the ~20 requested skills found; 7 NOT FOUND (listed in SOURCES).
- `skills/SOURCES.md`, `skills/DIGESTS.md`, `skills/UI_RULES.md` (57 rules), `skills/EXAM.md` (rule-by-rule verdict on the current SchoolSelectScreen).
- Reference HTML committed to `docs/ui/mobile-2026-12-29/reference/`.

## PART 2 — progress
| Step | Status |
|---|---|
| 0. Setup, baseline | DONE (screenshots pending) |
| 1. Tokens + components | IN PROGRESS |
| 2. First screen + partner strip | TODO |
| 3. Login/MFA/update/staff login | TODO |
| 4. Home + bottom tabs | TODO |
| 5. Portals | TODO |
| 6. Notifications/announcements/security/QR/staff dashboard | TODO |
| 7. Control Center partners | TODO |
| 8. Final verification + screenshots | TODO |

## Blockers / notes
- No Android emulator or iOS simulator on this Windows machine → on-device checks will be BLOCKED; Expo web + Playwright headed screenshots are the evidence.
- Oromo dictionary is partial (see DECISIONS D3).
