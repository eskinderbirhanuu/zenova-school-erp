# ZENOVA — UI/UX Audit

Scope: all 13 role sidebars × their pages, reviewed live (desktop browser via preview
automation) plus responsive spot-checks from earlier sessions. Focus: one design
language, real data, honest states, professional tone.

## Design language (consistency check)

- **Shell**: single `RoleLayout` (sidebar + breadcrumb + command palette + notification
  bell) across every role, with per-role accent hue (`ROLE_ACCENT`). Consistent — roles
  are visually distinguishable without becoming different products. ✅
- **Typography & icons**: self-hosted fonts (fixed earlier), Lucide icon set everywhere —
  no emoji icons, no random icon packs. ✅
- **Currency**: `formatCurrency()` (ETB "Br" default) is now used on all finance-bearing
  pages found with hardcoded `$` (director finance/cafeteria, cafeteria POS/products/
  orders/sales/wallet, inventory items/assets/purchases, finance wallets, library fines).
  Remaining known `$`: none in sidebar pages. ✅
- **Numbers**: `toNumber()` guards against backend Decimal-as-string on all touched
  pages; no NaN/NaN% observed in final walkthroughs. ✅

## Real data vs decoration (fixed this session)

Removed/rewritten mock surfaces (previously fake charts, fake feed items, `$0.00`,
fake trend badges like "+12"/"+8%", `limit:1` counts presented as totals):

- Cafeteria dashboard → live totals + real order feed; placeholders explicitly labelled
  "Coming soon / needs historical data" instead of fake charts.
- Inventory dashboard → real category chart, real movement feed, real stock value.
- Library dashboard → real KPIs (books, borrowed, available, outstanding fines).
- Director cafeteria → real totals + ETB.

Policy going forward: no chart without a data source; trend badges only when a real
trend is computable.

## States audit (loading / empty / error / success)

- **Loading**: skeletons/spinners on GenericListPage and dashboards; POS shows
  "Loading..." product grid. ✅
- **Empty**: `emptyTitle` on all list pages; dashboard feeds have explicit empty
  messages ("No orders yet — sales will appear after the first checkout"). ✅
- **Error**: pages fail gracefully into the role error boundary (`error.js` per group)
  with retry; forms surface server `detail` (e.g. stock/wallet/CSRF messages) via toast. ✅
- **Success**: toasts on create/edit/checkout; lists invalidate and refresh via
  react-query. ✅
- **Auth expiry**: API 401 → login redirect with `?redirect=` return path. ✅

## Forms & workflows

- POS: cart + payment-method selector + student picker with live balance hint and
  disabled checkout on insufficient funds. ✅
- Products/items/suppliers: inline create + edit forms (previously dead links or absent). ✅
- Payments: invoice picker with outstanding amount prefill, idempotency key generated
  client-side. ✅
- Status workflows (orders): next-status dropdown derived from current state. ✅

## Accessibility & responsiveness

- Skip-to-content link present; semantic headings per page; focus outlines visible
  (shadcn primitives). ✅
- Sidebar collapses; mobile drawer verified earlier; tables become card lists on
  narrow widths (GenericListPage). Spot-checked at 375px earlier sessions. ✅
- Known gap: some decorative SVG chart labels auto-hide at narrow widths (acceptable).

## Issues found & fixed this session (UX-blocking)

1. POS page crashed to error boundary (envelope unwrap) — fixed; checkout verified.
2. Assets page crashed — fixed.
3. "Add Item" dead link → working inline form.
4. Wallet pages across 4 roles showed raw envelope/no data — fixed.
5. Library fines page 500 — fixed.
6. Hardcoded `$` amounts replaced with ETB on 12+ surfaces.
7. Fake statistics removed from 4 dashboards.

## Remaining recommendations (prioritized)

1. **Library chart** — replace seeded trend with real borrow/return per-day data.
2. **Purchase orders** — real PO entity with unit costs (removes "estimated value").
3. **Skeleton consistency** — a few pages still use text "Loading..." instead of skeletons.
4. **Amharic locale strings** — architecture supports it; expand coverage on parent-facing pages.
5. **Confirm dialogs** — add to destructive actions (document delete, staff deactivate).
