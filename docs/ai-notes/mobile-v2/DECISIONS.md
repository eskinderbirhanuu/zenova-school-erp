# ZENOVA Mobile v2.0 — decisions

One line each: what was decided, why, and what it costs.

## D-001 — Base branch for v2

**Decided:** cut `mobile-v2/capy-2027-01-01` from `capy/role-dashboards-2026-12-31`
(`f69fd97`), which descends from `capy/mobile-pro-2026-12-31`.
**Why:** the brief's first choice `integration/capy-mobile-*` does not exist on the
remote, and this branch already contains the newest mobile code (mobile-pro plus
the role-dashboard pass: director portal, ID card, report cards, chat, behaviour).
**Cost:** none; nothing from another tool's branch was touched.

## D-002 — Version 2.0.0

**Decided:** `app.json` version → `2.0.0`, Android `versionCode` → `3`,
`package.json` → `2.0.0`, `APP_VERSION` in `src/config/app.ts` → `2.0.0`.
**Why:** the brief requires 2.0.0 and the store refuses a reused versionCode.
**Cost:** the Control Center remote config must keep `minimum_version` at or below
1.0.0 until the owner decides to force the upgrade — recorded in `RUN_IN_EXPO.md`.

## D-003 — No new dependencies for the foundation

**Decided:** build the remaining v2 UI with the libraries already in
`package.json` (expo, react-native, expo-camera, expo-secure-store, expo-notifications,
react-native-svg, react-native-qrcode-svg, async-storage).
**Why:** every extra native module is another Expo Go incompatibility and another
store review surface; the design language can be met with the existing tokens.
**Cost:** gradients are approximated with layered views rather than
`expo-linear-gradient`; revisit only if the Pay card needs a true gradient.

## D-004 — Push notifications in a one-app-many-schools world

**Decided:** the device registers its push token with its **school server**; the
school server is expected to send through a ZENOVA-controlled relay (Control
Center or Expo push service) with a school-scoped credential. The app never holds
a Firebase key and never needs a per-school `google-services.json`.
**Why:** a single store app has exactly one Firebase project; per-school service
files cannot work.
**Cost:** until the relay exists the app works without push (in-app inbox +
pull-to-refresh) and the gap is listed in `BACKEND_GAPS.md`.

## D-005 — Room service windows are server rules

**Decided:** the 08:00–10:00 attendance window, licence validity and role
permissions are enforced server-side only; the app shows the server's answer.
**Why:** the brief forbids weakening enforcement; a client clock is untrusted.
**Cost:** a teacher working offline sees "queued" until the server accepts it.

## D-006 — How the native app receives its access token

**Decided:** the mobile client sends `X-Zenova-Client: native` on
`/auth/login`, `/auth/mfa/login` and `/auth/refresh`, and the backend answers with
the same `access_token`/`refresh_token` **in the JSON body**. Browser callers
keep the HttpOnly-cookie contract unchanged (`access_token: null` in the body).

**Why:** the school backend moved to HttpOnly cookies so page scripts can never
read a session token, but React Native only exposes `Set-Cookie` inconsistently
across versions and platforms. Reading the cookie worked on some devices and
failed silently ("Login did not return an access token") on others — including the
Expo web preview. Declaring the client type keeps the web hardening intact and
gives the app a contract that does not depend on header parsing.

**Cost:** one extra request header and a helper in `backend/app/api/v1/endpoints/auth.py`
(`_wants_body_tokens`). Covered by `backend/tests/test_native_login_tokens.py`
(3 tests) and `mobile-app/src/services/authNative.test.ts` (3 tests).

**Also recorded:** `GET /student-portal/dashboard` and `/student-portal/finance`
return `wallet_balance: null` when the student has no wallet row — the app now
renders "—" instead of crashing (`formatMoney` accepts null).
