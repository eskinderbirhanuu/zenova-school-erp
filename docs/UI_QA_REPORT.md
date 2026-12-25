# ZENOVA UI QA Report (2026-12-25)

Status of the UI quality gates from the UI/UX brief, after the theme engine
(commits `cbd2a84` → `224d379`), role polish batches (`03e9cd8`, `e62d2a5`,
`ba48e25`), role-by-role audit (`cb2c9fc`) and debt round (`9bbc5f1`).

## Automated gates — all green

| Gate | Tool | Result |
|---|---|---|
| Type safety | `tsc --noEmit` | clean (0 errors) |
| Unit tests | vitest | **29/29** (incl. 8 theme-engine tests: persistence, dark-resolution, reduce-effects) |
| Production build | `next build --webpack` | green, **234 pages** |
| Backend suite | pytest | **646 passed / 2 pre-existing** (TestFingerprintBinding, env-dependent, not UI) |
| API coverage | static cross-check | **238/238** frontend call paths resolve to real backend routes |
| Nav integrity | static cross-check | every nav `href` resolves to a real page (3 corporate dead links found & fixed in `cb2c9fc`) |
| Route guards | static cross-check | `ROLE_PREFIXES` ≡ `ROUTE_GROUP_ACCESS` for all 16 roles |

## Theme matrix status — BLOCKED, root cause documented

The brief requires Playwright per role × page × theme × viewport (1440/390)
screenshots + axe accessibility runs, saved to `docs/ui-review/`.

**Blocked by sandbox network policy, not by the app.** Precise diagnosis:

1. Headless Chromium needs **no display**, so "no display" was never the real
   blocker (earlier note corrected).
2. Playwright downloads browser binaries from its CDN
   (`cdn.playwright.dev`/`playwright.azureedge.net`) — this sandbox only allows
   `github.com`, `api.github.com`, `codeload.github.com`, `registry.npmjs.org`,
   `pypi.org`, `files.pythonhosted.org`. Download fails (`Error: Download
   failure, code=1`).
3. No system chromium/firefox binary exists in the sandbox to drive instead.

**Prepared and ready:** the `/design` gallery page (dev-only, unlinked) renders
all 9 themes' token sets with sample surfaces; the theme engine test suite
covers persistence + dark-resolution + reduce-effects fallbacks; theme
application happens pre-paint via the `zenova-theme-init` script (no flash).

**Run instructions** (any machine with internet):
```bash
cd frontend && npx playwright install chromium-headless-shell
npm run test:e2e   # then export screenshots to docs/ui-review/
```

## What was verified manually / structurally instead

- **Data-surface opacity rule**: audit of table/form/money surfaces across the 5
  polished role areas + corporate + super-admin; `.glass` confined to chrome.
- **Dark-mode consistency**: KPICard icon colors fixed centrally (one component,
  `dark:` variants, all 29 call sites) rather than per-page.
- **ETB money**: `formatCurrency` (Br) verified across all money surfaces; zero
  `$Number` formatting remains (grep-verified).
- **Fallbacks**: `html.reduce-effects` + `@media (prefers-reduced-transparency)`
  force solid surfaces (covered by vitest theme tests).
- **Reachability**: every secondary page (attendance/mark, grade-entry,
  receipts, register) is linked from its parent; no orphan flows.
- **Fake-data sweep**: dashboards audited page-by-page; the last hardcoded
  surfaces (super-admin Mission Control) were replaced with real API data in
  `cb2c9fc`; corporate lane got real audit/reports pages.

## Known follow-ups

1. Run the Playwright matrix + axe on an internet-capable machine (commands above).
2. Optional: extend vitest coverage for the corporate audit/reports pages added in `cb2c9fc`.
3. `/design` gallery remains dev-only — do not link into production nav.
