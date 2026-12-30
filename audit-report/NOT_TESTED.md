# NOT_TESTED — what was not executed, and why

Honesty rules used here: a thing is only "Done" if this audit executed it. Everything below
was **not** executed, so it is reported as *not tested* rather than assumed working.

## 0. Global limits of this audit

| Limit | Consequence |
|---|---|
| **No browser / no Playwright / no emulator** in the sandbox | **Every UI statement is code-level.** Pages were counted and read; not one screen was rendered, clicked or screenshotted. "Page exists" ≠ "page works". |
| **No Docker, no nginx, no systemd** in the sandbox | Compose files, Dockerfiles, nginx configs and install scripts were **reviewed as text only**; the containerised stack was never started. |
| **Shallow git clone (depth = 1 / branch)** | Branch ancestry, merge-base and "who broke what" attribution cannot be answered. `--stat` file counts are inflated and are not used. |
| **Everything ran against generated test data** | One seeded school, 2 015 synthetic students, 10 users, 1 branch. No real customer data was used or contacted. |
| **No network egress except the git remote** | No live SMS/Telegram/SMTP/payment-gateway/Fayda call was made; those integrations are unverified. |
| **Secrets policy** | Test credentials were created inside the sandbox DB only. Nothing was printed, and no customer secret was read. |

## 1. Phase 1 (branches)

* **Ancestry / merge-base per branch** — impossible on a shallow clone. `git merge-base
  --is-ancestor` returned "not an ancestor" for every pair, which is an artefact, so it is
  **not** reported as a finding.
* **Per-branch test runs** — only `licence-remote/particle1-2026-12-28` was installed and
  tested. The 107 other branches were compared, not built.
* **Attribution of lost fixes** ("branch X fixed Y and branch Z dropped it") — requires full
  history; not attempted.
* **`git merge-tree` conflict measurement** — the recommended command is in `BRANCHES.md` §5
  but was not executed (it needs a full clone to be meaningful; a shallow merge-base gives
  nonsense).

## 2. Phase 2 (build & run)

* **Docker compose stacks (school, license server, Control Center)** — no Docker daemon.
  Substituted with direct `uvicorn` runs on `:9000`, `:9001`, `:9002`.
* **Control Center frontend** — built (`next build`, 9 routes) but never served or clicked;
  only its `npm audit` (0 advisories) and build were run. The CC **backend was** started on `:9003` against its own database (`zenova_cc`) and
  was driven over HTTP: customer creation, licence create/suspend/reactivate, monitoring and
  the public heartbeat endpoint (see `LICENSING.md` cases 28, 34–37). CC *screens* remain
  untested (no browser).
* **`next build` of both frontends** — **run and green** (school: 244 static pages, 72 s, 0
  warnings; CC: 9 routes, 6.5 s). What remains untested is *serving* the built output behind
  the real reverse proxy and clicking through the rendered pages (no browser).
* **One-command install on clean Ubuntu** — no root, no Docker, no systemd in the sandbox.
  `deploy/{install,deploy,e2e-verify}.sh` pass `bash -n` (syntax only); `shellcheck` is not
  installed, so they were not linted either. Nothing was installed.
* **Installer-driven update** — the *database* half of update/rollback **was** executed
  (`alembic downgrade -1` ×3 then `upgrade head`); the script that would orchestrate a release
  swap was not.
* **Upgrade-path migrations (43 → 54)** — **now executed and PASS**: `main`-head DB
  (`ab1c2d3e4f50`, seeded) upgraded to `b7c9d1e5a2f4`, data preserved, backend boots
  (`/health` 200). A rollback **was** executed: `alembic downgrade -1` three times then `upgrade head`
  → 123 tables, data intact. Still not tested: upgrade/rollback *under load*, and a downgrade all
  the way to `base`.
* **Mobile app on a device/emulator** — `npm ci`, `tsc` (clean) and 438/438 unit tests only.

## 3. Phase 3 (licensing / Control Center)

Not tested, with reasons:

| Case | Why |
|---|---|
| Multiple CC nodes serving the same schools concurrently | only one CC process was run; a second node proves nothing about failover |
| Container recreate / image upgrade keeps the licence | no Docker |
| Multi-node Control Center failover | only a single CC node was run |
| New PC, hardware change, WSL migration, fingerprint mismatch handling | needs a second physical fingerprint; simulating it would only test my own fixture |
| `.lic` written to the real OS path (`/etc/zenova/license.lic`, `C:\ProgramData\Zenova`, `/Library/Application Support/Zenova`) | `/etc` is not writable as non-root; the loader path is `get_lic_file_path()` (`license_crypto.py:463-471`) |
| Genuine `.lic` round-trip (issue → verify → bind) | the signing private key is **correctly absent** from the repo (`private_key.py` only loads it from env/keys file), so a genuine file cannot be produced here. The inverse (self-signed + tampered → rejected) **was** tested and passes |
| Remote lock / unlock **from the CC UI** | the CC **API** path was executed (suspend → school 403, release → 201); the UI was not rendered |
| Multiple CC nodes + failover | only one CC node |
| Heartbeat dedupe / purge job and CC dashboards | rows were created and read over the API; the retention job and the UI were not exercised |
| Issuing/reprinting a card from the Control Center | only the school-side request (`POST /nfc/print-request` 201 for ADMIN, 403 for REGISTRAR) was executed |
| Licence server restart while the school is running (reconnect behaviour) | covered only implicitly: the authority was killed and restarted, and the school recovered (`LICENSING.md` #17) |
| Brute-force on the licence key / HMAC replay outside the window | not attempted (rate-limit and replay-window logic read, not fuzzed) |
| Code-patch bypass (patching `verify_license_file` at runtime) | out of scope for a black-box audit; the `coreval.so` absence test showed licensing still verifies without the native module, which is the closest proxy executed |

## 4. Phase 4 (functional, every role)

* **Parent and student portals** — **executed** with accounts created directly in the test DB
  (`users` row with role PARENT/STUDENT + `parents.user_id` / `students.user_id`): login,
  dashboard, invoices, profile, attendance scoping and the student portal finance summary all
  respond correctly (see `FINDINGS.md` §2). Still **not tested**: the *account-provisioning UI*
  (no screen was clicked — the matrix marks provisioning `P`), messages/notifications, results
  and report cards for these roles, and production of PDFs/receipts.
* **Access from outside the LAN** — no public hostname, DNS or TLS terminator in the sandbox.
* **ID card printing, NFC programming, QR scanning** — no printer, no NFC reader, no camera.
  Only endpoint existence was verified (`/nfc/*` 24 operations, `/qr/*` 5).
* **Report cards, marks entry, promotion, timetable** — **now executed** (see §4 of
  `SUMMARY.md`); what is still untested is the *UI* for each and the year-rollover step.
* **Attendance capture** — **now executed** (bulk 201, duplicate blocked). It had to be run on a
  second instance with `ATTENDANCE_WINDOW_START=00:00/END=23:59`, because the stock 08:00–10:00
  window returns 403 (ATT-01); the 403 path itself was reproduced on the default instance.
* **SMS / Telegram / push notifications** — no provider credentials and no egress. What *was*
  executed: `POST /telegram/bot/connect` (500 — COM-01), `GET /telegram/link-status`,
  `GET/POST /announcements`, `GET /notifications`. No message was ever delivered.
* **Ethiopian calendar correctness** (leap years, Pagume, Geez numerals) — `lib/ethiopian-date.ts`
  exists but no page-by-page verification and no property tests were run.
* **Amharic/Tigrinya text quality** (translation accuracy, truncation, RTL-like layout
  issues) — requires a human reviewer and a browser.
* **Destructive operations** (delete student, delete branch, delete invoice) — deliberately
  not executed in an audit.

## 5. Phase 5 (security)

| Area | Status |
|---|---|
| Role × endpoint matrix | **Executed** (54 GETs × 11 roles) — see `role_probe.json` and `FINDINGS.md` SEC-04 |
| Cross-school IDOR (students) | **Executed and PASSES**: a student inserted into a second school returned 0 hits in the list and `404` on direct GET and `/transcript` |
| Cross-branch isolation | **Not tested** — every seeded user has `branch_id = NULL`, so no branch-scoped principal exists to test with |
| Other IDOR surfaces (invoices, payments, library, inventory) | **Not tested** — only students were verified |
| SQL injection | **Not tested** — no fuzzing was performed; the ORM is used consistently in the code read, which is evidence of design, not of behaviour |
| XSS | **Not tested** — needs a browser |
| CSRF | **Partially tested** — cookie+header pair required and mismatched values rejected; token rotation not tested |
| SSRF | **Not tested** — the cloud-backup URL is validated for scheme (http/https policy exists), but no internal-host request was attempted |
| File upload | **Not tested end to end** — the only upload paths are CSV/XLSX import (MIME rejection verified: 400 on `.pdf`) and there is no image upload at all |
| Rate limits beyond login | **Not tested** — 429 observed on `/auth/login`; other endpoints not probed |
| Password reset flow | **Not tested** — no mail transport |
| Default credentials | **Not tested** — the installer forces a password; whether a shipped `.env.example` default is accepted in production was not verified |
| Secrets in git **history** | **Only the working tree was scanned** (no real key material found; `license-server/zenova_cloud.db` ships with zero tables). Full-history scanning (`gitleaks`/`trufflehog`) was **not** run |
| Vulnerable dependencies | **Executed** — `pip-audit` (6 advisories / 4 packages) and `npm audit` (19 advisories frontend, 0 CC) |
| Docker / nginx hardening | **Not tested** — files reviewed as text only |
| Exploit development against `PYSEC-2026-4298` (JWT key confusion) | **Not attempted** — out of scope and time-boxed |

## 6. Phase 6 (operations)

* **Power-cut / hard restart recovery**, SIGKILL during a payment, crash mid-migration — not
  executed.
* **Backup → disaster → restore → compare**, on a **second machine**: blocked twice — the
  restore code path is broken (OPS-01) and there is no second Postgres host here. Creating the
  backup itself **was** verified.
* **Cloud backup upload** (S3-compatible) — no credentials.
* **Staged rollout / canary** — no Docker, no fleet.
* **Log aggregation / alerting / metrics stack** (Prometheus, Grafana, Sentry) — endpoints
  exist (`/health/*`, `/metrics`); no stack was started, so no dashboards or alerts were
  observed.
* **Concurrent load** (100 users, 2 000 students, 2-core/8 GB) — only **single-user latency**
  was measured (24 ms list, 29 ms dashboard at 2 015 students). No load generator was run, so
  the "2 000 students" budget is a latency sample, not a capacity test.

## 7. Phase 7 (UI/UX & code quality)

* **Responsive/small-screen behaviour, dark mode, focus states, screen-reader output** — needs
  a browser; not tested. Accessibility is therefore **not assessed**, only "has aria-label"
  style grep, which was not deemed evidence.
* **Loading / empty / error states** — component presence noted, behaviour not tested.
* **Dead code / duplication / oversized files** — page counts and per-role coverage were
  counted (251 pages; 14 role groups); a real dead-code analysis (`knip`, `vulture`) was not
  run.
* **Missing tests** — test *counts* were executed (backend 1397/1399, CC 247/253, mobile
  438/438, frontend 295/295); coverage percentages were **not** measured (no `--cov` run).
* **Docs accuracy** — spot-checked only; the repo contains `AUDIT_REPORT.md` and
  `docs/SECURITY_FINDINGS.md` that read as previous self-assessments and were treated as
  **claims**, not evidence.

## 8. What changed in the second pass (this round)

28 previously untested features were executed over HTTP against the live instance
(attendance, marks, report cards, promotion, timetable, library, PO/GRN, wallet, cafeteria
product, parent results, student results, password reset, delete-student, ID-card request,
receipts, refunds, recruitment, payroll, telegram, update/rollback). 5 features remain
untested in total: mobile login, mobile offline behaviour, multi-CC failover, parent access
from outside the LAN, and one-command install.

## 9. Things a follow-up audit should do first

1. Run the same matrix with **Docker** and a real **Control Center** (unblocks 6 licensing
   cases at once).
2. Add a **browser** (Playwright) and render the 251 pages for a smoke pass — that is the only
   way to convert the large "P" block in `FEATURE_MATRIX.md` into D or B.
3. Drive the parent/student **provisioning UI** (accounts were created via DB here) and finish
   their results/report-card/messaging screens.
4. Run `trufflehog` over the **full history** and `knip`/`vulture` for dead code.
5. Load test at 2 000 students × 100 concurrent users on a 2-core/8 GB box.
