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
1. ~~Component-library gaps~~ → **done**: `/design` dev-only gallery page (buttons, chips, KPI,
   forms with Ethiopic sample, empty/loading/skeleton, tabs) + theme picker on it.
2. Registrar: registration wizard progress, import error report table, ID card preview polish.
3. ~~Director approvals inbox~~ → **done** (pending leave requests with inline approve/reject,
   links to the full queue). ~~Student digital ID card~~ → **done**: new backend
   `GET /students/me` + license-gated self-service `POST /students/me/qr` (reuse-first, tenant-
   scoped, 5 real-SQLite router tests) and the student profile page rewritten onto real data —
   the mock "John Doe" fallback is gone; profile now renders a CR80-style digital ID with the
   student's QR uuid.
4. ~~Finance: reconciliation view~~ → **done**: read-only `GET /finance/reconciliation`
   (invoices vs payments vs journal, mismatch codes with exact differences, 3 real-SQLite tests)
   + `/finance/reconciliation` page (Billing / Payments / Journal-integrity cards, StatusBadge,
   nav entry under Accounting). Registrar import: "Download failed rows" CSV (BOM for Excel,
   proper quoting) + theme-aware result cards.
4. Optional glass presets Liquid/Smoked/Acrylic (one token block each) — demand-driven.
5. WebGL note: the Three.js backgrounds (`components/3d/`) are currently **not mounted on any
   page** (dormant export) — no lite-mode migration needed unless they get wired in later.
6. Playwright evidence matrix: role × page × theme × (1440/390) into `docs/ui/after/…`, axe per
   theme, theme-persistence + default-theme regression (pixel compare) — run where a browser can.
   Point it at `/design` first (fastest full-coverage check).

## Role-by-role audit round (2026-12-25)
- Corporate lane: built real /corporate/audit + /corporate/reports (data-backed); removed
  dead /corporate/settings nav link (page never existed — 404).
- Super-admin Mission Control: all hardcoded numbers replaced with real platform
  aggregation (totals, 12-month revenue/school-growth trends, heartbeat staleness alerts,
  real audit activity table, fee pipeline card). Backend get_super_admin_dashboard extended.
- Full audit table: docs/UI_AUDIT.md. Build 234 pages; 238/238 API calls resolve.

## Docs round (2026-12-25)
- docs/DESIGN_PRINCIPLES.md (10 non-negotiable rules) + docs/UI_QA_REPORT.md
  (gate table: tsc/vitest/build/pytest/API-coverage/nav-integrity all green;
  Playwright matrix root-caused as CDN network-block, run instructions included).
- Playwright "no display" note corrected: headless needs no display; the real
  blocker is the sandbox network allowlist (no browser CDN, no system browser).
