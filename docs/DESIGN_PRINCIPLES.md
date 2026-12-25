# ZENOVA Design Principles

The non-negotiable rules every ZENOVA screen follows. Detailed mechanics live in
`docs/DESIGN_SYSTEM.md`; this file is the "why" — the principles the system is
built on and every change is judged against.

## 1. Token-first, never hard-coded

Every visual value (color, radius, blur, spacing of decorative layers) is a
semantic CSS variable (`--background`, `--card`, `--muted-foreground`, …) defined
per theme in `globals.css` and consumed via Tailwind semantic utilities
(`bg-background`, `text-muted-foreground`). Components never contain raw hex/rgb
values or hard-coded font/spacing for themed surfaces.

> Why: adding or fixing a theme must be a data change (one CSS block + one
> registry entry), never a component hunt. A hard-coded `#fff` in one component
> is a guaranteed broken screen in Carbon.

## 2. Data is sacred — surfaces stay solid

Tables, forms, money figures (ETB), receipts, grade grids, report cards and ID
cards always render on **opaque** surfaces with WCAG AA contrast — in every
theme, including the Glass family.

> Why: a teacher mid-registration or a finance officer reviewing a payment
> cannot afford decorative legibility experiments. Beauty lives in the page
> background and chrome (sidebar/topbar); data lives on solid ground.

## 3. Default is boring — themes are opt-in

`auto` (device light/dark) is the default for every user. Glass and preset
themes apply only after an explicit choice, persisted per user, applied before
first paint (no flash).

> Why: first-run experience must look professional to a director evaluating the
> product; personalization is a delight, not a hurdle.

## 4. Accessibility is a floor, not a goal

- WCAG AA contrast in every shipped theme for text and essential icons.
- Keyboard-first paths for high-volume work (grade entry: Enter/↑/↓; focus
  visible; skip decoration entirely).
- Touch targets ≥ 44px on parent/student-facing controls.
- `prefers-reduced-motion`, `prefers-reduced-transparency` and the manual
  "reduce effects" switch all degrade to solid, static surfaces.
- Screen-reader semantics: decorative icons `aria-hidden`, status via
  `role="status"`/badges, labels on every input.

> Why: Ethiopian schools run on bright projectors, old panels, and shared
> devices — the fallback isn't an edge case, it's Tuesday.

## 5. Offline-first typography

Font stacks include locally available Ethiopic fallbacks
(`Noto Sans Ethiopic`, `Abyssinica SIL`) with **no network fetch**. No Google
Fonts, no CDN.

> Why: the school LAN has no reliable internet; a font that 404s is a font that
> doesn't exist. Amharic labels must render identically offline.

## 6. Every state exists

Every page handles loading, empty, error and success explicitly — skeleton or
spinner, EmptyState with next-action, destructive toast on failure. No silent
blank sections.

> Why: a blank panel reads as "broken" and triggers support calls; an
> EmptyState with a button reads as "start here".

## 7. Additive evolution

UI changes never remove a working feature, button, or flow. Redesigns re-home
features; they don't delete them. Backend/auth/RBAC behavior is untouched by
presentation work (UI phase = presentation only).

> Why: trust. A registrar who loses their bulk-import button to a "refresh"
> stops trusting updates.

## 8. Print and PDF are light, always

Receipts, report cards and ID cards print plain regardless of theme — ink-safe,
no glass, no dark backgrounds.

## 9. Roles see their own world

Lane shells (`RouteGroupShell`) + role accents + role dashboards: each role's
nav contains only their world, with a consistent layout skeleton across roles
(same KPICard/PageHeader/EmptyState primitives) so training one role teaches
the layout of all.

## 10. Money is ETB, tabular, unambiguous

All money renders through `formatCurrency` (Br, Ethiopian birr) with
`tabular-nums` so columns align. No `$` literals anywhere.

---

Shipped themes at time of writing: `auto`, `light`, `dark`, `high-contrast`,
`frosted` (glass), `paper`, `graphite`, `carbon`, `slate` — see
`docs/DESIGN_SYSTEM.md` for the token mechanics and the `/design` gallery page
for live examples.
