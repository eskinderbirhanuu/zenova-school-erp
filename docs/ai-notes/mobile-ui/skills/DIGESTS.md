# Skill digests (max 15 lines each)

## expo-native-ui
- Use for platform feel: safe areas, text scaling, touch targets, four data states.
- 44×44pt minimum target (48dp Android); add `hitSlop` instead of growing the visual.
- Text scales with system setting; let rows grow via padding/minHeight; never `allowFontScaling={false}`.
- `contentInsetAdjustmentBehavior="automatic"` / proper insets — no hand-patched `marginTop: 50`.
- Counters use `fontVariant: tabular-nums`; `selectable` on copyable data/errors.
- Every screen with data has loading / error / empty / content states; empty is designed.
- `keyboardShouldPersistTaps="handled"` on scrollable forms/search.
- Conflict: recommends `@expo/ui`, `expo-router`, `Color` API, `boxShadow`; ZENOVA uses tokens + `createThemedStyles` + RN Animated. Project system wins.

## expo-ui
- Native SwiftUI/Compose components for sheets, pickers, switches, lists.
- Conflict: `@expo/ui` is not installed and adding it is a heavy dependency. We use our own token-based components; `BottomSheet` is a view overlay.

## expo-animation
- Gate: 100+ times/day → no animation; tens/day → ≤150ms near-imperceptible; occasional → standard; rare → delight.
- Animate only `transform` and `opacity`; never `height`/`width`/`margin`.
- Press feedback 100–150ms (`scale 0.97` on buttons; list rows highlight instead).
- Reduced motion ships with the animation: no auto-rotation, no entrance motion.
- No staggered `FadeInDown` entrances on routine screens.
- Sheets ~300ms; keep everything under 300ms except platform navigation.
- Conflict: Reanimated/Gesture not installed — use RN `Animated` with `useNativeDriver: true` (opacity/transform), wrapped by `useReducedMotion()`.

## expo-design-system
- If a token system exists, it is the source of truth: extend `src/theme/tokens.ts`, never add a second one.
- Components import tokens; screens import components. No hex literals, font sizes or spacing multiples outside the theme.
- Component contract: variants (primary/secondary/ghost/destructive), sizes, states (pressed/disabled/loading), `style` merged last, explicit a11y (role, label, state).
- Compose with `children`; don't add content props (`leftIcon`, `subtitle`...).
- Promote a view to `src/components/ui/` only when ≥2 screens need it and the API is smaller than the implementation.
- Native-slop tells to avoid: everything's a card, nested cards, wireframe borders, heavy shadows, emoji icons, squish on every row, grand entrances, spinner blink, keyboard blindness, hand-rolled badge lists.
- Tokens win over any skill example value.

## expo-router
- Not applicable: the app has no router (App.tsx stage machine). Only tab/sheet/header ideas were read.

## expo-data-fetching
- Four states: loading, error, empty, content. Empty never shows while the first load is running.
- Refetch failures keep stale content with a non-blocking error + retry.
- Empty is designed: say why and offer the next action.
- Saves preserve work: disable repeat submit, inline error, keep draft, clear only after success.
- Gate on hydration when persisted state decides the first screen.
- Conflict: no TanStack Query in the project; apply the state rules to the existing hooks/services.

## expo-dev-client
- Dev clients/EAS builds are not used. Nothing applied.

## react-native-skills (vercel)
- Lists: virtualise (FlatList), memoise rows, stable callbacks, no inline style objects in items, move expensive work out of rows.
- Animate GPU properties only (transform/opacity); use `useDerivedValue`-style computed values where available.
- `Pressable` over `TouchableOpacity`; `onLayout` not `measure()`.
- React 19: `use()` instead of `useContext`, no `forwardRef`.
- Conflict: FlashList/Reanimated/Gesture Handler/expo-image not installed — keep FlatList + RN Animated + RN Image; no new deps.

## web-design-guidelines (vercel)
- Icon-only buttons need labels; form controls need labels; keyboard access for interactive elements.
- Touch: `touch-action: manipulation`, intentional tap highlight, no hover-only affordances.
- Reduced motion: stop decorative loops under `prefers-reduced-motion`; pause/stop controls for motion >5s alongside content.
- Typography: `…` not `...`; loading states end with `…`; `tabular-nums` for numbers; text wrapping for long content.
- Content handling: anticipate short/average/very long input; designed empty states; no broken UI on empty arrays.
- Applied to RN: accessibilityLabel, accessibilityRole/State, numberOfLines/ellipsize, no layout reads in render.

## composition-patterns
- Don't add boolean props to customise behaviour; use composition and explicit variants.
- Compound components share context; state lives in the provider.
- Children over render props; provider is the only place that knows how state is managed.
- React 19: no `forwardRef`, `use()` instead of `useContext()`.

## react-native-best-practices (callstack)
- Cycle: measure → optimise → re-measure → validate; revert if the metric did not move.
- Do not recommend memoisation/state changes without a measured render problem.
- Long lists: FlatList/FlashList; avoid barrel imports for bundle size; prefer app-bundled chunks.
- Check library versions before suggesting API fixes.
- Conflict: FlashList/agent-device tools not installed; used as review discipline only.

## frontend-design (anthropics)
- Ground the design in the subject and audience; deliberate, opinionated choices about palette, type, layout.
- Type carries personality; set a clear type scale; intentional weights/spacing.
- Structural devices (outline, dividers, labels) must encode information, not decorate.
- Avoid generated-design tells: card kit with the same radius/shadow on everything, gradient washes, tracked-out ALL-CAPS eyebrows, numbered markers without sequence, meta strings with middle dots, `→` appended to links, unnecessary typographic labels.
- Motion sparingly; one orchestrated moment beats scattered effects.
- The brief / reference HTML pins the visual direction — follow it exactly where it speaks.

## webapp-testing (anthropics)
- Use Playwright: recon (screenshot/DOM) → then act with discovered selectors; wait for load first.
- Always close the browser; headless for automation. (This task asks for a headed run for screenshots.)

## verification-before-completion (obra)
- No completion claim without fresh command output: identify, run the full command, read output, count failures, then claim.
- Report exact numbers; never "should pass".
- Regression tests need a red→green cycle.
- Re-read the plan; check every requirement line by line; report gaps.

## systematic-debugging (obra)
- Root cause investigation before any fix: read the error fully, reproduce, check recent changes, instrument boundaries, trace data flow.
- Fix at the source, not the symptom; verify with a test.

## test-driven-development (obra)
- Write the test first, watch it fail, write minimal code to pass, then refactor.
- Delete code written before the test instead of "adapting" it.
