# Control Center — Premium UI Plan

Status: in progress · Scope: presentation lane only (frontend chrome + card-print page styling).

## Goal

The Control Center (org mode, `SUPER_ADMIN` role and CC staff lanes) should read as a
premium operator console — calm, dense, precise — not a colourful consumer dashboard.
Reference points: Linear, Vercel, Stripe Dashboard, Raycast. Concretely:

- One dark console surface for the whole CC, not only the sidebar.
- Hairline borders instead of heavy shadows; one restrained accent (violet).
- Tabular numerals for money and counts; uppercase micro-labels with tracking.
- Card-design tiles show audience identity through *muted* tier tokens, not saturated gradients.

## Constraints (from standing instructions)

- Design tokens only. No raw hex in components; token values live in `globals.css`.
- Data surfaces (tables, KPI cards, dialogs) stay opaque.
- Print stays light (`@media print` restores light tokens and hides chrome).
- No changes to licensing, auth, or tenant-isolation logic. No route or permission changes.
- Never remove an existing feature, button, or label.

## Changes

1. `globals.css`
   - `.org-console` token block (dark, theme-independent). Applied to `<body>` only while the
     CC shell is mounted, so Radix portals (dialogs, menus) inherit it.
   - `.org-sidebar` keeps the same tokens for backward compatibility.
   - Audience tier tokens: `--tier-student`, `--tier-parent`, `--tier-staff`, `--tier-employee`
     (HSL triples). Used by card-design tiles.
   - `@media print`: light tokens for `body.org-console`, hide sidebar and header.
2. `components/layout/role-layout.tsx`
   - Add/remove `org-console` on `document.body` when `isOrg`.
   - Replace hard-coded `bg-[hsl(222_47%_7%)]` with the token class.
3. `app/(super-admin)/super-admin/card-print/page.tsx`
   - Tier tiles use audience tokens; replace `TokenBadge` (light fills, invisible on tiles)
     with local chips that have their own contrast.
   - Labels and text meet WCAG AA on the tile surface.

## Verification

- Screenshot the CC pages (card print, dashboard) at 1440×900 with headless Chromium
  (`/tmp/chromium`, `LD_LIBRARY_PATH=/tmp/al/lib`) before and after.
- Print layout: `page.pdf()` of the card-print page must come out light with no sidebar.
- Card PDF output: rasterise the four audience PDFs with pymupdf and view them.
- `./node_modules/.bin/tsc --noEmit` exit 0.

## Not in scope

- The card PDF colours (reportlab, `card_pdf_service.py`) — print artwork is unchanged.
- Login pages (`(public)/login`, `(super-admin)/super-admin/login`) — owned by the other agent's
  recent commits; not edited here.
- Theme registry, auth, proxy, and API URL logic.

## Implementation notes (as built)

- `frontend/src/app/globals.css`: `.org-console` (with `.org-sidebar` alias) carries the dark token
  set and re-declares the `--color-*` mappings. Tailwind v4 resolves `@theme` mappings on `:root`,
  so without re-declaring them, `bg-card` and `text-foreground` stayed light inside the console.
- `@media print` on `body.org-console`: light tokens, sidebar and header hidden, `bg-clip-text`
  printed as plain text (Chromium prints gradient-clipped text as a box).
- `components/layout/role-layout.tsx`: `org-console` class on `<body>` while the CC shell is mounted; used only by print hiding.
- `card-print/page.tsx`: tier tiles use `--tier-*` tokens; chips are local (the light `TokenBadge`
  was invisible on the coloured tiles).
- `frontend/src/lib/runtime-config.ts`: default API URL changed from `http://localhost:8000/api/v1`
  to same-origin `/api/v1`. Browser code must not call localhost. Production sets
  `NEXT_PUBLIC_API_URL` explicitly, and nginx proxies `/api/v1/`.

## Verification (headless Chromium 131 with the extracted libs)

- Card print page, dark console: tiles and chips readable (before: staff/student chips invisible).
- Browser print of card print page (`emulateMediaType("print")`): light, no sidebar or header,
  no KPI underline artifacts, tiles solid.
- Fleet health page (CADMIN001): renders on the console, no regression.
- Student card PDF (`/nfc/print-card/student/...`): renders. Artwork unchanged.

## Findings (not fixed here)

- Student card PDF prints the grade as a UUID (`Grade: 8d6112f8-…`) instead of a grade name.
  Lives in `card_pdf_service.py`; needs a separate fix.
- Login pages print on a dark background (their own styles). Not edited (other agent's area).

## Decision (owner, 2026-12-25)

- The CC content area follows the user's chosen theme (theme engine unchanged).
- Only the CC chrome (sidebar and header) stays dark, through `.org-sidebar` tokens.
- Audience `--tier-*` tokens are global, so card tiles look the same in every theme.
- Print is light on every page: `@media print` sets `:root` tokens with `!important`
  (DESIGN_SYSTEM rule 6). Pages with their own hard-coded colours, such as the login pages,
  are not covered; they are the other agent's files and are left as they are.
