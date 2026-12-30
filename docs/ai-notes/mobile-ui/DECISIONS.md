# Decisions (mobile-ui, branch `mobile-ui/freebuff-2026-12-29`)

## D1 — Worktree and branch
Own git worktree at `C:/Users/john/Pictures/ZENOVA.worktrees/freebuff-mobile-ui`, branch `mobile-ui/freebuff-2026-12-29`, based on `origin/capy/portals-i18n-2026-12-27` (`ba462ec`). Push only this branch. Other worktrees and branches untouched.

## D2 — No new dependencies; project tokens win over skill examples
Skills recommend `@expo/ui`, `expo-router`, Reanimated, Gesture Handler, `react-native-safe-area-context`, FlashList, `expo-image`. None are installed and the task forbids new heavy deps. Decision:
- components are built on `TapPressable`, `createThemedStyles` and `useTheme()` roles;
- motion uses RN `Animated` with `useNativeDriver: true` (opacity/transform only) + `useReducedMotion()`;
- lists keep `FlatList`; images keep RN `Image`;
- new visual values go into `src/theme/tokens.ts` (`control` sizes, `motion.fade`), never literals in screens.

## D3 — Oromo (`om`) in the base branch
The prompt says the base contains `en/am/om` plumbing. Verified: `src/i18n/index.tsx` at `ba462ec` has only `en` and `am` (278–545); `REVIEW_OM.csv` exists but the app has no `om` dictionary. Decision:
- extend `Language` to `"en" | "am" | "om"`, add `om` translations for every NEW key and every key on redesigned screens, mark each as NEEDS_REVIEW in `docs/i18n/REVIEW_OM.csv`;
- keys not yet translated fall back to English so no screen breaks; the remaining Oromo translation is listed in `TODO_NEXT.md` (BLOCKED: needs native review, not fabricated silently);
- `ethiopicFont` keeps the Ethiopic family only for `am` (Oromo is Latin script).

## D4 — Partner strip replaces the marquee
`PartnerTicker` (JS-driven marquee on LoginScreen only) is replaced by `PartnerStrip` in the same file (`src/components/PartnerTicker.tsx`) with `PartnerStrip` as the primary export and `PartnerTicker` kept as an alias export so existing imports do not break. Presentation only; feed logic stays in `src/services/partners.ts` (extended, backwards compatible).

## D5 — Test stub extensions are deliberate
The RN unit stub says any missing host component should fail loudly and be added on purpose. New components need `Animated`, `Image`, `AppState`, `Keyboard`, `useWindowDimensions` — they are added to `scripts/test/stubs/react-native.mjs` with controllable handles, plus new tests.

## D6 — School QR payload
Current `qrPayload.ts` only accepts student card UUIDs. A school QR carries a school code/address. Decision: add `parseSchoolQrPayload()` in the same pure module (formats: `OMEGA`, `https://omega.zenova.et`, `zenova://school/OMEGA`, `https://host/?school=OMEGA`) with unit tests; the first screen's scanner resolves the code through the existing `resolveSchool()` path.

## D7 — Partner strip placement and visibility source of truth
`canShowPartnerStrip({screen, roleName, keyboardVisible, showToStudents, hiddenUntil})` in `src/services/partners.ts` is the single rule: school-select/login/home only; never keyboard, MFA, update-required, staff login, staff dashboard or portals (payment, fee, receipt, QR scanner all live inside portals); `STUDENT` on Home only when the feed flag `show_to_students === true` (strict boolean, default false, cached in kv `zenova.partners.showToStudents`). Poster/screen rendering is a plain `<PartnerStrip items visible label />` outside the ScrollView/FlatList, pinned at the bottom inside the screen's centred 480-pt frame.

## D8 — Partner strip internals
RN `Animated` opacity cross-fade (250 ms out + 500 ms in = `motion.fade`), 8000 ms cadence (`PARTNER_ROTATE_MS`), timer cleared on pause (pressIn), background (AppState), sheet open, keyboard open and unmount. Under `useReducedMotion()` there is no timer; dots are `role="tab"` and step the list. Hide-for-today stores `Date.now() + 24 h` under kv `zenova.partners.hiddenUntil`; expired or malformed timestamps never hide. "Visit website" needs a second explicit confirm ("You are leaving ZENOVA") and calls `Linking.openURL` only for `https://` URLs; the sheet never opens a link by itself. Strip layout compacted after the first screenshot review (smaller monogram 28, dots 16-pt targets with 14-pt hit slop, hide target 36 + hit slop) so partner names fit at 360 pt.

## D9 — Login and Home redesigns
`LoginScreen` keeps every behaviour (email/employee toggle, password show/hide, MFA routing, `onChangeSchool`) and now uses the UI kit + `LanguageSwitch` in the top bar + `PartnerStrip` (screen `login`) at the bottom. `HomeScreen` keeps the hero/grid hierarchy and the role gates, uses `Card`/`Badge`/buttons/tokens, and shows `PartnerStrip` (screen `home`, role-aware) outside the list. `theme` prop stays in the public props; colours come from `useTheme()` roles.

## D10 — Control Center partners API
`GET /api/v1/public/partners` now returns `{partners: [{name, tagline?, description?, logo?, url?, sort_order}], show_to_students}` — only active, in-schedule partners, ordered by `sort_order` (stable), max 20, per-IP rate limit 120/5 min, legacy bare-list file still read, corrupt file → empty feed. Management (owner/admin + sales team only, `team_permissions.can_manage_partners`) lives on `/api/v1/partners` (`GET`, `PUT` whole document incl. `show_to_students`, `POST`, `PATCH /{index}`, `DELETE /{index}`), validates strictly (name ≤ 80, tagline ≤ 120, description ≤ 400, https-only logo/url, ISO dates with end > start, ≤ 20 partners), writes atomically (tmp + `os.replace`) and audits every write (`partners.update|create|update_entry|delete`, actor email, ip). No new table: `app/partners.json` stays the store (now the `{partners, show_to_students}` document; legacy lists are read as `show_to_students=false`). `PERM_PARTNERS_MANAGE` is added to `ALL_PERMISSIONS` but not to any `TEAMS[...]` set, so the existing "one permission per team" matrix test stays valid.

## D11 — Screenshots: BEFORE from a base worktree, AFTER from a fresh server
The dev server started at base (port 24123) kept serving the cached base bundle after the files changed. BEFORE screenshots were therefore taken from a detached worktree at `f1e70d8` (base mobile-app code) on port 24125; AFTER screenshots from a newly started server (port 24127) in the redesign worktree. AFTER uses one-shot language switching through the visible `አማ | EN | OM` tabs (aria-labels `አማርኛ`/`English`/`Afaan Oromoo`).

## D12 — Merge `capy/final-2026-12-30` into the redesign branch (2026-12-30)
The capy line (184 commits after `ba462ec`) brings Tigrinya (`ti`) across frontend, Control Center and the mobile i18n dictionary, plus the full base `om` dictionary (all 285 keys), the `ti` language plumbing (`Language = "en" | "am" | "om" | "ti"`, `ethiopicFont` for `am`+`ti`) and docs. It was merged into `mobile-ui/freebuff-2026-12-29` instead of cherry-picking, so the app ships both the redesign and the new language in one line.
Conflict resolution:
- `mobile-app/src/i18n/index.tsx`: took the capy dictionary (full `om`, partial `ti`, `t` falls back to `en`) and inserted the 22 keys added by the redesign (`findSchoolHelper` … `partnerSheetHint`) into `en`, `am`, `om` and `ti` (Tigrinya rows are NEEDS_REVIEW in `docs/i18n/REVIEW_TI.csv`).
- `LoginScreen.tsx`, `SecurityScreen.tsx`: kept the redesigned versions; the language switch is the shared `LanguageSwitch` (now 4 options: አማ | EN | OM | ትግ) and Security uses it instead of a local radio row.
- `ethiopicFont.ts`: took the capy version (`ti` also gets the Ethiopic family).
- `docs/i18n/REVIEW_AM.csv`, `REVIEW_OM.csv`: kept both row sets (ours first, then capy's).
- `LanguageSwitch.tsx`: added `{ value: "ti", label: "ትግ", accessibilityLabel: "ትግርኛ" }`.

## D13 — ZENOVA's own announcement bar at the bottom (2026-12-30)
A quiet ZENOVA announcement above the partner strip, separate from partner ads:
- Control Center `remote_config.json` gains `announcement: {enabled, text: {en, am, om, ti}}`; `GET /api/v1/public/config` returns it sanitized (`enabled` only when real boolean `true`, each text trimmed and capped at 280 chars, unknown keys/url/html dropped, default off with empty text). No new endpoint: the file stays the store, like `message`/maintenance today.
- Mobile `services/config.ts`: `AnnouncementConfig`, `normalizeAnnouncement()`, `pickAnnouncement(config, language)` (language line, English fallback, `null` when off/empty), `fallbackConfig()`.
- `components/AnnouncementBar.tsx`: reads the remote config itself (or the `announcement` test prop), shows `ZENOVA` badge + one line (2 lines max) + hide control (`Hide for today`), no motion, no link, hides while the keyboard is open, hides for 24 h via kv `zenova.announcement.hiddenUntil`; `visible` uses the same gate as the partner strip (`canShowPartnerStrip`) so it appears on school-select, login and home (parents/teachers/staff; students only when `show_to_students`), never on MFA/password/QR/payment/receipt/licence screens.
- Default `remote_config.json` ships `enabled: false` with empty text — nothing renders until the ZENOVA team writes a line and turns it on.
