# APU Implementation Status

**Last updated:** 2026-10-12 (implementation pass — QR scanner, offline policy,
theming, tests, Android readiness)
**Scope:** `mobile-app/` (single app, three roles: TEACHER / PARENT / STUDENT)
**Method:** source inspection + backend route/schema inspection + executed checks
(type checks, unit tests, Metro bundle, API-level E2E against a deployed stack,
Android release build).

Status vocabulary: `WORKING` · `PARTIALLY WORKING` · `MISSING` · `BROKEN` ·
`BLOCKED BY BACKEND` · `BLOCKED BY EXTERNAL CREDENTIAL` · `UNVERIFIED`.
A `WORKING` row means the behaviour was executed in this pass or is covered by a
test that was run here; anything designed-but-not-executed is `PARTIALLY WORKING`
or `UNVERIFIED`.

Companion docs: [`APU_QR_SCANNER.md`](APU_QR_SCANNER.md),
[`APU_OFFLINE_TESTING.md`](APU_OFFLINE_TESTING.md),
[`APU_RELEASE_CHECKLIST.md`](APU_RELEASE_CHECKLIST.md).

---

## 1. Stack and configuration

| Item | Value | Evidence |
|---|---|---|
| Expo SDK | 57.0.16 | `mobile-app/package.json` |
| React Native | 0.86.2 | `mobile-app/package.json` |
| React | 19.2.3 | `mobile-app/package.json` |
| TypeScript | ~6.0.3, `strict: true` | `mobile-app/tsconfig.json` |
| Navigation | No router library — a `Stage` state machine in `App.tsx` | `mobile-app/App.tsx` |
| Storage | `expo-secure-store` (+ AsyncStorage fallback via `kv.ts`) | `mobile-app/src/services/kv.ts` |
| Unit tests | Node's built-in runner (`node --test`), tests type-checked separately | `package.json` scripts, `tsconfig.tests.json` |
| Fonts | Bundled Noto Sans Ethiopic (Regular/SemiBold/Bold, OFL) via `expo-font` | `mobile-app/assets/fonts/`, `src/theme/useAppFonts.ts` |
| Android | `android/` prebuilt; release signing configured; package `com.zenova.apu` | `mobile-app/android/` |

---

## 2. Status table

| Feature | Current implementation | Evidence | Status | Required action |
|---|---|---|---|---|
| School resolution + branding | `resolve.ts` → Control Center `/api/v1/public/schools/resolve`; branding → `themeFromBranding` with WCAG contrast guard | `src/services/resolve.ts`, `src/theme/colors.ts` | WORKING | None |
| Login / refresh / session restore | Bearer token, 401→refresh→replay, `validateSession` on boot | `src/services/auth.ts`, `src/services/api.ts` | WORKING | None |
| CSRF | Double-submit: `GET /auth/csrf-token` → `X-CSRF-Token` + matching `Cookie` on every non-GET | `src/services/api.ts` | WORKING | None |
| MFA | `MFAScreen` incl. bootstrap setup → confirm → backup codes; `/auth/mfa/login` | `src/screens/MFAScreen.tsx`, `src/services/auth.ts` | WORKING (E2E 13/13) | None |
| Role routing | Role from `GET /auth/me`; `roleRouting.ts` gates portals; unsupported (staff) roles get an explicit, non-empty explainer screen with only announcements/messages/security | `src/services/roleRouting.ts`, `src/screens/HomeScreen.tsx` | WORKING | None |
| Tenant isolation (client) | Session snapshot binds `schoolUrl`; cache/queue keys scoped by school+user; generation counter invalidates in-flight writes | `src/services/storage.ts` | WORKING | None |
| Parent experience (cloud) | `ParentPortal`: children, invoices, receipts, wallet, payments | `src/screens/ParentPortal.tsx` | WORKING (E2E 27/27) | None |
| Student experience (cloud) | `StudentPortal`: dashboard, assignments, exams, finance, documents | `src/screens/StudentPortal.tsx` | WORKING (E2E 27/27) | None |
| Teacher experience | `TeacherPortal`: subjects, roster, timetable, attendance, fix-a-mark, marksheet, scanner | `src/screens/TeacherPortal.tsx` | WORKING (E2E teacher 17/17) | None |
| Announcements / messages | Both screens; unread dots, mark-read, tabs | `src/screens/AnnouncementsScreen.tsx`, `NotificationsScreen.tsx` | WORKING | None |
| **QR card scanner (camera)** | Real `expo-camera` scanner: permission states incl. permanently-denied → Open settings, torch, scan frame, rescan guard, verified-only marking, wrong-school rejection | `src/screens/QrScanScreen.tsx`, `src/services/qr.ts`, `src/services/qrPayload.ts` | WORKING (code + unit tests + API path); **device scan BLOCKED** | Test on a device — see `APU_QR_SCANNER.md` §6 |
| **Offline attendance queue** | Durable, user-scoped, idempotency-keyed, serialized; bounded exponential backoff (5 s → 15 min cap); permanent vs transient classification | `src/services/queue.ts`, `src/services/queueBackoff.ts` | WORKING (unit + API E2E 5/5); **airplane-mode device run BLOCKED** | Run `APU_OFFLINE_TESTING.md` §6 on a device |
| **Connectivity indicator** | Connection row shows School server (local) / Cloud / Offline, 60 s re-probe + on-demand + after transport failures | `src/services/connection.ts`, `src/services/connectionMode.ts`, `TeacherPortal.tsx` | WORKING (classification unit-tested) | None |
| LAN (local server) teacher mode | `pickBaseUrl`/`probeLocalEndpoint` + per-school stored override, **evaluated at boot**; the app now shows which endpoint is active | `App.tsx`, `src/services/resolve.ts` | PARTIALLY WORKING | Mid-session endpoint re-binding needs a backend/session change (session identity is the school URL) — documented in `APU_GAPS_AND_DEPENDENCIES.md` |
| Push notifications (FCM) | Token register/unregister on sign-in/sign-out/school switch; flag-gated by `/config/features` | `src/services/push.ts` | PARTIALLY WORKING | Needs FCM server credentials + a device build to verify delivery |
| Notification deep links | Pure resolver + response listener; deep links respect role portals | `src/services/deepLink.ts`, `App.tsx` | WORKING | None |
| **Light/dark themes** | `userInterfaceStyle: "automatic"`; `AppThemeProvider` + `useColorScheme()`; themed stylesheets via `createThemedStyles`; OS scheme change re-renders/remounts the tree | `src/theme/theme.tsx`, `src/theme/darkPaletteMap.ts`, `app.json` | WORKING (mapping unit-tested, bundled) | Visual pass on a real device |
| **Design tokens** | Semantic palette (`ThemePalette`: card, cardText, cardMuted, cardBorder, inputBg, inputBorder, placeholder, onGradient, chipOnGradient, divider, danger…) shared by all screens | `src/theme/theme.tsx` | WORKING | Extend with spacing/radius scales as screens are touched |
| **Ethiopic font** | Noto Sans Ethiopic (3 static weights) bundled and applied **only when Amharic is selected**, with weight→instance mapping and monospace preserved | `src/theme/ethiopicFont.ts`, `src/theme/useAppFonts.ts` | WORKING (bundled in export, unit-tested) | Amharic layout check on a device |
| Amharic UI strings | Full `am` dictionary typed against `en` | `src/i18n/index.tsx` | WORKING | None |
| **Language persistence + switching** | Selected language persisted in secure storage and switchable from Settings (Security screen), not only the login screen | `src/i18n/index.tsx`, `src/screens/SecurityScreen.tsx` | WORKING | None |
| Locale-aware dates/amounts | `Intl`/`toLocaleString` defaults; ETB handled in billing copy | `ParentPortal.tsx` | PARTIALLY WORKING | Format per selected language (Ethiopian calendar only with a tested library — never mislabel) |
| Ethiopian calendar | Not implemented, not falsely labelled | — | MISSING (deferred) | Only with a tested conversion library |
| Low-bandwidth behaviour | `useCachedResource` + freshness badge; single-flight session writes; bundle is 2.6 MB Hermes + 1.1 MB fonts | `src/hooks/useCachedResource.ts`, `expo export` | PARTIALLY WORKING | Add list pagination where lists can grow |
| **Unit tests** | 64 tests: backoff policy, dark-scheme mapping, Ethiopic typography, QR payload parsing, role routing, branding/contrast | `npm test` | WORKING (64/64) | Keep extending with each change |
| API/integration E2E | Node suites against a deployed stack, runnable inside the containers | `mobile-app/scripts/e2e/*`, `npm run test:e2e:container` | WORKING (portals 27/27, mfa 13/13, teacher 17/17, attendance 2/2) | Keep as the integration gate |
| Real-device camera test | No device/emulator available here | — | BLOCKED | Documented in `APU_QR_SCANNER.md` §6 |
| Android package id | `com.zenova.apu` (was the Expo default placeholder) | `app.json`, `android/app/build.gradle` | WORKING | The previously built APK still carries the old id → rebuild + one uninstall on a device that had the old package |
| Versioning for Play | `versionName 1.0.0`, `versionCode 1` declared | `app.json` | WORKING | Bump `versionCode` on every upload |
| Permission minimisation | Only `INTERNET`/`CAMERA`/`VIBRATE` in the main manifest; camera feature optional; `RECORD_AUDIO` disabled; `SYSTEM_ALERT_WINDOW` removed | `android/app/src/main/AndroidManifest.xml`, `npx expo config --type introspect` | WORKING | Re-verify the merged manifest of every built APK |
| EAS project binding | `eas.json` has no `projectId` | `eas.json` | BLOCKED BY EXTERNAL CREDENTIAL | Add `projectId` (or keep using local Gradle builds) |
| Privacy policy / Data safety | Not in the repository; the data inventory is written up | `APU_RELEASE_CHECKLIST.md` §4–5 | MISSING (Play Console work) | Publish a policy, fill the form |
| Account deletion path | Accounts are admin-provisioned; no in-app creation, no in-app deletion request | — | PARTIAL (policy position documented) | State the process in the listing |

---

## 3. Backend dependencies / gaps

1. **`GET /qr/{uuid}` is unauthenticated and not school-scoped.** Knowledge of the uuid
   yields `reference_type` + the internal `reference_id` (rate-limited 60/min). The
   scanner compensates by resolving the reference through the school-scoped
   `GET /students/{id}` and reporting `wrong_school` on 404, but a scoped/authenticated
   response would be safer and cheaper. *Not changed here — backend change.*
2. **No offline QR verification contract.** The card token is AES-GCM under a server key
   the app does not hold, so offline scans cannot be verified on-device. Queued marks
   are therefore *pending*, never claimed as verified.
3. **Attendance has no scan endpoint.** Scanning maps onto the existing
   `POST /attendance/bulk` (idempotency-keyed) rather than a new route.
4. **Session identity is the school URL.** `getSessionSnapshot(baseUrl)` requires the
   request URL to equal the stored school URL, which is what enforces tenant isolation
   — and also means a mid-session switch between a school's LAN and cloud endpoints
   would invalidate the session (and fork the queue's storage key). Changing this needs
   an explicit alias/transport split in the backend contract and the session model;
   the app shows the active endpoint meanwhile.

---

## 4. Verification performed in this pass

| Check | Command | Result |
|---|---|---|
| Unit tests | `cd mobile-app && npm test` | **PASS** — 64/64 |
| App type check | `npx tsc --noEmit -p tsconfig.json` | **PASS** — 0 errors |
| Test type check | `npx tsc --noEmit -p tsconfig.tests.json` | **PASS** — 0 errors |
| Android bundle | `npx expo export --platform android` | **PASS** — 1027 modules, 3 font assets, 2.6 MB Hermes bundle |
| Merged Android config | `npx expo config --type introspect` | **PASS** — package `com.zenova.apu`, permissions `[CAMERA]`, `userInterfaceStyle: automatic` |
| API E2E (deployed stack, in containers) | `npm run test:e2e:container` | **PASS** — portals 27/27, mfa 13/13, teacher 17/17, attendance 2/2 (exit 0) |
| Attendance write path (create + idempotent replay + duplicate + foreign student) | `bash deploy/e2e-verify.sh --suite attendance --open-attendance-window` | **PASS** — 5/5, backend restored and healthy afterwards |
| Release APK rebuild (after the final source change) | `cd mobile-app/android && ./gradlew assembleRelease` | **PASS** — `BUILD SUCCESSFUL in 5m 14s`, 102,436,318 bytes; badging: `com.zenova.apu`, targetSdk 36, permissions `INTERNET`/`CAMERA`/`VIBRATE` only, storage perms removed, no `SYSTEM_ALERT_WINDOW`; 3 Ethiopic fonts and the Hermes bundle inside the APK; signed `CN=ZENOVA` (SHA-256 `789eab35…`) |
| Real-device camera / offline replay / push delivery | — | **BLOCKED** — no device, no FCM credentials in this environment |
| Google Play submission | — | **BLOCKED** — requires Play Console access + store assets |

---

## 5. Honest limitations

- No Android device or emulator here: camera scanning, airplane-mode replay, Amharic
  rendering on-device, dark-mode rendering and push delivery are **not** runtime-verified.
  They are `BLOCKED`/`PARTIALLY WORKING`, never `PASS`.
- Google Play requirements change over time; the checklist lists what must be
  re-verified at submission time rather than asserting compliance.
- `ai-review/ZENOVA_UI_UX_AUDIT.md` and `ai-review/ZENOVA_DESIGN_SYSTEM.md` referenced by
  the brief **do not exist** in this repository (`ai-review/` is absent); the work aligns
  with the in-repo tokens (`src/theme/`) and `docs/DESIGN.md`.
- The theming layer translates an explicit colour table (surfaces, borders, text). A new
  screen that invents its own colours will look unchanged in dark mode until its literals
  are added to `src/theme/darkPaletteMap.ts` — that table is the single place to extend.
