# Mobile App UI/UX Pass — 2026-11-03

A focused usability pass over the Expo app (`mobile-app/`): the signed-in home screen,
the sign-in / two-factor / school-picker forms, and the feedback + accessibility
semantics that the shared portal chrome exposes.

This is a **UI/UX-only** change set. No service, navigation, backend, or theme-token
behaviour changed, and no new dependency was added. The earlier colour/token pass is
recorded separately in [`MOBILE_APP_UI_UX_AUDIT_2026-10-29.md`](MOBILE_APP_UI_UX_AUDIT_2026-10-29.md)
and was not re-done here.

---

## 1. What was wrong (observed in the code)

| # | Symptom | Where |
|---|---------|-------|
| 1 | Every home tile repeated the same "Open" hint, under one "Dashboard" heading, in a 2-column grid — nothing told a parent or teacher which action matters first. | `src/screens/HomeScreen.tsx` |
| 2 | Tiles for features with no portal were still tappable-looking (same weight as live ones). | `src/screens/HomeScreen.tsx` |
| 3 | Change school / Sign out were two stacked full-width buttons at the bottom of a long scroll. | `src/screens/HomeScreen.tsx` |
| 4 | No autofill anywhere: the OS could not offer a saved email/password, and the keyboard's return key dismissed the keyboard instead of moving to the next field or submitting. | `LoginScreen`, `StaffLoginScreen`, `MFAScreen`, `SchoolSelectScreen` |
| 5 | Error and success messages were plain text — a screen reader did not announce them when they appeared. Only `StaffLoginScreen` / `StaffDashboardScreen` had `role="alert"`. | `LoginScreen`, `MFAScreen`, `SecurityScreen`, `SchoolSelectScreen`, `ParentPortal`, `TeacherPortal`, `components/PortalScreen` |
| 6 | The school-search loading state was a literal `"..."` text node — no semantic loading cue. | `SchoolSelectScreen` |
| 7 | A failed school lookup was styled exactly like neutral helper copy. | `SchoolSelectScreen` |
| 8 | A long password scrolled underneath the absolutely-positioned Show/Hide control. | `LoginScreen`, `StaffLoginScreen` |
| 9 | Portal chrome had no heading semantics and the loading spinner had no role/label. | `components/PortalScreen` |

---

## 2. Changes by file

### `src/screens/HomeScreen.tsx` — home hierarchy

The screen now answers "what do I do next?" before it lists everything:

- **Hero destination.** The role's first feature is promoted to a full-width accent
  card (`colors.accentSurface`, primary-on-surface text) under a **"Start here"**
  label. Parent → Children, Student → Attendance, Teacher → Attendance.
- **Secondary grid.** Remaining features move under a **"More actions"** label and
  keep the two-column grid. Grid tiles no longer print "Open"; a `›` chevron marks
  them as navigable, and their titles are anchored top-left with the chevron inline
  (so a two-line title does not push it out of alignment).
- **Honest affordances.** A feature with no portal is rendered disabled, dimmed and
  labelled "Coming soon" — no chevron, no false tap target.
- **Footer action row.** Change school (outlined) and Sign out (filled with the
  school's brand colour) sit side by side, so the irreversible action is not the
  largest target on the screen. The same row is used on the unsupported-role screen.
- **Accessibility.** School name and both section labels are exposed as headers; each
  tile's accessible label is still its title, so existing screen-reader and
  automation selectors keep working.
- Kept `FlatList` (virtualised) rather than switching to a mapped `ScrollView`, which
  the design audit forbids.

New i18n keys (EN + AM):

| Key | EN | AM |
|-----|----|----|
| `homeStartHere` | Start here | ከዚህ ይጀምሩ |
| `homeMoreActions` | More actions | ተጨማሪ አማራጮች |

### `src/screens/LoginScreen.tsx`

- Identifier field carries `autoComplete` / `textContentType` matching the active mode
  (`email` + `emailAddress`, or `username`), `returnKeyType="next"` and
  `submitBehavior="submit"` → the return key moves focus to the password field.
- Password field: `autoComplete="current-password"`, `textContentType="password"`,
  `returnKeyType="go"`, and Enter submits the form.
- `handleSubmit` now refuses to run when loading or when either field is empty, so a
  repeated return-key press cannot double-post a login.
- The password field reserves right padding (`inputWithAction`), so the Show/Hide
  toggle no longer covers the end of a long password.
- The error line is announced (`role="alert"`).

### `src/screens/StaffLoginScreen.tsx`

Same treatment: email autofill, next/go return keys, focus chain, reserved padding for
the Show/Hide control, and the same double-submit guard. (Its error/expiry notices
already used `role="alert"` and were left as-is.)

### `src/screens/MFAScreen.tsx`

- Both six-digit fields now declare `autoComplete="one-time-code"` and
  `textContentType="oneTimeCode"`, so the OS can offer the code from an SMS or the
  authenticator; `returnKeyType="go"` submits.
- The setup-confirm field autofocuses when it appears, so setup flows straight into
  typing after the QR code renders.
- All four error messages are announced (`role="alert"`) — previously silent.

### `src/screens/SchoolSelectScreen.tsx`

- Searching shows an `ActivityIndicator` with `accessibilityRole="progressbar"` and a
  localised label instead of the `"..."` text node.
- A failed resolve (network / configuration / not-found / locked school) is rendered
  with the error colour and announced, instead of borrowing the neutral hint style.
- School ID, local address, search and manual-address inputs get `autoComplete="off"`
  (a school code is not a person), appropriate keyboards, and return keys — the local
  address and manual address fields submit on Enter, the search field uses
  `returnKeyType="search"` and iOS `clearButtonMode="while-editing"`.
- The app name is exposed as a header and the "control centre saved" confirmation is
  announced.

### `src/screens/SecurityScreen.tsx`, `ParentPortal.tsx`, `TeacherPortal.tsx`

Every error and success message (MFA enable/disable, backup-code regeneration, portal
load failures, payment results) is now announced with `role="alert"`.

### `src/components/PortalScreen.tsx`

- Portal title and `SectionCard` titles are exposed as accessibility headers.
- `LoadingState` announces a progressbar with the localised loading label.
- `ErrorState` message is announced.

### `src/screens/UpdateRequiredScreen.tsx`

Title exposed as an accessibility header.

### `src/screens/HomeScreen.test.tsx` (new)

Four render tests pin the new hierarchy so it cannot silently regress:

1. a parent sees a "Start here" hero, a "More actions" section, and only the hero
   explains that it opens;
2. the hero opens the role's primary portal;
3. the teacher's scanner shortcut still carries the deep-entry `scan` flag;
4. an unsupported staff role sees the explanation and only the portal it may open.

---

## 3. Deliberately not changed

- **Colour roles / dark mode / tokens** — covered by the 2026-10-29 pass; untouched
  here except for using existing roles (`accentSurface`, `border`, `error`).
- **Navigation, services, storage, backend contracts** — no behaviour changed.
- **New libraries** — no icon pack was added; navigation cues are the text chevron
  `›` (allowed by the emoji/icon audit rule).
- **Virtualisation** — home stays a `FlatList`.
- **Copy that was already localised** — no strings rewritten beyond the two new
  section labels.

---

## 4. Verification (run from `mobile-app/`)

| Check | Command | Result |
|-------|---------|--------|
| App types | `npx tsc --noEmit` | clean |
| Test types | `npm run typecheck:tests` | clean |
| Unit / render tests | `npm test` | **438 passed, 0 failed** (434 before + 4 new) |
| Coverage gates | `npm run coverage` | PASSED — lines 99.41%, branches 94.06%, functions 96.24% across 36 modules |
| Design audit (13 rules) | `node scripts/audit-design.mjs` | **0 findings**, no rule above baseline |
| Bundle | `npx expo export --platform android` | bundled, 1034 modules, Hermes bytecode emitted |
| API E2E against the live stack | `npm run test:e2e:container` | **all suites passed** — portals 27/27, mfa 13/13, teacher 17/17, attendance 2/2 (attendance's positive path skips outside the 08:00–10:00 marking window, by design) |

Not verified here (needs a device or emulator, none was run in this pass):

- keyboard return-key behaviour and autofill suggestions on a real OS keyboard;
- TalkBack / VoiceOver announcement timing for the new `role="alert"` messages;
- the hero/grid footer laid out on small (≤ 360 dp) and large screens;
- dark-scheme appearance of the new hero card (uses an existing mapped role).
