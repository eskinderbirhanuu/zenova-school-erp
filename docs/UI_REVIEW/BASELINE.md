# Baseline and after-integration checks (2026-12-26)

Worktree: `C:/Users/john/Pictures/ZENOVA-ui`, branch `feature/ui-integration-2026-12-26`.
Base commit: `632157b` (`merge/arena-uiux`, tag `fb-safe-2026-12-26-1`).
Tool versions: Node 24.17.0, npm 12.0.2, TypeScript 5.9.3, Vitest 4.1.10
(`frontend/node_modules` is a junction to the main folder's `frontend/node_modules`).
Logs: `tmp-ui/baseline-*.log`, `tmp-ui/after-*.log` (scratch folder, not committed).

## Baseline at `632157b` (before any change)

| Check | Command | Result |
|---|---|---|
| TypeScript | `./node_modules/.bin/tsc --noEmit` | exit 0, no errors |
| Unit tests | `./node_modules/.bin/vitest run` | exit 1 — 215 passed, 24 failed; 5 files failed, 24 files passed (29) |

### Pre-existing failing tests at the base (not caused by this work)

| File | Failing | Error kind |
|---|---|---|
| `src/test/FinanceDashboard.test.tsx` | 5 | UI text not found: "Payment received", "Open invoices: 2…", "Receivables by Age", data-scope note, "No invoices or payments yet" |
| `src/test/SuperAdminDashboard.test.tsx` | 9 | Real-data dashboard widgets and "no fabricated data" assertions fail against this page version |
| `src/test/SuperAdminBackups.test.tsx` | 3 | Delete confirmation button (`Delete <file>`) not found |
| `src/test/formLabelAssociation.test.ts` | 4 | `<Label>` not linked to controls in `(public)/login` (2) and `(super-admin)/super-admin/settings` (2) |
| `src/test/RouteReachability.test.ts` | 3 | `/design` reachable by no role / no inbound link; `/corporate` route group has no dashboard |

## After integration (HEAD of this branch)

| Check | Result |
|---|---|
| `tsc --noEmit` | exit 0, no errors |
| `vitest run` | exit 1 — 215 passed, 24 failed; 5 files failed, 24 files passed (29). Failing set is **identical** to the baseline (diff of `FAIL` lines is empty). |
| `git diff --stat 632157b HEAD` | 6 `design/` HTML, 7 `docs/` Markdown, 4 `frontend/` files (`globals.css`, `role-layout.tsx`, `card-print/page.tsx`, `admin/telegram/page.tsx`). No backend, migration, auth, license, Dockerfile or `control-center/` files. |

## Not run here

- `next build` on W: the W Docker daemon is not running and earlier notes record native SWC build
  problems on Windows; the production build is normally done on Linux. Not needed for this
  branch because nothing in `control-center/` changed.
- Browser tour, axe, Lighthouse, Playwright screenshot tests: not run in this round; listed in
  `docs/UI_REVIEW/BACKLOG.md`.
