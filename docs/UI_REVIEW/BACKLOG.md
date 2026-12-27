# UI backlog — not connected / not delivered (2026-12-26)

## Not delivered by arena branch

- S4 student profile + digital card, S5 ID card print preview, S6 registration wizard — reference
  HTML imported in this branch (`design/`), NOT ported to production. S5 still needs CR80
  bleed/safe guides, missing-photo block and reprint audit reason checked against the brief before
  a port; S4/S6 need real API mapping.
- S7–S8 parent screens/fees, S9 teacher, S10 registrar + finance, S11 operations modules,
  S12 Control Center console, S13 settings — no design files in Git; nothing to port yet.
- S12 Control Center needs a real design against `control-center/frontend` routes and the masked
  licence-key rules (never show a raw key; key shown once on issue only).
- Fonts in the current school frontend: verify bundled Amharic coverage in the built image and
  keep Google Fonts out of production.

## S2/S3 design fields with no confirmed API mapping

- S3 "Attendance today" school-wide percent, "Fees collected vs target" with target, enrolment
  4-month trend, teacher attendance 7-day bars, "Coming up" events, announcement composer send
  state. Map to existing `director/dashboard` hooks before a port; show "not connected" until then.
- S2 command palette global search (Ctrl+K), school switcher, saved views, mention that these need
  existing endpoints/role checks.

## Accessibility and tests still to add

- Playwright screenshot smoke tests at 360/768/1280 in light/dark and EN/AM for key pages —
  axe, Lighthouse and 360/768 light/dark/Amharic checks are now done (below); 1280 and a
  screenshot matrix for every page are still open.
- Lighthouse >= 90 on key pages (throttled mobile) — **fails**, see below.
- Amharic text never clipped — **passes** at 360/768; Amharic UI translation does not exist yet,
  see I18N items below.

## Accessibility and Lighthouse check results (2026-12-26)

Run on the standalone production build (org mode) behind the local nginx-like proxy, with a real
local backend login on a temp SQLite demo DB. Temp DB data used Amharic names (school
`ባሕር ዳር ሞዴል አካዳሚ`, user `ኤስኪንደር ብርሃኑ`). No product source was changed.

- **Axe 4.12:** 52 runs — pages `/super-admin/login`, `/super-admin/dashboard`,
  `/super-admin/schools`, `/super-admin/licenses`, `/super-admin/card-print`,
  `/super-admin/settings` × widths 360 and 768 × light and dark themes × English UI and
  Amharic-text pass. Tags: WCAG 2.0/2.1/2.2 A+AA and best-practice. All failures below cover both
  themes and both widths unless a width is named; the rule set is the same in English and
  Amharic passes.
- **Lighthouse 13.9.1:** 24 runs — the same 6 pages × 360/768 × light/dark; mobile form factor,
  simulated throttling, screen emulation 360×800 and 768×1024, DPR 2. `/super-admin/login` was
audited anonymously; the 5 console pages with a real session. Scores are from one local
  Windows machine — use them for the pattern and relative ranking, not as absolute lab values.
- Evidence and scripts: `docs/ui/org-console-a11y-lighthouse-2026-12-26/` (`axe-results.json`,
  `axe-login-am.json`, `lighthouse-results.json`, screenshots, `README.md`).

### Fails — axe (WCAG A/AA unless marked best-practice)

- [ ] **A11Y-01 `button-name` — WCAG 4.1.2, critical.** 32/48 runs, 36 nodes. Three unnamed
  icon buttons:
  - Header **Sign Out** button at 360: the text is hidden below `sm` (`hidden sm:inline`) and the
    button has no `aria-label`, so only the icon is announced (all 5 logged-in pages, 360 only).
    Source: `frontend/src/components/layout/role-layout.tsx`.
  - Login **password show/hide** eye button (16×16, no `aria-label`), both widths.
    Source: `frontend/src/app/(super-admin)/super-admin/login/page.tsx` (the
    `<button type="button" className="absolute right-3 top-2.5 …">`).
  - Settings **Maintenance Mode** toggle (`<button type="button" className="… h-6 w-11 …">`): no
    accessible name, no `role="switch"` / `aria-checked`, both widths.
    Source: `frontend/src/app/(super-admin)/super-admin/settings/page.tsx`.
- [ ] **A11Y-02 `color-contrast` — WCAG 1.4.3, serious.** 24/48 runs, 40 nodes, on schools,
  licenses and card-print (not login, dashboard or settings):
  - Small primary buttons (`bg-primary`, 12px text): **light** 3.02:1 (`#18202a` on `#1266d3`),
    **dark** 2.6:1 (`#f2f5f8` on `#4f9bf8`), need 4.5:1. Seen on the active status filter chip
    and page action button on schools (2 nodes), and the primary action on licenses and
    card-print (1 node each).
  - Status badges on schools in the **light** theme: emerald "active" badge 3.31:1 (`#009966` on
    `#e5f8f2`); the red badge (`text-red-600` on `bg-red-500/10`) also fails in the same run.
    Dark theme passes the badges.
- [ ] **A11Y-03 `label` and `select-name` — WCAG 4.1.2, critical.** Settings page, General tab,
  both widths/themes: the **System Name** input (`ZENOVA`) and the **Timezone** and **Default
  Language** `<select>` elements are not linked to their `<Label>` (no `htmlFor`/`id`, no
  `aria-label`). 1 input + 2 selects. This is the same gap as the existing failing
  `formLabelAssociation` test. Source: `settings/page.tsx` (`<Label>` + `<Input>`/`<select>`).
- [ ] **A11Y-04 `scrollable-region-focusable` — WCAG 2.1.1/2.1.3, serious.** Dashboard at 360
  only: the horizontal-scroll table wrapper (`.overflow-x-auto`) cannot be focused and has no
  focusable content, so keyboard users cannot scroll it.
- [ ] **A11Y-05 `target-size` — WCAG 2.5.8, serious.** Login password eye button is 16×16px with
  insufficient spacing (needs 24×24px), both widths/themes. Same element as A11Y-01.
- [ ] **A11Y-06 `heading-order` — best practice (not WCAG).** 24/48 runs on dashboard,
  card-print and settings: the page goes from the `h1` to an `h3` (card/KPI titles such as
  `CardTitle` and KPI label `h3`), skipping `h2`.
- [ ] **A11Y-07 `landmark-one-main` + `region` — best practice (not WCAG).** Login page: no
  `<main>` landmark and 8 content nodes outside landmarks (brand block, form fields, footer
  note, security note).
- [ ] **A11Y-08 `empty-table-header` — best practice (not WCAG).** Schools table at 768: header
  cell `th:nth-child(9)` has no text for screen readers (last column header, actions column).
- [ ] **A11Y-09 Lighthouse-only `heading-order` on all pages.** Lighthouse flags a heading-order
  failure on every page (24/24), from the shared org chrome: the sidebar brand `h1` and the
  user-name/header `h3` in `.glass` come before or after the page `h1`. Axe caught this only on
  some pages (A11Y-06); the shell markup order needs one pass for all pages. Includes login.
- [ ] **A11Y-10 Lighthouse-only `label-content-name-mismatch` (weight 0, informational).**
  10/24 runs — 768 width only on dashboard, schools, licenses, card-print, settings: the header
  command-palette button has `aria-label="Open command palette"`, but its visible text
  `Search ⌘K` is not part of the accessible name.

### Fails — Lighthouse (scores under 90)

| Page | Performance (min–max) | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| `/super-admin/login` | 70–83 | **86** (all 4 runs) | 96 | 91 |
| `/super-admin/dashboard` | **43–48** | 93–98 | 100 | 91 |
| `/super-admin/schools` | **45–60** | 90–95 | 100 | 91 |
| `/super-admin/licenses` | **52–61** | 90–95 | 100 | 91 |
| `/super-admin/card-print` | **55–57** | **89** at 360, 94 at 768 | 100 | 91 |
| `/super-admin/settings` | **51–64** | **83** (all 4 runs) | 100 | 91 |

- [ ] **LH-01 Performance below 90 on all 24 runs (range 43–83, average 58).** Weighted failing
  audits: `largest-contentful-paint`, `total-blocking-time`, `first-contentful-paint` (1.1–1.3 s,
  marginal), `speed-index` (20/24). Measured values:
  - Login: LCP 1.1–1.3 s (good) but TBT 670–1,460 ms; Speed Index up to 6.1 s.
  - Dashboard: LCP 6.3–7.1 s, TBT 2.35–3.70 s.
  - Schools: LCP 4.6–6.5 s, TBT 1.03–4.07 s.
  - Licenses: LCP 4.4–5.4 s, TBT 0.90–2.03 s.
  - Card-print: LCP 4.7–5.1 s, TBT 1.26–1.92 s.
  - Settings: LCP 4.3–5.3 s, TBT 0.80–2.49 s.
  - CLS is good everywhere (≤ 0.003).
  - Diagnostics seen: unused JavaScript 47 KiB (login) to 115 KiB (dashboard); bootup time
    ~1.8 s on login and 5.4–6.3 s on dashboard; main-thread work ~4.8 s on login and 9.8–10 s on
    dashboard. The logged-in shell hydrates heavy chart/dashboard components before the page is
    useful; this is the main blocker for the "Lighthouse >= 90" target. No theme difference in
    the pattern (both light and dark fail).
- [ ] **LH-02 Accessibility 10/24 runs below 90.** Login 86 (all 4: `target-size`, `button-name`,
  `heading-order`, `landmark-one-main`); card-print 89 at 360 (button-name, color-contrast);
  settings 83 (label, select-name, button-name, heading-order). These are the same items as
  A11Y-01..07; fixing the axe items should move these scores up.
- [ ] **LH-03 Best practices: login 96, all other pages 100.** Only failure on login is
  `errors-in-console`: the pre-login `/api/v1/auth/me` 401 probe is logged as a browser console
  error (`Failed to load resource: 401`). Other pages have 0 console errors. Consider not logging
  the expected anonymous probe as an error.
- [ ] **LH-04 SEO 91 on all 24 runs.** `robots-txt` fails with "Syntax not understood" — there is
  no `frontend/public/robots.txt`, and `/robots.txt` returns a 307 redirect to
  `/super-admin/login`, so crawlers get HTML instead of robots directives. Add a static
  `robots.txt` (e.g. disallow all for the console) served before the auth middleware.

### Amharic text and i18n requirements

- Passed: no Amharic text is clipped and the page never scrolls horizontally at 360 or 768 in
  either theme (52 axe runs; 0 document overflows, 0 clipped elements, 0 off-screen Amharic
  elements; Amharic runs carried 16–77 Ethiopic characters per page plus long injected labels).
  The root layout loads Noto Ethiopic via `next/font`, and no Google Fonts request was seen.
- [ ] **I18N-01 The console has no Amharic UI.** No translated strings and no language switch on
  any super-admin console page; all labels are English. Settings "Default Language" lists
  English/Spanish/French/German only — no Amharic. Amharic only appears through data (school
  and user names) and `lib/ethiopian-date.ts` month names. **The Amharic pass in these checks
  therefore replaced visible labels with sampled Amharic text in the page; it verifies font and
  layout only, not real translation coverage.**
- [ ] **I18N-02 `html lang` is always `en`.** Even when the page shows Amharic school/user names
  or injected Amharic labels, the document keeps `lang="en"`; screen readers will pronounce
  Amharic with the English voice. No `lang="am"` is set on Amharic text.
- [ ] **I18N-03 Fonts in the built image.** Confirm the self-hosted Noto Ethiopic files are in
  the shipped build (already listed in "Not delivered by arena branch" above).

### Not checked in this round

- 1280 desktop width, zoom 200% / text spacing overrides, reduced-motion, keyboard-only
  walkthrough and a screen-reader pass.
- Lighthouse on a genuinely translated Amharic UI (none exists yet).
- Standalone behind real nginx/TLS on U (U was not touched).

## Other tools' work (not merged here)

- Arena branch commits after `de1a255` include backend security fixes (A-01..A-25, F-01..F-09),
  lockfile/Next 16 updates and Dockerfile changes. They are outside this frontend-presentation task
  and are not part of this branch.
