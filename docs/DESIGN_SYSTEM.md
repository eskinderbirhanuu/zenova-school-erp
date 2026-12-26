# ZENOVA Design System (v1 — token-first theme engine)

Implements the user's UI/UX brief (ZENOVA_UIUX_THEMES_PROMPT, ZENOVA_GLASS_THEMES_PROMPT) in an
additive, non-breaking way: **default stays plain**, every theme is only tokens, no component
rewrites.

## Core rules

1. **Default = Auto.** Anyone who never opens Appearance settings sees a clean Light/Dark that
   follows the device. No glass, no gradients by default.
2. **Tokens only.** All visual values are semantic CSS variables (HSL triplets) in
   `frontend/src/app/globals.css` and consumed through Tailwind's `@theme` mapping
   (`bg-background`, `text-muted-foreground`, `border-border`, …). Components never hard-code
   colors. Adding a theme = one `[data-theme="…"]` CSS block + one entry in
   `frontend/src/lib/themes.ts` — nothing else.
3. **Data surfaces stay solid.** Tables, forms, money figures, receipts and grade grids always
   render on opaque surfaces with WCAG AA contrast, in every theme. Decoration lives only in the
   page background and chrome (sidebar/topbar) via the existing `.glass` utility.
4. **Blur sparingly.** `backdrop-filter` only on the few large chrome layers (`.glass` on the app
   header). Never per row, never nested.
5. **Fallbacks.** `html.reduce-effects` (manual switch in Appearance) and
   `@media (prefers-reduced-transparency: reduce)` both force solid surfaces and zero blur.
   `prefers-reduced-motion` already kills animations globally.
6. **Print always light.** Print stylesheets stay plain regardless of theme (receipts, ID cards).
7. **Ethiopic typography.** Font stacks include `Noto Sans Ethiopic` / `Abyssinica SIL` fallbacks
   (no network fetch — works offline, the school LAN has no reliable internet).

## Themes shipped

| id | kind | notes |
|---|---|---|
| `auto` | system | default; resolves to light/dark with the device |
| `light` | light | clean default |
| `dark` | dark | true dark surfaces, accent tuned |
| `high-contrast` | light-based | max readability (bright classrooms, accessibility) |
| `frosted` | glass | translucent chrome over a calm gradient; `--card` alpha tokens make surfaces translucent; data areas stay solid |
| `paper` | light | warm off-white, low-glare reading |
| `graphite` | dark | calm neutral dark for long sessions |
| `carbon` | dark | deep neutral dark + confident accent (dashboards/CC) |
| `slate` | light | cool blue-grey, solid professional |

Dark variant of Frosted is handled by `.dark[data-theme="frosted"]`, reached by picking Frosted while
the device is dark **and** theme = auto? No — Frosted is a standalone choice; its dark tokens apply
when `.dark` is set. To keep Auto the only "follows device" theme, Frosted uses its light tokens by
default and its dark tokens via `html.dark[data-theme="frosted"]` (system-dark + Frosted = dark
Frosted through the auto resolver only if a future `frosted-dark` entry is added — documented gap,
not a blocker).

## How application works

- `frontend/src/app/layout.tsx` inlines a tiny script that reads `localStorage["zenova-theme"]`
  and sets `data-theme` + the `.dark` class **before first paint** (no flash of the wrong theme).
  Wrapped in try/catch: blocked storage falls back to Auto.
- `ThemeProvider` (`frontend/src/services/theme-context.tsx`) mirrors that state, listens to
  `(prefers-color-scheme: dark)` changes while theme = auto, and exposes `useTheme()`
  (`theme`, `resolvedTheme`, `setTheme`, `reduceEffects`, `setReduceEffects`).
- Storage keys: `zenova-theme`, `zenova-reduce-effects`. localStorage-only by design — no backend
  change, no migration (per the parallel-lane boundaries).

## UI surfaces

- **Quick toggle** (`ThemeToggle`, auto → light → dark): topbar of the shared role layout
  (`role-layout.tsx`) — every role gets it.
- **Full picker** (`AppearanceSettings`): gallery of preview cards generated from the *real*
  tokens (mini app layout, not hand-drawn images) + All/Light/Dark filter chips + Reduce-effects
  switch. Mounted in Admin → System Settings ("Appearance" card) and on the dev-only
  `/design` gallery; drop it into any other settings/profile page the same way.
- **Dev gallery**: `/design` (no nav entry) renders every component — buttons, status chips, KPI
  cards, forms with Ethiopic text, empty/loading/skeleton, tabs — for per-theme visual checks and
  the Playwright screenshot matrix.
- **KPI icon colors are dark-mode aware centrally**: `KPICard` upgrades any `text-<c>-600` to
  `text-<c>-600 dark:text-<c>-400`, so all 29 call sites pass AA on dark surfaces without page
  edits. KPI values always use `tabular-nums` (money alignment).

## UX polish applied this phase

- Login page: theme quick toggle (top-right) + reserved announcements strip markup (disabled by
  default, per the brief).
- Parent → Payment Center: theme-aware `StatusBadge` (was hard-coded light-only badge colors),
  tabular money figures, **sticky mobile "Pay now" bar** showing the amount due (conversion-first
  rule; hidden on desktop, hidden when nothing is due).
- Teacher → grade entry: **Enter/↑/↓ keyboard navigation** across the score grid with
  auto-select + `inputMode="decimal"` (fast mark entry on tablets).
- Teacher → attendance marking: theme-aware status colors (AA in light **and** dark).
- **ETB money fix**: 8 finance/cafeteria pages rendered `$` — now the shared `formatCurrency`
  (Br, ETB default) + `tabular-nums` alignment.
- Registrar NFC page: `PageHeader` + description, `StatusBadge` on card status, `EmptyState`
  (loading/empty variants) for Recent Assignments.
- Registrar QR page: `PageHeader`, `EmptyState` before first generation.
- Shared: theme toggle on every role shell and the login page.
- Dark presets (`graphite`, `carbon`) also toggle the `.dark` class so legacy `dark:` utilities
  stay consistent everywhere.

## How to add a theme (checklist)

1. Add a `[data-theme="<id>"]` block in `globals.css` (tokens; optional `.dark[data-theme]` block
   and body background). Use HSL triplet format `H S% L%` (add `/ alpha` only for glass tokens).
2. Add one entry to `THEMES` in `src/lib/themes.ts` (+ icon in `appearance-settings.tsx`).
3. Screenshot the app in the new theme (desktop 1440 + phone 390) and check contrast of dense data
   areas before merging.

## Known gaps / next steps (docs/UI_PLAN.md)

- Playwright before/after screenshot matrix per role × page × theme — needs the app running with
  seeded data in a browser-capable environment (BLOCKED in this sandbox: no display); the engine is
  built so those screenshots verify rather than change behavior.
- Remaining presets from the brief (Paper/Graphite/Carbon/Slate, Liquid/Smoked/Acrylic glass) = one
  token block each; add on demand.
- Migrate the WebGL/Three.js background to a lite default behind a flag (ARCH_UPDATES §6) —
  separate, performance-focused pass.
- Command palette exists (`⌘K` in the shell); appearance entry can be added later.

## Approved design tokens (S1–S13 port, stage 1)

- **Web:** `frontend/src/styles/zenova-tokens.css` holds the approved token set (brand, ink, surface,
  canvas, line, status, type, space, radius, elevation, motion, chrome heights). It is imported from
  `globals.css`, and the colour subset is mapped into Tailwind as utilities (`bg-surface`,
  `text-ink-700`, `border-line`, `bg-danger-bg`, …).
- **Mobile:** `mobile-app/src/theme/tokens.ts` has the same names and values. The test
  `frontend/src/test/design-tokens.test.ts` fails if the two drift apart.
- **Where the design files disagreed,** the latest set (S7–S13) wins. Those values pass WCAG AA on the
  text pairs checked. The existing HSL tokens are unchanged.
- **Dark:** applies under `.dark`, `[data-theme="dark"]`, `graphite` and `carbon`.
- **Glass = the `frosted` theme.** Its tokens change only the canvas and the translucent surface. It is
  behind the build flag `NEXT_PUBLIC_ZENOVA_GLASS=1` (default off). With the flag off, Glass is hidden
  from the picker, a stored Glass choice falls back to Auto, and the no-flash script does the same.
- **Shared components added** (presentation only): `Drawer`, `Stepper`, `Timeline`, `QRBlock`,
  `DigitalCard`, exported from `components/ui`. Their tests are in `src/test/shared-components.test.tsx`.
- Report and status: `docs/UI_PORT_REPORT_AM.md`.
