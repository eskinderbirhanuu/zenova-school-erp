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
RN `Animated` opacity cross-fade (250 ms out + 500 ms in = `motion.fade`), 8000 ms cadence (`PARTNER_ROTATE_MS`), timer cleared on pause (pressIn), background (AppState), sheet open, keyboard open and unmount. Under `useReducedMotion()` there is no timer; dots are `role="tab"` and step the list. (Motion and tile layout were superseded on 2026-12-30 by D16 — the strip is now a right-to-left logo marquee; the placement rule D7 and the hide/sheet/confirm/URL rules are unchanged.) Hide-for-today stores `Date.now() + 24 h` under kv `zenova.partners.hiddenUntil`; expired or malformed timestamps never hide. "Visit website" needs a second explicit confirm ("You are leaving ZENOVA") and calls `Linking.openURL` only for `https://` URLs; the sheet never opens a link by itself. Strip layout compacted after the first screenshot review (smaller monogram 28, dots 16-pt targets with 14-pt hit slop, hide target 36 + hit slop) so partner names fit at 360 pt.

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

## D14 — Licence authority is on Cloudflare; merge licence-remote line + verification (2026-12-30)
- Merged `integration/capy-licence-2026-12-30` (`licence-remote/particle1-2026-12-28` merged into `capy/final-2026-12-30`) into this branch as `9dccf52` — clean, no conflicts, no `mobile-app` file changed. It brings `cloudflare/licence-worker/` (Worker `zenova-licence-api` at `https://zenova-licence-api.zenova-licence.workers.dev`, D1 `zenova-licence`), heartbeat over `ZENOVA_AUTHORITY_URLS` (`backend/app/services/heartbeat_service.py`), `authority_url`/`checked_at` in the licence status, CC team pages + key reveal, and the licence-remote docs.
- Licence location: Worker routes `/api/v1/license/ping` (public), `/api/v1/license/school-verify` (HMAC-SHA256 `timestamp|server_id|canonical body` with HEARTBEAT_SECRET = the school's `SYNC_SECRET`), `/api/v1/heartbeat` (v3 signature), `/api/v1/licence-sync` (`X-Sync-Secret`). D1 is fed by the 5-minute sync timer on machine U.
- How the apps reach it: the mobile app NEVER calls the Worker directly (the HMAC secret must stay server-side). It reads licence state from Control Center `POST /api/v1/public/schools/resolve` (`locked`, `license_status`, `lock_message`, `features`) — that comes from the CC licence table, the same table U syncs to D1. The school backend calls the Worker for verify/heartbeat when `ZENOVA_AUTHORITY_URLS` lists the Worker first (already set in the schools' `.env` on U/S per `docs/ai-notes/licence-remote/DEPLOY_REPORT.md`).
- Checks (2026-12-30): live ping 200 via curl and via the app's `ping_license_authority()` (`True`); unsigned school-verify 401, unsigned heartbeat rejected, unsigned licence-sync 401; the school client `verify_license_remote()` against a local server using the Worker's exact `_hmac_ok` returns the full licence body (`valid`, `plan`, `valid_until`, `max_users`, `features`, `school_code`, `school_name`); local `tmp/school*` / `u-deploy` secrets give 401 at the live Worker (they are stale test copies; the live secret exists only on U/S); plain Python urllib gets Cloudflare error 1010 (banned user agent) while the app's httpx client works. Backend authority/heartbeat tests 53 passed; CC resolve/lock tests 15 + fleet 19 passed; mobile `schoolLock`/`resolve` tests 19 passed.
- Gap left in git: no env template in the repo names the Worker host — `school-erp/.env.example` still points at the `.zenova.test` names and `backend/.env.example` at `superadmin.free.nf`; the Worker cut-over exists only in the schools' `.env` on U/S. Recorded in `TODO_NEXT.md`.

## D15 — Language switch is one compact pill + sheet (2026-12-30)
The side-by-side `አማ | EN | OM | ትግ` tabs took top-bar width and changed the language on a stray tap next to another tab. Replaced inside `src/components/ui/language-switch.tsx` (same export name, same props `{style}`, `LANGUAGE_OPTIONS` kept):
- the trigger is one small pill (globe icon + the current short code `አማ`/`EN`/`OM`/`ትግ`), `minHeight: control.segment`, radius pill, `useTheme()` surface/border/text roles, `accessibilityLabel={t("languageSetting")}`, hint = current endonym. It takes no horizontal space from screen content.
- tapping it opens the shared `BottomSheet` titled `t("languageSetting")` with the four endonym rows (`አማርኛ`, `English`, `Afaan Oromoo`, `ትግርኛ`), `role="radio"`, `selected` on the active one, each row 48 pt high; picking a row calls `setLanguage` and closes the sheet.
- the language changes ONLY on that tap/selection — no hover, focus, scroll or timeout path exists.
- Navigation/Layout rules unchanged: one source of truth (`I18nProvider`), persisted as before.
- Tests updated: `ui-kit.test.tsx`, `AnnouncementBar.test.tsx`, `LoginScreen.test.tsx`, `SchoolSelectScreen.test.tsx` open the pill then pick the language; the trigger's label is `Language`/`ቋንቋ`/`Afaan` (not `English`).

## D16 — Partner strip is a slow right-to-left logo marquee (2026-12-30)
Owner's promise: only the sponsoring partners' logos move, right to left, at the bottom, quiet. `PartnerStrip` in `src/components/PartnerTicker.tsx` (alias `PartnerTicker` kept):
- layout: the 56-pt strip stays pinned at the bottom, "Partners" label box on the left, `⋯` hide control on the right. Between them a `viewport` (`overflow: hidden`, `testID="partner-marquee"`) holds an `Animated.View` track with the primary set of tiles (`testID="partner-marquee-set"`) followed by an identical visual repeat that is `accessibilityElementsHidden` / `importantForAccessibility="no-hide-descendants"` and `pointerEvents="none"` so screen readers never hear duplicates.
- tile: when the partner has an https `logo`, the tile shows the logo image only (`Image`, 52x26, contain; on error falls back to monogram); otherwise monogram (26 pt) + partner name. Tapping a tile opens the existing partner sheet (paused while pressed, details, https-only "Visit website" with the "You are leaving ZENOVA" confirm, "Hide for today").
- motion: single `Animated.loop(Animated.timing(translateX, {toValue: -loopWidth, duration: PARTNER_ROTATE_MS, easing: Easing.linear, useNativeDriver: true}))`; `PARTNER_ROTATE_MS = 26000` (one full pass per 26 s — slow and calm); loop width measured from the primary set's `onLayout`. Stops (loop stopped and not restarted) while touched (`onPressIn/Out`), while the sheet is open, keyboard open, app in background.
- reduced motion: no scrolling at all; one partner is shown statically with monogram/logo + name + tagline and the existing dots (`role="tab"`, 16-pt targets with hit slop) step through the list. `PARTNER_FADE_MS` stays exported for compatibility.
- visibility rule is unchanged (D7): school-select, login, home for PARENT/TEACHER/staff; STUDENT only when CC `show_to_students` is true; never on MFA, password change, QR scanner, payment/fee/receipt, keyboard open, licence-blocked/update-required, staff login/dashboard or any portal.
- RN test stub gained `Easing` (linear) and `globalThis.__zenovaRnTest.animationLog` (`timing-start` with `toValue`/`duration`, `timing-stop`, `loop-start`, `loop-stop`); `PartnerTicker.test.tsx` rewritten for the marquee (10 tests).

## D17 — Portal bodies on the design kit (2026-12-30)
`ParentPortal.tsx`, `StudentPortal.tsx`, `TeacherPortal.tsx` bodies were the last legacy-styled screens inside the new `PortalScreen` chrome. They now use `useTheme()` roles + tokens + UI kit only; no behaviour, API contract, queue/offline, session or partner-strip rule changed:
- `PortalScreen.tsx` gained shared building blocks: `PortalTabs<T>` (horizontally scrollable `FlatList` of pill tabs — five tabs with long Amharic/Oromo labels never squeeze or wrap; `role="tab"`, `selected`), `StatTile` (value on top, quiet label below, `ui.sunken`), `DetailRow` (label left, value right, optional `strong`), `EmptyNote` (quiet inline empty line). `SectionCard` titles use the `micro` caption token.
- Parent portal: child card = name + class/relationship meta + three `StatTile`s (attendance %, grades count, outstanding) + up to three fee rows + one primary "Pay now"; invoices view = two summary tiles + per-invoice card (student, balance, status, Pay now); receipts view = card per receipt with amount/method/date; pay form = two `TextField`s + inline error/success + primary button with stable `accessibilityLabel` while busy.
- Student portal: header card with name/id, three `StatTile`s (attendance, present, absent) and wallet row; schedule/grades/upcoming-assignments cards; assignments and exams cards; finance = header card (wallet, Billed/Paid/Outstanding tiles), invoice cards with status `Badge` + line `DetailRow`s + balance + due date, payment history rows; documents cards. Same five pills as tabs.
- Teacher portal: connection row (`useTheme()` danger/warning/success dot, pill, "Recheck connection" action), queued-sync banner (`ui.warningSurface`/`ui.warning`), `PortalTabs`, subject/section pickers as pill chips, subject/roster/timetable cards, attendance mode chips + Primary "Save attendance" (label stays `saveAttendance` while busy), fix-marks cards, marksheet rows. Every existing test copy string kept; `PortalScreen`'s `theme` prop is now optional (colours come from `useTheme()`).
- Partner strip stays ABSENT on every portal view.
- Checks: `npx tsc --noEmit` 0, `npx tsc -p tsconfig.tests.json --noEmit` 0, `node scripts/audit-design.mjs --strict` 0 findings (13/13 rules at 0, incl. the `unvirtualised-list` advisory cleared by using `FlatList` for tabs), mobile suite **490 pass / 0 fail**; portal tests 35/35.

## D18 — Fixes found while walking every page in a real browser (2026-12-30)
The Expo web walkthrough (mock Control Center/school + pass-through to the live School ERP) surfaced four presentation/runtime defects; all fixed without touching API contracts, auth, token storage, push logic or the partner-strip rule:
- `mobile-app/App.tsx`: the notification-response effect cleanup called `unsub()`, but `expo-notifications` returns an `EventSubscription` (`{ remove() }`); leaving Home for any portal threw `unsub is not a function` in cleanup and unmounted the app. The subscription's `remove()` is now called (function form still accepted). Same listener, same logic.
- `TeacherPortal` / `PartnerStrip` polish: `PortalTabs` uses `FlatList` (clears the `unvirtualised-list` advisory); Pay screen no longer repeats the title "Pay now" inside the card; partner label box `maxWidth` raised 64 → 80 so Amharic `አጋሮቻችን` no longer breaks mid-word at 390 pt.
- `SecurityScreen`: `LanguageSwitch` in the language card is `alignSelf: "flex-start"` so the compact pill stays compact instead of stretching across the card.
- `StaffDashboardScreen`: metric card labels were passing raw templates (`"{count} schools"`); they are now formatted with `formatCount(...)` so the cards show `schools`, `active licenses`, `online now` under the numbers.
