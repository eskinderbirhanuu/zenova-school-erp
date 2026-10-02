# ZENOVA Design System — Reference

The single source of truth is `frontend/src/app/globals.css` (Tailwind v4 `@theme` + CSS custom properties). This document explains how to use it. **Never hard-code hex values or raw Tailwind palette colors (`gray-500`, `red-600`, …) in components — always use a token.**

## 1. Color tokens

Bare HSL triplets in `:root` / `.dark` / `.org-shell`, consumed two ways:

```tsx
// Tailwind utility (generated from @theme)
<div className="bg-card text-foreground border-border" />

// Chart/recharts/inline values
stroke="hsl(var(--chart-1))"
```

| Token | Use for |
|---|---|
| `background` / `foreground` | Page canvas and primary text |
| `card` / `card-foreground` | Content cards and panels |
| `elevated` / `subtle` | Raised surfaces / tinted strips |
| `popover` | Dropdown/tooltip surfaces |
| `primary` / `primary-foreground` | Brand actions (buttons, active nav) |
| `secondary`, `muted` (+ `-foreground`) | De-emphasized surfaces and text |
| `accent` (+ `-foreground`) | Hover/highlight surfaces |
| `destructive` (+ `-subtle`) | Errors, destructive actions |
| `success` / `warning` / `info` (+ `-subtle`) | Statuses and notices |
| `border` / `border-strong` / `input` / `ring` | Lines, fields, focus |
| `sidebar*` | App sidebar chrome |
| `chart-1…5` | Chart series — **always** these, in order |
| `installer` | Setup-wizard always-dark canvas only |
| `zenova-*` | Marketing/branding accents only — never body text |

Status pattern for callouts: `bg-{role}-subtle border border-{role}/30` with `{role}` text/icon.

## 2. Themes

- **Light** (default, `:root`) — cool off-white canvas, brand blue `--primary: 214 84% 45%` (5.4:1 on white).
- **Dark** (`.dark`) — deep blue-gray; primary lightens to 64% so labels stay AA (6.3:1).
- **Control Center** (`.org-shell`) — violet-primed command-center palette; any subtree gets the whole org identity from one class.

If a `dark:` override feels necessary, the design is wrong — use a token instead. Target: **zero `dark:` prefixes in `app/`** (currently met).

## 3. Typography

- `--font-sans` / `--font-heading`: Inter with `Noto Sans Ethiopic` fallbacks — Amharic renders correctly by default.
- Scale: `display` 28 / `h1` 24 / `h2` 20 / `h3` 17 / `body` 14 (ERP density) / `sm` 13 / `caption` 12 / `micro` 11 (keyboard hints only).
- Content floor is **12px**. Headings use `text-wrap: balance`.

## 4. Spacing & radius

- 4px rhythm: use Tailwind steps (1, 2, 3, 4, 6, 8…) — no 17px/23px oddballs.
- Radius family: `radius-sm 6` → `radius-md 8` → `radius-lg 10` → `radius-xl 14`; `rounded-full` reserved for pills/avatars. Cards default to `rounded-xl`.

## 5. Elevation & motion

- Shadows are border-first and layered, never glow: `shadow-xs → sm → md → lg`. Login/auth cards use `shadow-lg`.
- Durations: fast 120ms (hover/press) · base 180ms (state) · slow 260ms (overlays). Prebuilt classes: `animate-fade-in`, `animate-fade-in-up`, `animate-scale-in`, `animate-slide-in-right`.
- Nothing loops except the skeleton shimmer, which stops under `prefers-reduced-motion` (all transitions are neutralized there too).

## 6. Components (`components/ui/*`)

Button, Input, Select, Card, Badge/StatusBadge, DataTable, Dialog/Sheet, Dropdown, Tabs, Toast, Tooltip, KPI/Metric/StatCard, EmptyState, ErrorState, LoadingState, Skeleton, ConfirmDialog, PageHeader, Pagination, Toolbar, Form/Form-Field, and generic list/detail/form page scaffolds.

House rules:
- Import from `@/components/ui` — do not re-style primitives ad hoc in pages.
- Status colors: `text-success` / `text-destructive` / `text-warning` / `text-info` (never raw `green-600`/`red-600`).
- Numbers, money, table columns: add `.tnum` for tabular alignment.
- Icons: lucide-react only, consistent sizing (`w-4 h-4` inline, `w-[18px] h-[18px]` inputs). **No emoji as UI icons.**
- Empty → invite action; error → say what failed and the retry ("EmptyState", "ErrorState" components handle this).

## 7. Accessibility floor

- `:focus-visible` = 2px `--ring` outline with offset — never remove outlines.
- Visible labels on all inputs (placeholder is never the label).
- Icons with meaning get `aria-label` (e.g., password visibility toggle).
- Reduced motion respected globally via `globals.css`.
- Contrast: primary/foreground pairs are AA-checked in both themes; use `--muted-foreground` (not raw gray) for secondary text.

## 8. Compliance gates (run before merging UI work)

```bash
cd frontend && npx tsc --noEmit          # 0 errors
npm run build                             # succeeds
grep -rEn "#[0-9a-fA-F]{6}\b" src/app | grep -v "app/page.tsx"   # only layout.tsx themeColor
grep -rEn "dark:(bg|text)-[a-z]" src/app                          # 0 results
grep -rEn "(text|bg|border)-(gray|red|green|amber)-[0-9]" src/app # trending to 0 (see audit §5)
```

The marketing landing (`app/page.tsx`) is a deliberate standalone identity and is exempt.
