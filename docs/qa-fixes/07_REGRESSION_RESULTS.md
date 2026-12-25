# Post-Testing Regression Results

## Environment and safety

- **PASS** — Changes were validated with focused local frontend and backend test commands.
- **BLOCKED** — Docker/WSL startup reports `Wsl/Service/RegisterDistro/CreateVm/ERROR_TIMEOUT`; therefore no running isolated development database or browser-backed application was available.
- **PASS** — No production database, production account, or destructive migration was used. No database migration was introduced for these fixes.

## Results

| Area | Result | Evidence / limitation |
|---|---|---|
| Notification student destination and role handling | PASS (focused tests) / BLOCKED (live role flow) | Notification destination/bell frontend tests and backend notification read-state/student-service tests passed. Director-created Abebe notification click flow across separate accounts was not run live. |
| Notification read/unread and unread count | PASS (focused tests) / BLOCKED (live persistence) | Backend tests cover persisted, user-scoped read state; frontend tests cover bell behavior. Live database persistence and separate-account unread counts were not checked. |
| Student ID-card preview | PASS (component tests) / NOT EXECUTED (print) | Preview tests passed using selected-student data. Browser print preview, printer margins/scaling, and PDF output were not physically/browser verified. |
| Student import validation and duplicate handling | PASS (focused tests) / BLOCKED (live DB) | Backend import workflow/hardening and frontend preview/edit/confirm tests passed. No live spreadsheet application or isolated-DB import session was performed. |
| Parent dashboard | PASS (component/API tests) / BLOCKED (live account) | Parent dashboard UI and parent portal endpoint tests passed. Multi-child ownership was not exercised in a live account. |
| Student dashboard | PASS (component/API tests) / BLOCKED (live account) | Student dashboard UI and endpoint scoping tests passed. No live student session was available. |
| Role permissions and school/tenant isolation | PASS (focused tests) / BLOCKED (live role matrix) | Existing endpoint permission/ownership checks and focused regression tests passed; the requested Director/Teacher/Parent/Student browser matrix was not run. |
| Cross-portal attendance, grades, and imported relationships | BLOCKED | Data paths are covered by source review and focused endpoint/import tests, but no live cross-portal create/update/read sequence was performed. |
| Light/Dark themes | NOT EXECUTED | Components use existing theme tokens; visual comparison in both modes was not run. |
| Mobile/tablet responsiveness | NOT EXECUTED | Responsive layouts are implemented, but browser viewport/device visual checks were blocked. |
| Regression/build baseline | PASS (focused) | TypeScript check, changed-component ESLint, focused frontend and backend suites passed. Full repository test suites and production build were not rerun. |

## Verification run for this report

- **PASS** — `py -m pytest` over notification read-state, student service, parent portal, student portal, and import workflow/hardening tests: **80 passed**. Pytest emitted one environment warning because the installed pytest did not recognize the repository's `asyncio_mode` configuration.
- **PASS** — Focused Vitest over notification destination/bell, ID-card preview, parent dashboard, student dashboard, and student import workflow: **23 passed across 6 files**.
- **PASS** — `npm run type-check` (`tsc --noEmit`).
- **PASS** — ESLint on changed notification, ID-card, dashboard, and import components.
- **PASS** — `git diff --check`.
- **NOT EXECUTED** — Full backend/frontend suites, full production build, live browser end-to-end suite, PDF download validation, and physical printer validation.

## Outstanding blockers

1. Restore Docker Desktop/WSL sufficiently to start the isolated development stack.
2. Run the separate-role notification and cross-portal flows with synthetic local accounts and data.
3. Verify browser print output at CR80 size and inspect both front/back sides for clipping and scaling.
4. Run full regression suites/build after the isolated environment is available.

No test failure was observed in the focused commands listed above. Blocked and unexecuted checks must not be interpreted as passing.
