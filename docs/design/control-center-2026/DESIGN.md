# Control Center 2026 — Design System

Source of truth for the rebuilt Control Center UI (v1.3.0). Tokens live in
`control-center/frontend/src/app/globals.css` + `tailwind.config.ts`; live preview at `/design`
(signed in).

## Principles
- **Calm, dense, readable.** One accent colour, hairline borders (`--line`), one radius scale
  (`rounded-control 10px`, `rounded-card 14px`), quiet shadow only on overlays.
- **Light / Dark / System** only (no surface styles, no split themes). Accent presets: Navy (default),
  Gold, Teal — each remaps `--brand-*`; the rest of the palette is fixed.
- **No raw data.** No permission keys, enum identifiers or ISO timestamps are shown. Enums go through
  `t("<prefix>.<value>")`; dates go through `formatDate` / `formatDateTime` / `formatRelative`
  (`format.ts`, UTC, naive server timestamps treated as UTC); empty values render as `—`.
- **Every string translated.** `en`, `am`, `om`, `ti` have identical key sets; `npm run check:i18n`
  fails the build on a missing key, empty value, placeholder mismatch or unknown literal key.
- **Ethiopic type bundled.** `Noto Sans Ethiopic` (`public/fonts/noto-sans-ethiopic.woff2`) loads
  locally with `next/font/local`; `Inter` is also local. No CDN fonts.
- **Accessible by default.** Focus-visible rings on every control, modals trap focus + close on Esc,
  icon-only buttons carry `aria-label`, charts have text summaries/empty states, tables have mobile
  card fallbacks, colour is never the only signal (badges carry text + dot).

## Tokens
| Token | Light | Dark |
|---|---|---|
| `--bg` | `#f5f7fa` | `#0b1220` |
| `--panel` / `--panel2` | `#ffffff` / `#f8fafc` | `#111a2e` / `#16213a` |
| `--ink` / `--muted` / `--subtle` | `#0f172a` / `#475569` / `#64748b` | `#e6edf7` / `#9fb0c9` / `#7d8fa9` |
| `--line` | `#e2e8f0` | `#233149` |
| `--brand-*` | navy `#1e3a8a` family (+ gold/teal presets) | brighter navy family |

Semantic tones (`success`, `warning`, `danger`, `info`, `gold`, `brand`) are exposed as `Badge`,
`Banner` and `StatCard` tones so pages never hard-code colour classes.

## Components (`src/app/components/`)
- `ui.tsx` — Button, Card/CardHeader, PageHeader, Badge, StatCard, EmptyState, ErrorState, skeleton,
  Field/Input/Select/Textarea/Checkbox, Modal (centre + drawer), ConfirmDialog, CopyButton, Tabs,
  Segmented, Avatar, Banner, Pager, DetailRow, `formatApiDetail`.
- `charts.tsx` — ChartCard, TrendArea, GroupedBars, Donut, HBars, EmptyChart (Recharts, CSS-var colours).
- `DataTable.tsx` — search, sort, paging, mobile cards, loading/error/empty states, toolbar.
- `Toast.tsx` — `useToast()` success/error/info.
- `AppShell.tsx` — sidebar (role-aware nav, accent + theme switcher, language, version footer,
  profile menu with "What I can do"), topbar, mobile drawer.
- `LoginScreen.tsx` — one state machine: password → team pick → MFA → recovery → first-login
  (password change, MFA setup with QR, recovery codes).
- `teams/*` — one dashboard per workspace: Finance, Sales, Support, Operations, Developer, Printing,
  Manager, Director (read-only badge), Implementation, CustomerSuccess, Security, Marketing, Hardware.
  `teams/common.tsx` holds `TeamWorkspace` (access guard + header), `ReadOnlyBadge`, money helpers.

## Information architecture
- **Owner**: Overview, Schools, Licences, Customers, Monitoring, Updates, Partners, Teams hub,
  Employees (`/team-accounts`), Settings (incl. audit log), Design.
- **Team member**: own workspace at `/team/<team>`; unknown or unpermitted keys show the access
  guard; `/team/<team>/login` is the team-branded sign-in.
- Version `1.3.0` comes from `NEXT_PUBLIC_CC_VERSION` → `/api/v1/version` and appears in the login
  footer, sidebar footer and changelog card.

## Checks
`npm run typecheck` · `npm run check:i18n` · `npm test` (format, locale parity, registry) ·
`npm run build`. Backend: `pytest` 334 passed.
