# Mobile pro 2026 — decision log

Reverse-chronological. Each entry: what was chosen, why, and how it can be undone.

## D-009 — Dates follow the reader's calendar
Amharic and Tigrinya readers read the Ethiopian calendar; English and Afaan
Oromoo readers read the Gregorian one. Rather than showing both, `formatDisplayDate`
in `src/lib/ethiopian-date.ts` picks by language: `YYYY-MM-DD` for `en`/`om`,
"መስከረም 30, 2019 ዓ.ም" for `am`/`ti`, with Tigrinya's own month spellings
(ታኅሣሥ in Amharic, ታሕሳስ in Tigrinya) held in a separate table. The conversion is the same Julian Day
Number arithmetic the frontend already tests; `gregorianToJDN(2000,1,1) ===
2451545` and the 2026 New Year anchors pin it.

Every date display that used to slice the ISO string now goes through it
(announcements, notifications, receipts, payment success, assignments, exams,
fees, documents, attendance records). Times stay as the server sent them.

Undo: revert the commit; the old `slice(0, 10)` strings return.

## D-010 — Review sheets are generated, not hand-merged
`docs/i18n/REVIEW_{AM,OM,TI}.csv` are outputs of
`scripts/i18n_review_export.mjs`. The stale files carried duplicate rows from
earlier merges, so they were regenerated from the current dictionaries instead
of patched by hand.

Undo: `git checkout` the three CSVs.

## D-008 — The UX Pilot extras take their own screens (search, scan, update, maintenance)
- **Search** is a real second screen inside `SchoolSelectScreen` (back row,
  display headline, accent search bar with clear, `{count} schools`, result
  rows with a brand-tinted initial tile and chevron, and the note that only
  ZENOVA schools are listed). The first screen keeps its collapsed
  "Search by school name" row, which now opens this screen.
- **Scan school QR** drops the modal header/footer chrome for the reference
  layout: close + display title, a rounded viewfinder with accent corner
  brackets, hint text, a flashlight toggle (`enableTorch`) and "Enter code
  instead" (closes the scanner). A new `flash` glyph joins the icon family.
- **Update required / Maintenance** share the reference layout: brand chip
  (school's primary colour), tinted icon disc, display headline, body and one
  full-width action. "Try again" bumps `bootTick` so the boot effect re-fetches
  the remote config; "Update app" opens the Play listing for `com.zenova.apu`.
- New keys in all four languages: `schoolsFound`, `searchNote`,
  `enterCodeInstead`, `scanSchoolQrTorch`, `updateApp`.

Undo: revert the commit; every change is confined to the four screens plus
App.tsx's retry hook and the new keys.

## D-007 — A payment lands on its receipt screen (UX Pilot "Payment Success")
Paying used to flash one green line for 1.5 s and jump back to invoices. The
flow now takes the server's `MakePaymentResult` and paints the design's receipt:
green check disc, "Payment received", the amount as the screen's figure, the
payment's own number, and a card with "Paid with", "Date" and "Status" — all
values from the response, nothing invented — then one **Done** action (no
timed redirect) that reloads payments/receipts and returns to invoices.

New keys `paymentReceived`, `paidWith`, `receiptRef`, `done` in all four
languages. Undo: drop `PaymentSuccessScreen.tsx` and restore the inline message.

## D-006 — Every list shares the same loading skeleton and error retry
`NotificationsScreen` was the last list still drawing its own "Loading…" line
and inline retry card. It now uses the shared `LoadingState` (skeleton card,
progressbar role) and `ErrorState` (alert + retry) like every other list, so
the offline/error design (screen 11) holds everywhere. `ti` also lost its
`Partial` type: all 289 keys were present, now the compiler enforces it.

Undo: revert the one commit; the previous inline `SectionCard` path comes back.

## D-005 — The licence lock gets the design's own screen (screen 10)
A school whose licence the Control Center reports suspended/revoked/expired used
to get one red line under the code field, which read like a typo. It now leaves
the selection screen entirely for `SchoolLockedScreen`: the 120-pt lock disc,
"this school is temporarily unavailable", the operator's own sentence in a card
headed "Message from the school", and two ways forward (Try again, Change school).

The screen shows **no licence vocabulary** — no "licence", "expired", "revoked",
"signature" — a test asserts those words never reach the user. The state comes
from the Control Center's `locked` flag; the app still computes nothing.

Copy added in all four languages (`tryAgain`, `schoolLockedReason`).
Undo: revert the commit; the old inline error path is one branch in `runResolve`.

## D-004 — The 2026 UI parts and the icon family
The design needs parts the old kit did not have, so they were added once and are
reused by every screen: `Avatar` (44-pt circle), `IconButton` (44-pt circle with
an unread dot), `Chip` (36-pt pill, tappable or static), `Banner` (tone + words),
`Hero` (brand band card, radius 28, one number, optional progress and its single
white pill action), `SectionHeader`, `Skeleton`/`SkeletonCard`, and `TabBar`
(floating 68-pt pill, real `tab` roles with `selected`).

The icon family grew from 6 to 23 names (`home`, `wallet`, `chart`, `bell`,
`user`, `cal`, `check`, `lock`, `wifi`, `shield`, `book`, `id`, `scan`, `alert`,
`refresh`, `down`, `more`) — still drawn with plain Views, so no icon dependency.

The hero uses a solid brand band with a soft corner disc instead of the design's
gradient: the design language retires gradients and the audit keeps
`gradient-surface` at zero. The type scale moved to the design's numbers
(figure 36, display 30, title 20, bodySm 15) and stays monotonic, which the
token test enforces; `figure` is first because the test walks the scale in
declaration order.

Undo: delete the new component files and their test; revert the type block.

## D-003 — The kit takes the design's geometry (24-pt cards, 56-pt buttons, 60-pt fields)
The design package fixes the shape of every surface: cards 24-pt corners, buttons
and fields 18-pt, hero 28-pt, sheets 32-pt; a 56-pt primary button, 60-pt field,
64-pt code boxes, 68-pt floating tab bar, 52-pt partner strip and 44-pt icon
buttons and avatars.

`radius` gained named roles (`code`, `button`, `field`, `chip`, `card`, `hero`,
`sheet`) and `control` was moved to the design's numbers; `button.tsx`,
`card.tsx`, `text-field.tsx` and `badge.tsx` now read those roles instead of
`radius.lg`/`xl`/`md`. Because the kit is shared, every screen picks the new
geometry up at once.

`GhostButton` was added for the design's third action (transparent, accent text,
48-pt target) — "Use a backup code instead", "Choose another school".

One test asserted the literal 56 for the field height; it now asserts
`control.input`, so changing the design height no longer breaks a test that
never meant to pin a number. Nothing was weakened: the box is still required to
be exactly the design's height.

Undo: revert the commit; role names were only added, never renamed.

## D-002 — A mid-session licence refusal is a typed error, not a sign-out
The school backend refuses writes when the licence no longer covers the school:
`403` with detail `View only mode: ...` (`backend/app/core/auth_deps.py:101`).
Until now the app turned that into a generic `ApiError`, so screens showed
"something went wrong" and the user was stuck.

Chosen: `SchoolLockedError` (extends `ApiError`, `code: "LICENCE_LOCKED"`, keeps
the server's own text in `.detail`), thrown by `apiGet` and by the write path
(`apiSend`) when the response is `403` **and** the detail matches `/view only mode/i`.
Everything else keeps its previous contract: a GET error message stays
`Request failed (<status>)` (five existing screen tests depend on that text), and
an ordinary permission `403` stays a plain `ApiError` — the licence gate is never
inferred from the status code alone, because the app does not decide licence
state, only reports what the server said.

Undo: delete `SchoolLockedError`, `VIEW_ONLY`, `toApiError` and
`src/services/api-lock.test.ts`; restore the two `throw new ApiError(...)` lines.

## D-001 — 2026 palette values, same token role names
The design package (`docs/design/mobile-2026/`) fixes a neutral ink/blue palette.
Its values were written into the two existing palettes in
`mobile-app/src/theme/tokens.ts`, keeping every role name so no screen or test
had to change: light canvas `#F3F5F9` / accent `#1D5FE0`, dark canvas `#0A0E15`
/ surface `#131925` / elevated `#1A2231` / accent `#5B9BFF`.

Dark `textSubtle` and `placeholder` were set to `#8895A8` rather than the
design's `#7C8899`: the design value measured 4.43:1 on the elevated surface and
the repo's own contrast test (WCAG 2.2 AA, 4.5:1) rejected it at 4.43. Raising it
three steps keeps the design's intent and passes the rule.

Undo: `git revert` this commit; role names are unchanged, so nothing else moves.
