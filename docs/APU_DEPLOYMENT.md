# APU Deployment

> **Status:** DOCUMENTATION/ARCHITECTURE PHASE — what exists, and the gaps to close before production.

## 1. WHAT exists today (verified)

| Piece | Status |
|---|---|
| Expo app (`mobile-app/`) | Implemented — boot → school → login → MFA → home |
| `expo export` bundle | Verified (599 modules) |
| Debug APK (arm64-v8a) | Built |
| Release APK self-contained build | Done |
| School ERP cloud (VPS) | `deploy.sh school` — verified on Ubuntu VM dry-run |
| Control Center (APU directory + branding) | `deploy/docker-compose.cc.yml` — verified locally |
| License server | Live at Render.com, E2E verified |

## 2. Environment variables (current)

| Env var | Used for | Default in repo |
|---|---|---|
| `EXPO_PUBLIC_CONTROL_CENTER_URL` | school resolve + remote config + directory | empty — set via EAS secret / CI env at build: `eas secret:create --name EXPO_PUBLIC_CONTROL_CENTER_URL --value https://<cc-host>` (EAS inlines `EXPO_PUBLIC_*` at bundle time) or a `mobile-app/.env` for local `expo export`/`run:android` |
| `EXPO_PUBLIC_APP_VERSION` | minimum-version gate | set in `mobile-app/app.json` |

## 3. Build & install pipeline

1. `cd mobile-app && npm ci`
2. `npx expo export` (web/bundle check) or `eas build -p android --profile release` (cloud APK/AAB)
3. `npx cap sync android && cd android && ./gradlew assembleRelease` (self-contained APK, requires Android SDK locally)
4. Distribute APK/AAB (Play Store / internal).

## 4. Runtime configuration (desired — document only)

Per-school endpoint + branding should be **runtime data**, not build-time constants. The app already gets them from `resolve`. What remains is making the resolved data fully effective:

- `branding.logo_url`, colors → theme (already implemented via `themeFromBranding`).
- `features` → role grids already gate menu items.
- APU features should map to the same feature flags the web frontend uses (`/api/v1/config/features`).

## 5. Release management (future)

- Semantic Versioning (MAJOR.MINOR.PATCH) mirrored from `docs/CHANGELOG.md`.
- `minimum_version` in the Control Center remote config forces app updates (already read at boot).
- Signed builds (Play App Signing) — not yet configured.

## 6. Known gaps to close

1. `EXPO_PUBLIC_CONTROL_CENTER_URL` empty at build is now **OK (R5 closed)** — the app supports a **runtime override**: School Select → Advanced settings → Control Center URL (persisted in SecureStore, applied at boot, takes precedence over the build-time value). EAS secret / CI env (`eas secret:create --name EXPO_PUBLIC_CONTROL_CENTER_URL --value ...`) remains available for pre-configured builds.
2. Push notification delivery is implemented (FCM relay + WS, see `APU_NOTIFICATIONS.md`) — still requires per-school `FCM_PROJECT_ID`/`FCM_CREDENTIALS_JSON` on the backend and a built APK (push is a no-op in Expo Go/dev).
3. Automatic OTA updates / EAS Update — not configured.
4. Test distribution (TestFlight for iOS, internal track) — not configured.
5. Self-signed LAN certificate trust policy — unresolved (see `APU_NETWORK_ARCHITECTURE.md`).
