# ZENOVA mobile UI rules (merged checklist)

Contradictions resolved: the project token system (`src/theme/tokens.ts`, `theme.tsx`) wins over skill example values; no new dependencies (no Reanimated, Gesture Handler, `@expo/ui`, `expo-router`, safe-area-context) — RN `Animated` + `useNativeDriver` and `useReducedMotion()` for motion; `TapPressable` (never raw `Pressable`/`TouchableOpacity`); `createThemedStyles` + role colours from `useTheme()` (never raw hex or `fontSize` literals); i18n for every user-facing string (`en`/`am`/`om`). Rule IDs are used in the per-screen PASS/FAIL review.

## Visual design & hierarchy (V)
- V1 One primary action per screen; secondary actions quieter and clearly second.
- V2 Strong hierarchy: headline → helper line → main card → secondary options → footer actions.
- V3 Subject-grounded, deliberate layout as in the reference (calm brand blue, generous whitespace, no decoration without meaning).
- V4 No emoji as icons; no gradients as decoration; no nested cards; hairline separators instead of boxes inside boxes.
- V5 Brand present: logo mark + wordmark (text mark when no asset), never plain tiny text alone.
- V6 Layout anchored: content fills the screen; footer/strip reachable and not leaving a large dead zone.

## Spacing & type (S)
- S1 4/8-pt rhythm using `space` tokens only; no off-scale numbers.
- S2 Type from the `type` scale; no `fontSize` literals; Amharic line-height respected.
- S3 Inputs 56pt high; primary/secondary buttons ≥ 52pt high.
- S4 Screen content max-width ~480 centred on tablet (768+).
- S5 Long text wraps or truncates deliberately (`numberOfLines`); no clipped Ethiopic glyphs.

## Colour & contrast (C)
- C1 Role colours from `useTheme()`; no raw colour literals in screens/components.
- C2 Text contrast ≥ 4.5:1, large text/icons ≥ 3:1, in light AND dark.
- C3 Disabled primary button stays readable (≥ 4.5:1), not just 55% opacity.
- C4 Placeholders meet readable contrast (≥ 4.5:1 is the goal; never dim faint grey).
- C5 Status colours only for status; accent is the single brand accent.

## Touch & gestures (T)
- T1 Every tappable ≥ 44pt (target 48pt); ≥ 8pt gap between adjacent targets; `hitSlop` when the visual is smaller.
- T2 Visible pressed state on every control; no hover-only affordance; no swipe-only action.
- T3 Primary actions sit in the thumb zone (bottom half) or are full-width after the field.
- T4 Language switch and small controls get full-size tap areas (segmented control segments ≥ 40pt with vertical padding).

## Forms & keyboard (K)
- K1 Correct `keyboardType`, `autoComplete`, `returnKeyType`, `autoCapitalize`.
- K2 `KeyboardAvoidingView` right for iOS/Android; focused field and primary button stay visible.
- K3 Errors inline under the field, preserved input on error; `role="alert"`.
- K4 `keyboardShouldPersistTaps="handled"` on scrollable forms/search.
- K5 Every TextInput has `accessibilityLabel`; visible label associated.

## Motion (M)
- M1 Reduced motion: `useReducedMotion()`; when on, no auto-rotation, no entrance motion.
- M2 Animate `opacity`/`transform` only; `useNativeDriver: true`.
- M3 Press feedback 100–150ms; cross-fade 400–600ms; no looping marquee.
- M4 No entrance animation on routine screens; no JS-driver loops; stop timers when backgrounded/unmounted.

## Lists & performance (L)
- L1 Long lists use `FlatList`; rows memoised; no inline style objects in rows where measurable.
- L2 No `ScrollView` + `.map()` for lists that can grow.
- L3 Partner strip outside any ScrollView; one partner at a time; timer cleaned up.

## Navigation (N)
- N1 Pre-login screens expose a language switch (segmented control, top-right).
- N2 Technical options live under "Advanced" (bottom sheet), not on the main path.
- N3 Keep existing props/handlers contracts (`onSelect`, `onSelectResolved`, `onStaffSignIn`, `onOpenPortal`, ...).
- N4 Mobile sheet: overlay + bottom card, grab handle, backdrop press closes, accessible label.

## Accessibility (A)
- A1 `accessibilityLabel` + `accessibilityRole` on every tappable; `accessibilityState` on selectable controls.
- A2 Icon buttons have labels; reading order matches visual order.
- A3 Text scales to `MAX_FONT_SCALE` (1.3) without clipping; rows grow via padding/minHeight.
- A4 Errors/loading announced; `accessibilityRole="header"` on screen headings; tabular-nums for numbers.
- A5 Partner strip is labelled as partners (disclosure), readable by screen reader, never disguised.

## States (E)
- E1 Loading: spinner/skeleton with text; not full-screen blink between states.
- E2 Empty: helpful message + next step.
- E3 Error: plain words + retry, under the field or in context.
- E4 Offline: banner + cached content; partner strip works offline from cache.
- E5 Licence-blocked (`schoolLock`) message styled clearly; noisy/optional UI hidden on lock.

## Copy & i18n (W)
- W1 Plain parent words; verb + object buttons; no jargon on the main path ("Resolve school" → "Continue").
- W2 Every string through `t()`, keys in `en`, `am`, `om`; unsure `am`/`om` marked NEEDS_REVIEW in `docs/i18n/REVIEW_*.csv`; never leave English in `am`/`om`.
- W3 Loading copy ends with `…`; typographic ellipsis in copy.

## Testing & verification (Q)
- Q1 `npx tsc --noEmit` clean; `npm test` all green; `node scripts/audit-design.mjs --strict` zero gated findings.
- Q2 New components have render tests; new behaviour (strip rotation, pause, reduced motion, hide-for-today expiry, student rule, malformed feed, https-only links) has tests.
- Q3 Before/after screenshots at 360×740, 390×844, 768×1024; dark+light; am/en/om.
- Q4 No behaviour regression: resolve by ID, search, manual URL, local address, QR, school lock, login, MFA, logout.
- Q5 Report only what was run; BLOCKED items stated exactly.
