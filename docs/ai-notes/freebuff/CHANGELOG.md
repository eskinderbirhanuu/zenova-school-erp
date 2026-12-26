# Freebuff CHANGELOG — 2026-12-25 (PROVE IT)

| Time (EAT) | What | Why | How tested | Commit |
|---|---|---|---|---|
| 14:00–17:30 | New headed browser tour `scripts/prove-it/prove-it.mjs` (phases bootstrap / activate / roles / final) + `open-tabs.ps1` + `setup-w-names-and-ca.ps1` | PROVE IT §2/§3: show the Control Center and school in a real Chrome window on W with per-page evidence | `node scripts/prove-it/prove-it.mjs bootstrap` 14/16 (2 recorded findings); `activate` 8/9 (1 transient RSC console error); `roles` see `docs/PROVE_IT_REPORT.md` | HEAD |
| 14:00–17:30 | New licence matrix `scripts/prove-it/license-matrix.mjs` (`setup-roles`, `matrix`, `post`) | PROVE IT §4: licence lifecycle on real U + real S in a separate throwaway stack `PI-TEST-2026-12-25` | `setup-roles` 11/11; `matrix` 34/39; `post` 4/6 (fails = findings + 2 script-expectation fixes) | HEAD |
| 16:10 | Control Center IP backup: Caddy site `http://192.168.1.240:8080` on U (+ compose port, backups `*.bak-prove-it-20261225`) | PROVE IT §5: an IP URL that works without DNS | From W: `/` 200, `/api/v1/health/live` 200, `/api/v1/health/ready` 200; TLS by name still verifies (`openssl` verify code 0) | HEAD (Caddyfile lives on U, untracked) |
| 16:20 | Always-on scripts `scripts/prove-it/always-on/{u,s}-always-on.sh` | PROVE IT §6: boot unit + watchdog for U and S | `bash -n` syntax OK; NOT installed (UAC approval was cancelled; S sudo needs a password) | HEAD |
| 17:00 | Docs: `docs/PROVE_IT_REPORT.md`, `docs/OPEN_THESE_LINKS.md`, `docs/VISIBLE_TOUR.md` (rewritten), `docs/LICENSE_FLOW.md` (§6 verified/corrections), `.gitignore` (+ `.ssh-config.local`) | Report the truth and the verified facts | reviewed | HEAD |

No product source code was changed in this round (findings are documented in the report, not fixed).

## 2026-12-26 — UI integration round

| Time (EAT) | What | Why | How tested | Commit |
|---|---|---|---|---|
| 16:10 | Baseline at `632157b`: `tsc --noEmit` exit 0; `vitest run` 215 passed / 24 failed (5 files) | Record what passes before touching anything | logs in `tmp-ui/baseline-*.log`; `docs/UI_REVIEW/BASELINE.md` | base `632157b` |
| 16:15 | Imported `design/s1`–`s6` HTML + `docs/design/{UI_UX_BRIEF,DECISIONS}.md` from arena `de4bf8b` | KEEP as reference only; demo HTML, CDN fonts, synthetic data | secret-pattern check: only fonts.googleapis/gstatic links; no scripts/fetch/eval/iframe | `d0b4472` |
| 16:20 | Net of arena `8b78a19`+`4f52bc6` re-applied by hand (`globals.css`, `role-layout.tsx`, `card-print/page.tsx`, `docs/CC_PREMIUM_UI.md`) + Telegram copy line from `ee4e122` | CC dark chrome only, print light, tier tokens | `tsc --noEmit` exit 0; brace balance checked; conflict markers none | `f41b60e` |
| 16:25 | Cherry-picked `ee4e122` (docs); resolved `docs/CHANGELOG.md` conflict; dropped "Card PDF" bullet | Telegram docs/copy from arena; branch keeps its own changelog entries; Card PDF backend fix not in this branch | `git show --stat` only docs files | `ce3e2cf` |
| 16:30 | After-integration checks | Verify no regression | `tsc --noEmit` exit 0; `vitest run` 215 passed / 24 failed — failing set identical to baseline | HEAD |
| 16:35 | Verified U read-only (SSH `hostname; whoami; docker ps`; images; `:8080` 200); S unreachable; W Docker daemon down | Deployment decision | `control-center-frontend:p1-20261225` healthy, `:8080` 200; no CC UI change in branch → nothing deployed | — |
| 16:40 | Wrote `docs/UI_REVIEW/{FOUND,REVIEW,REVIEW_ADDENDUM,BACKLOG,BASELINE}.md`, `docs/UI_INTEGRATION_REPORT_AM.md`; secret scan | Report and handoff | reviewed the diff; only demo `Demo-Pass-2026` found (not production) | HEAD |
| 16:45 | Production build `npm run build` (Next.js 16.2.9 webpack) — exit 0, 243 pages, 53s compile; served on `127.0.0.1:3100` with `ZENOVA_APP_MODE=org` | Verify the org-mode console on a real production build | `tmp-ui/build.log`, `tmp-ui/build2.log`; `/super-admin/card-print` 307→login without cookie, 200 with SUPER_ADMIN role cookie | working tree |
| 16:50 | Browser check of `/super-admin/card-print` (Playwright headless, mocked API + synthetic role cookie): dark chrome, light/dark content themes, print-light with chrome hidden, 4 tier tiles | Verify the integrated CSS in a real browser | First run 21/25: found `.org-sidebar` inherited dark body text in light theme; fixed by adding `color: hsl(var(--foreground))` to `.org-sidebar` in `frontend/src/app/globals.css`; rebuilt (exit 0) and re-ran → **25/25 PASS**, 0 console errors. Evidence: `docs/ui/org-console-2026-12-26/` | see below |
