# APU Android / Google Play Release Checklist

Everything below is checked against the current source and build configuration.
Status vocabulary: `PASS` (verified here) · `PARTIAL` · `FAIL` · `BLOCKED`
(external dependency) · `NOT TESTED` · `ACTION` (something a human must do).

> Google Play policy text changes over time. Re-verify against the official
> [Play Console requirements](https://support.google.com/googleplay/android-developer/answer/9859152)
> and the [Data safety form](https://support.google.com/googleplay/android-developer/answer/10787469)
> before each submission; items that cannot be verified from the repository are
> marked `NOT TESTED` rather than assumed.

## 1. Identity and versioning

| Item | Value / evidence | Status |
|---|---|---|
| App name | `ZENOVA` (`app.json`) | PASS |
| Package id | `com.zenova.apu` (`app.json` + `android/app/build.gradle` `applicationId`) | PASS |
| `versionName` / `versionCode` | `1.0.0` / `1` | PASS |
| Version bump policy | `versionCode` must increase per upload; `eas.json` uses `appVersionSource: local`, so bump both fields in `app.json` before an EAS build | ACTION |
| Gradle `namespace` | still `com.anonymous.zenova` (internal R class package; the APK id is `com.zenova.apu`). Harmless for Play, but `npx expo prebuild -p android` would align it | PARTIAL |
| Target/compile SDK | `compileSdk 36`, `targetSdkVersion 36` — confirmed twice: `aapt2 dump badging` on the freshly built APK, and the Gradle configuration summary in the build log (also NDK 27.1.12297006, Kotlin 2.1.20). Levels come from the Expo SDK 57 `expo-root-project` plugin; `app.json` does not override them | PASS |
| Min SDK | From Expo SDK 57 defaults (Android 7.0+); check the Play listing copy matches | PARTIAL |
| Gradle/JDK toolchain | Gradle 9.3.1 wrapper, Java from the local Android Studio JDK; release builds also run Android's `lintVital` gate (passed) | PASS |

## 2. Permissions (minimisation)

Declared in `mobile-app/android/app/src/main/AndroidManifest.xml` and confirmed by
`npx expo config --type introspect` (`android.permissions = ["android.permission.CAMERA"]`):

| Permission | Why | Status |
|---|---|---|
| `INTERNET` | Backend + Control Center connectivity | PASS (required) |
| `CAMERA` | QR card scanning only | PASS (required) |
| `VIBRATE` | Scan feedback | PASS (optional, low risk) |
| `<uses-feature android.hardware.camera required="false">` | Keep the app installable on camera-less devices | PASS |
| `RECORD_AUDIO` | **Deliberately absent** — `expo-camera` plugin sets `recordAudioAndroid: false` and the app never records audio/video | PASS |
| `SYSTEM_ALERT_WINDOW` | **Removed** from the main manifest (it was only ever needed by the dev client; Play flags it) and verified absent from the built APK's merged manifest | PASS |
| `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` | Declared by libraries for API ≤ 32; removed from the merged manifest with `tools:node="remove"` since the app never reads or writes files. Verified absent in built badging | PASS |
| Storage / contacts / location / SMS / call log / background camera | Not declared anywhere | PASS |

Permissions contributed by libraries that remain (all justified by real features):
`POST_NOTIFICATIONS` (push), `ACCESS_NETWORK_STATE`, `WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED`,
`USE_BIOMETRIC`/`USE_FINGERPRINT`, Firebase install-referrer + shortcut-badge permissions
(via `expo-notifications` → Firebase Messaging). Review the merged manifest of each
built APK — the pre-cleanup APK carried `SYSTEM_ALERT_WINDOW` and no `CAMERA`, which is
exactly the kind of drift this check catches.

## 3. Build and signing

| Item | Detail | Status |
|---|---|---|
| Release signing config | `android/app/build.gradle` reads `android/key.properties` (aliases `zenova-release`), with a debug-keystore fallback so a fresh clone still builds | PASS |
| Keystore | `android/app/release.keystore`, RSA 2048, validity 10000 days; `key.properties` + `*.keystore` are gitignored | PASS |
| Signer verification | `apksigner verify --print-certs` → `CN=ZENOVA`, SHA-256 `789eab35…` | PASS |
| Keystore backup | Copy kept outside the repo (`%USERPROFILE%\Documents\zenova-android-backup\`); **Play requires the same key for every update** | ACTION |
| Dev/staging/prod separation | `eas.json` has `development` / `preview` / `release` profiles | PASS |
| EAS project binding | `eas.json` has **no `projectId`** | BLOCKED — required for any EAS build |
| Local build (used here) | `cd mobile-app/android && ./gradlew assembleRelease` | see §7 |
| No secrets in the binary | Only `EXPO_PUBLIC_*` / runtime config (`controlCenterUrl()`); no backend secrets or service-account keys are bundled; FCM credentials stay server-side | PASS |
| No dev endpoints in production | Endpoints come from school resolution + runtime config; the dev API default is only used when nothing is configured | PARTIAL (documented) |

## 4. Store compliance checklist

| Requirement | Position | Status |
|---|---|---|
| Accurate permission declarations | See §2 | PASS |
| Data safety form | Must declare: student/parent account identifiers, names, attendance, grades and fee/payment references read from the school server; push token; nothing sold, no ads, no third-party analytics SDK present. Encryption in transit (HTTPS); user can request deletion via the school admin | ACTION (form is filled in Play Console, not in this repo) |
| Privacy policy URL | Not present in this repository | ACTION — publish one and link it in the listing |
| Account deletion | Accounts are **admin-provisioned** by the school (no in-app sign-up), so Play's "account deletion" requirement is met by the school's process. An in-app deletion request is not implemented | ACTION — state the process in the listing/privacy policy |
| Target API level | 36 (§1) | PASS |
| Only reviewed features declared | No test payment success, debug menus, or fake data | PASS |
| Reviewer access | Reviewers cannot resolve a real school. Provide a demo School ID + credentials in the listing notes | ACTION |
| Content rating / category | Education | ACTION (Play Console) |
| App icon / feature graphic / screenshots | Adaptive icon assets exist (`assets/android-icon-*`); store graphics are not in the repo | ACTION |
| Push notifications | Feature-gated by `FEATURE_PUSH`; works without server credentials (registered lazily, no crash) | PASS |
| Play App Signing | Not enrolled; the local keystore is used | ACTION |

## 5. What the app actually collects (for the Data safety form)

- **Account identifiers**: email + role from the school backend; tokens stored with
  `expo-secure-store` (never in plain storage).
- **Student data read by role**: names, class/section, attendance, marks, fee/invoice
  references — read-only views of records the role is authorised for. Nothing is
  written back except teacher attendance.
- **Push token**: registered only when `FEATURE_PUSH` is enabled; unregistered on sign
  out and on school switch.
- **No** analytics SDK, **no** advertising id usage, **no** location, **no** contacts,
  **no** camera frames (QR decode only), **no** uploaded media.
- Sensitive values (grades, medical, payment details) are never placed in push payloads
  — notifications carry a type/reference only.

## 6. Verification commands

```bash
cd mobile-app
npm test                                   # unit tests (node:test)
npm run typecheck                          # app sources
npm run typecheck:tests                    # test sources (Node types)
npx expo export --platform android         # bundle + asset check
npx expo config --type introspect          # merged android config/permissions
android/gradlew -p android assembleRelease # signed release APK
"$LOCALAPPDATA/Android/Sdk/build-tools/36.0.0/aapt2" dump badging \
  android/app/build/outputs/apk/release/app-release.apk | head -20
```

Integration (against a deployed stack):

```bash
npm run test:e2e:container                 # portals/mfa/teacher/attendance suites
bash ../deploy/e2e-verify.sh --suite attendance --open-attendance-window
```

## 7. Build results

| Artifact | Result |
|---|---|
| Unit tests | PASS — 64/64 (`npm test`) |
| Type checks (app + tests) | PASS — 0 errors each |
| Metro bundle (Android) | PASS — 1027 modules, 3 bundled font assets, Hermes bundle 2.6 MB |
| Release APK (previous, 2026-08-26, **stale**) | 77,451,526 bytes, signed `CN=ZENOVA`; badging showed package `com.anonymous.zenova`, `SYSTEM_ALERT_WINDOW` present, **no** `CAMERA` — i.e. built before the QR scanner, the permission cleanup and the package rename |
| Release APK (current source, 2026-10-12) | **PASS** — `./gradlew assembleRelease` → `BUILD SUCCESSFUL in 5m 14s`; artifact `android/app/build/outputs/apk/release/app-release.apk` (102,436,318 bytes), rebuilt after the final source change so the artifact matches the tree |
| Built-manifest verification | **PASS** — `aapt2 dump badging`: `package=com.zenova.apu versionCode=1 versionName=1.0.0`, `targetSdkVersion=36`, permissions exactly `INTERNET`, `CAMERA`, `VIBRATE` (+ library push/notification ones); `READ/WRITE_EXTERNAL_STORAGE` removed via `tools:node="remove"`; **no** `SYSTEM_ALERT_WINDOW`; `uses-feature android.hardware.camera required=false` |
| Signature | **PASS** — `apksigner verify --print-certs`: `CN=ZENOVA, OU=Mobile, O=ZENOVA, C=ET`, SHA-256 `789eab35d482d95c0420c70d31fbd35c360f13db105cd49c6e38c2a677920882` (same key as the previous build, so it updates in place) |
| Release lint | **PASS** — the build ran `lintVitalAnalyzeRelease`/`optimizeReleaseResources` without failing |
| Artifact contents | **PASS** — `unzip -l` shows the three Noto Sans Ethiopic files (`res/09.ttf` 375,172 B, `res/SH.ttf` 374,200 B, `res/tY.ttf` 376,804 B — Bold/SemiBold/Regular), the Hermes bundle `assets/index.android.bundle` (2,151,600 B) and the CameraX native libraries, so the QR scanner and Amharic typography are genuinely in the shipped binary rather than only in the source tree |

> Two facts worth keeping: (1) the stale artifact is why this checklist verifies the
> *built* manifest rather than the source manifest — a QR scanner whose permission is
> missing from the shipped APK would fail on the device while every test stayed green;
> (2) this is a **universal APK** (all ABIs, 102 MB) which is fine for direct install,
> but a Play upload should be an **AAB** so Play splits per-ABI/per-density and the
> download stays small (`eas.json` → `release` profile already sets `buildType:
> app-bundle`).

## 8. Remaining blockers and next steps

1. `eas.json` needs a `projectId` (+ `eas login`) if EAS builds are wanted; local Gradle
   builds work today.
2. Play Console work: privacy policy URL, data safety form, account-deletion statement,
   store graphics, reviewer credentials for a demo school.
3. Keystore backup confirmed off-machine before publishing; losing it ends update
   capability (unless Play App Signing is enrolled).
4. Re-verify target API level at each Play submission — Google raises the floor roughly
   annually, and this app inherits its SDK levels from the Expo SDK (currently 57).
5. Device-level checks that remain unverified here: camera permission dialogs, QR
   scanning, push notification delivery (needs FCM credentials), and dark-mode rendering
   on a real device.
