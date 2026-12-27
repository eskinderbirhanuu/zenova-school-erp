# MOBILE_APP_TEST (Task 4) — what was measured

Base: `capy/portals-i18n-2026-12-27`, `mobile-app/`.

| step | result | evidence |
|------|--------|----------|
| `npx tsc --noEmit` before any change | **FAIL** — 16 `TS2305 no exported member` errors (`space`, `radius`, `type`, `elevation`, `motion`, `palette`, `MIN_TOUCH_TARGET`, `HIT_SLOP`, `MAX_FONT_SCALE`, colour helpers…) | the merged `src/theme/tokens.ts` lost the whole mobile token API when the arena line replaced the file |
| fix | restored the mobile API next to the web-parity blocks (`light`/`dark`/`glass`) — commit "fix(mobile): restore the token API" | `npx tsc --noEmit` → clean |
| `npm test` (node test runner) | **438 passed, 0 failed** (36 s) | run after the fix |
| Expo/Metro bundle (`expo export`) | **NOT RUN** in this pass | needs the Expo toolchain download; `node_modules` was symlinked from the existing checkout |
| Device/emulator flows (launch, school select, login per role, forced password change, attendance/grades/fees/messages, ID card/QR, offline, logout, token expiry) | **BLOCKED** — no emulator or device here; the task rules also forbid claiming anything not run | — |
| Languages en/am/om on screen + Ethiopic font | **BLOCKED** (no device run); code side: `src/i18n/index.tsx` exists, `om` is **not** present yet | `grep -r "om" src/i18n` |

## Honest summary
The unit-level health of the mobile app is good after the token fix (438 tests,
typecheck clean). Nothing about the real device experience (screens, offline,
licence-blocked message) was verified here — that needs an emulator or a phone.
