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
