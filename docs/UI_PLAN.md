# ZENOVA UI/UX Plan (order of work)

Baseline: backend suite 612 passed / 2 pre-existing; frontend `tsc --noEmit` clean, `next build`
green after this phase.

## Phase A — audit (code-level; screenshots BLOCKED without a display)
Findings from reading the frontend this session:
- No theme engine existed (no `data-theme`, no next-themes; `.dark` CSS present but unreachable) —
  fixed this phase (see docs/DESIGN_SYSTEM.md).
- Shared components existed but were underused by the registrar NFC/QR pages (raw `<h1>`, raw status
  text, plain empty `<p>`) — fixed this phase.
- Legacy contract leftovers: `useGenerateQr` still sent the old `{entity_type, entity_id}` shape
  (caught by `tsc` as a type error against `qrService.generate`) — fixed to
  `{reference_type, reference_id}` (backend contract, matches the NFC/QR phase).
- Fonts had no Ethiopic fallback — fixed (Noto Sans Ethiopic / Abyssinica SIL, offline-safe).

## Done (this phase, additive only)
1. Theme engine + registry + persistence + no-flash init script.
2. Themes: Auto (default) / Light / Dark / High contrast / Frosted / **Paper / Graphite / Carbon /
   Slate** (+ Reduce-effects fallback); 8 vitest unit tests for the engine.
3. `ThemeToggle` on every role shell topbar **and the login page**; reserved announcements strip on
   login (disabled by default). `AppearanceSettings` gallery in Admin → Settings.
4. Registrar NFC + QR pages polished with design-system components.
5. **ETB money fix**: 8 finance/cafeteria pages showed `$` — now shared `formatCurrency` (Br) +
   `tabular-nums`.
6. Parent Payment Center: theme-aware StatusBadge + sticky mobile "Pay now" bar (amount due).
7. Teacher grade entry: Enter/↑/↓ keyboard navigation; attendance: theme-aware status colors.
8. `tsc --noEmit` clean, `npm run build` green (230 pages), vitest 29/29.

## Next (in order, per the UI/UX prompt)
1. **Screens by role** (keep every working button working): Login (school list + theme toggle +
   reserved announcements strip) → Director (few KPIs → trends → approvals queue) → Finance
   (balance cards, status chips, tabular figures, one primary action) → Parent (mobile-first, child
   switcher, sticky Pay) → Teacher (today's classes, fast attendance, grade grid) → Registrar
   (wizard, import error report, ID preview) → Student → Admin → Control Center.
2. Component-library gaps: date picker (Gregorian + Ethiopian calendar where relevant), file
   uploader with progress, unsaved-changes warning, `/design` dev-only gallery page.
3. More presets (one token block each): Paper, Graphite, Carbon, Slate; Liquid/Smoked/Acrylic glass.
4. WebGL/Three.js landing background → lite default behind `FEATURE_*`/prefers-reduced-motion.
5. Playwright evidence matrix: role × page × theme × (1440/390) into `docs/ui/after/…`, axe per
   theme, theme-persistence + default-theme regression (pixel compare) — run where a browser can.
