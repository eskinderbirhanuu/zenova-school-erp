# Mobile pro 2026 — build state

Branch `capy/mobile-pro-2026-12-31`, cut from `integration/capy-licence-2026-12-30`.
Every step below was verified with `npm run typecheck`, `npm run typecheck:tests`,
`npm test` (515 passing) and `node scripts/audit-design.mjs` (0 findings).

## Design system (done)

| Commit | What landed |
| --- | --- |
| `2e5e106` | 2026 palette values in `tokens.ts`; design package committed under `docs/design/mobile-2026/` |
| `9e166ee` | `SchoolLockedError` — a mid-session `403 View only mode` is typed, not a sign-out |
| `e279aa1` | Kit geometry: cards 24, buttons/fields 18, hero 28, sheets 32; controls 56/60/64/68/52/44; `GhostButton` |
| `9777632` | `Hero`, `TabBar`, `Chip`, `Avatar`, `IconButton`, `Banner`, `SectionHeader`, `Skeleton`; icon family 6 → 23; type scale 30/20/15/36 |

## Screens (in design order)

| # | Screen | State |
| --- | --- | --- |
| 1 | Find your school | done earlier (`SchoolSelectScreen`), picks up the new geometry |
| 2 | Language picker | `LanguageSwitch` sheet exists; keep |
| 3 | Sign in (school-branded) | `d18ce12` — school mark 60 pt, school name, tagline, "Powered by ZENOVA" |
| 4 | Two-step verification | `a4f0beb` — 120 pt shield disc, centred title and hint |
| 5 | Parent — Home | `5f941a4` — fee hero card with progress and its Pay action |
| 6 | Parent — Pay fees | `fded946` amount due as the screen's figure; the pay flow then lands on `PaymentSuccessScreen` (green check, amount, receipt number, paid-with/date, Done) |
| 7 | Student — Today | `6745b21` — timetable rows (time column + accent edge), quiet wallet chip |
| 8 | Teacher — Today | `3103234` — next-class hero computed from the timetable, one tap to Take attendance |
| 9 | Teacher — Take attendance | `c436518` — avatar + two-line identity rows |
| 10 | School unavailable (licence lock) | `4c52427` — dedicated screen, operator message, no licence words |
| 11 | Offline & error states | shared `LoadingState` draws skeleton cards on every list (progressbar role kept); `NotificationsScreen` now uses the shared `LoadingState`/`ErrorState` too |
| 12 | Partner sheet | `3b02260` — sponsored badge, larger partner tile, leave-app confirm; `49c3239` completes the Tigrinya label |

## i18n

`ti` carries every English key and is now typed `typeof en` (like `am`/`om`), so
the compiler holds it complete; the English fallback in `t` only survives as a
runtime guard.

**Calendars.** `src/lib/ethiopian-date.ts` converts Gregorian ⇄ Ethiopian (same
JDN arithmetic as `frontend/src/lib/ethiopian-date.ts`). `formatDisplayDate`
shows the Gregorian date in English and Afaan Oromoo, and the Ethiopian date in
Amharic and Tigrinya with that language's own month spellings (ታኅሣሥ vs ታሕሳስ);
announcements, notifications, receipts, payment success, assignment/exam/fee
dates, documents and attendance records all read through it.

**Review sheets.** `node scripts/i18n_review_export.mjs` regenerated
`docs/i18n/REVIEW_AM.csv`, `REVIEW_OM.csv`, `REVIEW_TI.csv` from the current
dictionaries (3788 / 3784 / 3750 rows).

## UX Pilot extras (owner reference, 2026-12-31)

| Screen | What landed |
| --- | --- |
| Payment success | `PaymentSuccessScreen` — check disc, amount figure, receipt number, paid-with/date/status card, Done |
| Search school | its own full screen inside `SchoolSelectScreen`: back row, display headline, accent search bar with clear, result count, grouped result rows with initial tile + chevron, "Only schools that use ZENOVA are listed." |
| Scan school QR | `SchoolQrScanner` takes the reference layout: close + display title, rounded viewfinder with accent corners, hint, flashlight toggle and "Enter code instead" |
| Update required / Maintenance | `UpdateRequiredScreen` takes the brand chip, tinted icon disc, display headline, operator message and one full-width action — "Update app" opens the Play listing, "Try again" re-runs the boot config check (`bootTick`) |

## Remaining

1. a11y pass over the refreshed screens.
2. Screenshots at 390×844 against `docs/design/mobile-2026/png/`, then the
   release APK rebuild from this branch (the 2026-12-30 APK predates it).

## Additional design reference (owner, 2026-12-31)

Owner shared a UX Pilot file (16 screens) to work from next:
<https://uxpilot.ai/s/2dc23db1fb1c686727aa729c031b5b10>

Screens in it: Find Your School, Sign In, Parent Home, Parent Home (Amharic,
light), Pay Fees, Payment Success, Student Today, My ID Card, Teacher Today,
Take Attendance, Search School, Scan School QR, Two-Step Verification, School
Unavailable, Update Required, Maintenance.

The last five are new against `docs/design/mobile-2026/` (search, scan, payment
success, update required, maintenance) and should drive the next design pass.
The share link needs a UX Pilot account to download assets; the preview images
are public.
