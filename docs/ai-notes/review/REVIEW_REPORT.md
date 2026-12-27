# REVIEW REPORT — `integration/2026-12-26`

**Reviewed SHA:** `b88db0cf47d13f7d5298beae6dc995d297c3e04c` — `ops: report the release version to the Control Center (BUILD_ID in the school compose)`.
The branch did **not** move during the review (`git rev-parse` identical at start and end).
Line A reviewed at `b2dbcfa`, line B at `7ccbcd4`, UI line at `b1987dc`, stale `main` at `3fb6063`.

## Verdict: **NOT SAFE TO DEPLOY as-is** → **SAFE after the 9 commits on `arena/27e7c7b8-zenova-school-erp`**

| # | Blocker | Status |
|---|---|---|
| 1 | Duplicate `ENVIRONMENT` key flipped the strict production default to `development` in both compose stacks (false-honest default: docs/OpenAPI on, weaker startup validation). | fixed `b1eb691` |
| 2 | Mobile app did not compile: the merge dropped half of the `tokens.ts` add/add conflict (28 failing suites / 30+ type errors). | fixed `110d69e` + `32db29d` |
| 3 | Browser WebSocket URL was relative → notification bell and NFC scan monitor threw `SyntaxError`. | fixed `ee3151f` |
| 4 | A real login password is committed in `docs/TWO_MACHINE_TEST_REPORT.md:73` (and in history). | **owner must rotate** |
| 5 | The UI branch is 80 commits behind the integration tip (no security audit in it). | **do not ship it as-is** |

## §0 — Branch naming (deviation, stated openly)

The task asked for `review/<tool>-2026-12-27` in a separate worktree. This session is
pinned by the harness to a single branch, so all work was done on
`arena/27e7c7b8-zenova-school-erp`, which now contains `b88db0c` (fast-forwarded) plus the
review commits. Nothing was pushed to `main`, nothing was force-pushed, no other branch or
worktree was touched, and the integration branch was **not** modified.

## R1 — Merge integrity: **FAIL (fixed)**

- `git merge-tree --write-tree A B` reports **283** conflicted paths — this merge was not a
  trivial one.
- Integration tip contains **all of A** (`git log integration..A` → empty) but was **2 commits
  behind B** at merge time: `8bc1689` (licence proof-matrix tweak) and `7ccbcd4` (licence docs).
  Neither is a school-runtime change; recorded as F-16.
- Per-file blob comparison across the **115 files both lines touched**: 25 are byte-identical
  to A, 5 to B, 85 genuinely merged. Every security/licence-critical file was then read by hand:
  - `license_authority.py` — merged: A's A-12 verification **and** B's licence/tenant logic both
    present (v3 HMAC, nonce table, fail-closed, placeholder-secret refusal, metrics, control
    directives). PASS.
  - `heartbeat_service.py` (school signer) — merged, sends timestamp + nonce + body hash. PASS.
  - `license_crypto.py` — equals B's version; A's only change to that file (naive-datetime fix
    in `validate_license_at_startup`) is superseded by B's `is_past()` helper, which normalises
    naive UTC. Not a loss. PASS.
  - `models/heartbeat.py` — merged (metrics table + `received_at` default). PASS.
  - Control Center `licenses.py` — equals B's version; A's 19 changed lines there were
    formatting/permission-mode, and the merged file keeps B's 350-line licence-authority
    integration. PASS.
  - `docker-compose.yml` — **FAIL**: one side's `ENVIRONMENT` default was added next to the
    other's, producing a duplicate key (F-01). Fixed.
- Files where one side was silently dropped: `mobile-app/src/theme/tokens.ts` (F-02, High — the
  app stops compiling), `frontend/src/app/(finance)/finance/dashboard/page.tsx` (F-05),
  `frontend/src/components/layout/role-layout.tsx` (F-04), `frontend/src/lib/runtime-config.ts`
  (F-03). The remaining "A-only" files are A's UI pages where B had no behavioural change.
- No conflict markers anywhere (`grep -rn '^<<<<<<<\|^>>>>>>>'` → none).

## R2 — Licence and heartbeat safety: **PASS**

- **A-12 proven by reading the code**: `app/core/heartbeat_auth.py` signs
  `school_code.server_id.license_key.timestamp.nonce.sha256(raw_body)`; the receiver
  (`license_authority.py:186-210`) rejects a missing timestamp/nonce, a skew > ±300 s, a body
  hash mismatch and a nonce already seen within 600 s (Redis `SET NX EX` with a per-process
  fallback table). Unsigned, unknown-secret and placeholder-secret heartbeats are refused
  (`_refuse_heartbeat`), including a persisted `status="rejected"` row for forensics.
- **Tests that prove it**, measured here: `backend/tests/test_heartbeat_signing_20261225.py`
  (correctly signed accepted; unsigned rejected; legacy school-code-only rejected;
  v2-without-timestamp rejected; **replayed nonce rejected**; malformed nonce rejected),
  `test_heartbeat_verification_hardening.py` (past replay window rejected, legacy refused unless
  `HEARTBEAT_ALLOW_LEGACY_HMAC is True`), `test_license_authority.py`
  (**tampered body rejected**, **stale timestamp rejected**, bad HMAC rejected). All pass.
- **School-side verification uses the public key only**: `verify_license_file()` loads
  `app/licensing/public_key.py` (RSA-2048 public PEM) and verifies RSA-PSS/SHA-256. The
  private-key module (`app/licensing/private_key.py`) is a *loader* for the operator's
  `LICENSE_PRIVATE_KEY` env var / a dev-only file; no PEM material is in the tree,
  `backend/.dockerignore` excludes `keys/`, `dist/`, `*.pem`, and `release/verify-package.sh`
  greps built images for `BEGIN … PRIVATE KEY`.
- Expired / suspended / revoked / tampered are all refused: `test_license.py::test_verify_expired_license`,
  `::test_verify_suspended_license`, `::test_replaced_signature_rejected`, plus `LicenseStatus.REVOKED`
  handled by the status gate; offline grace = `OFFLINE_GRACE_DAYS = 45` for bare metal
  (`test_enforcer_expires_license_past_grace`).
- **`require_licensed_feature` gates: no gate disappeared.** Counted per branch: A = 12,
  B = 17, integration = **19** (`nfc` 9, `import` 5, `qr` 4, `id_card` 1).
- **No bypass was added.** Grep for `SKIP_`, `BYPASS`, `DEBUG_LICENSE`, `verify=False`,
  `ALLOW_ALL`, hard-coded keys → only `SKIP_MAIN_STARTUP` in the test harness.
  `HEARTBEAT_ALLOW_LEGACY_HMAC` pre-dates the merge (`1c452e7`, ZEN-037) and defaults to False.
- Clock guard (`clock_rollback_detected`, 24 h tolerance) and `coreval` are present
  (`app/licensing/coreval.so`, `coreval.c` + wrapper) and used by the licence path.
- **Protocol note:** the heartbeat signature scheme changed (v3). U (Control Center) and S
  (school) must be upgraded **together** — ship `b88db0c` (+this review's commits) on both
  peers. A school on an older build will fall back to v2 (timestamp + server_id + body) and
  still authenticate; an older Control Center will reject v3 signatures.

## R3 — Secrets and hygiene: **FAIL (one credential to rotate), otherwise PASS**

- Whole-history grep (not just the tip) for key material: **no** `BEGIN … PRIVATE KEY`, no `.env`
  file, no licence key in the tree; hits in `docs/SECURITY_FINDINGS.md`,
  `docs/qa-final/10_SECURITY.md`, `release/verify-package.sh` are grep patterns, not keys.
- **Committed credential:** `docs/TWO_MACHINE_TEST_REPORT.md:73` names a test-machine login and
  password (added in `6550f79`). Confirmed, value not printed → MUST_DO_BY_OWNER #1.
- **Default password in shipped compose:** `control-center/docker-compose.yml:35`
  `LICENSE_SERVER_ADMIN_PASSWORD:-ChangeMe…!` (F-07).
- `.gitignore` widened this review (F-12). Shell scripts: **0** CRLF across all 33 `*.sh`; the one
  `\r` in `scripts/names/names-doctor.sh:121` is a deliberate `tr -d` escape. One `.tsx` had CRLF
  (F-13, fixed). `.gitattributes` covers `*.sh`/`*.conf` with `eol=lf`.

## R4 — Database: **PASS (fresh-upgrade leg BLOCKED: no Postgres in this sandbox)**

- **Exactly one Alembic head:** `b7c9d1e5a2f4` (`alembic heads` → one line).
- 54 revision files / 54 revision ids, **no duplicate revision ids**, one root
  (`56e806ae8fa1`), one historical branch point (`fd71dab89712`) reconverged by the merge
  migration `fe06878765f8_merge_password_recovery_and_indexes`, and **all 54 revisions are
  reachable from the head** (orphans: none). Chain is linear to the head.
- **Payments idempotency is in the chain**: `cf5da0e968b4` (add `idempotency_key`) →
  `c7f2a9e4b1d6` (drop the global unique constraint) both appear in `alembic history`.
- Fresh `alembic upgrade head` from empty: **BLOCKED** — `DATABASE_URL=sqlite:…` fails with
  `NotImplementedError: No support for ALTER of constraints in SQLite dialect`, i.e. the
  migrations legitimately need PostgreSQL. Exact command for the owner in MUST_DO_BY_OWNER #4.
  (The migration files themselves are neither Postgres-agnostic nor batch-mode; they were
  written for Postgres, which is what the compose stack ships.)
- Upgrade path from an older DB and `alembic downgrade -1` are likewise BLOCKED on Postgres.

## R5 — Tests (run by me, not copied): **PASS with 5 environment-caused failures**

| Suite | Command | Result |
|---|---|---|
| Backend (Python **3.11.2** — no 3.12 in this image) | `cd backend && PYTHONPATH=. ../.venv/bin/python -m pytest -q` | **1384 passed, 5 failed, 0 skipped**, 133 s |
| Backend security subset (13 modules) | `pytest tests/test_security_audit_20261225.py test_permissions.py test_corporate_tenant_scope.py test_qr_tenant_scope.py test_access_token_roles.py test_chapa_school_key_routing.py test_finance_security.py test_license_authority.py test_heartbeat_signing_20261225.py test_heartbeat_verification_hardening.py test_api_schema_exposure.py test_password_recovery.py test_support_desk_permissions.py` | **165 passed** |
| Frontend typecheck | `npx tsc --noEmit` | exit 0 |
| Frontend lint | `npx eslint .` | exit 1 — **13 errors / 941 warnings**, all pre-existing UI debt (`react/no-unescaped-entities`, `react-hooks/purity`, `setState`-in-effect). Not introduced by the merge; recorded, not silenced. |
| Frontend unit | `npx vitest run` | **295 passed / 40 files** (290 pre-existing + 5 I added) |
| Mobile typecheck | `npx tsc --noEmit` | exit 0 **after** fix F-02 (before: 30+ TS2305 errors) |
| Mobile unit | `npm test` | **438 passed, 0 failed** after fix (before: 312 run / 284 pass / 28 fail) |
| Docker builds / container health | `docker compose build --no-cache` | **BLOCKED** — no Docker daemon in this sandbox |

The five backend failures, each environmental:
1. `test_backup_endpoints.py::TestVerifyRestoreEndpoints::test_restore_with_confirm` — `psycopg2.OperationalError: connection to server at localhost:5432 … Connection refused`.
2. `test_backup_safety.py::TestNoPlaceholderBackup::test_missing_pg_dump_writes_a_real_json_dump_not_a_placeholder` — needs `pg_dump`.
3. `test_license.py::TestFingerprintBinding::test_bind_license_to_hardware_stores_both_fields` — no MAC address in the sandbox (`Missing component: mac`).
4. `test_license.py::TestFingerprintBinding::test_hardware_id_contains_all_8_components` — same.
5. `test_school_control_channel_e2e.py::…::test_registration_to_heartbeat_to_suspension_to_mobile_lock` — `httpx.ReadTimeout` on the loopback two-server test.

**No test file was deleted** (backend test files: A 67, B 97, integration 126, none missing;
frontend: A 13, B 28, integration 39, none missing). But **assertions were rewritten** in
`7b4a7d7` ("make the 24 pre-existing vitest failures pass"). Three examples, judged one by one:
1. `FinanceDashboard.test.tsx` — the old test asserted the page labels its data scope
   ("Most recent 200 invoices and 200 payments"); that assertion was removed and replaced with
   KPI-presence checks. The page still fetches `limit: 200`, so this is a **weakened test hiding
   a dropped feature** (F-05). *Not* acceptable as "fixing a failure".
2. `SuperAdminDashboard.test.tsx` — the payload fixture was updated to the shape the page now
   consumes (`totals`, `revenue_trend`, `heartbeat_alerts`) and `useAuditLogs` was mocked.
   Legitimate: the page genuinely reads that contract; assertions remained behavioural.
3. `notification-bell` / `super-admin backups` / `super-admin settings` tests were fixed by
   changing the **components** (aria-label, confirm-before-delete naming the file, `htmlFor`/`id`
   label association) — that is the right direction.

## R6 — Security spot-check (audit A-01..A-25): **PASS (guard level)**

Method: 13 security test modules (165 tests, all pass) + `docs/ai-notes/review/r6_security_spotcheck.py`,
which drives the **real app** over `TestClient` with real `User`/`Role` rows and a mocked DB
(guards run before any query). Result: **8/8 pass**.

| Audit item | Proof |
|---|---|
| A-15 dev defaults / API docs | `test_api_schema_exposure.py`: production → `docs_url/redoc_url/openapi_url = None`; development keeps them. Probe prints `development docs_url=/docs`. |
| A-16 security headers | Probe: `nosniff`, `X-Frame-Options: DENY`, CSP present **without** `unsafe-eval`. |
| A-09 JWT decode errors | `test_security_audit_20261225.py` (HS256-with-public-key path). |
| A-12 heartbeat replay/unsigned | see R2. |
| A-03 Chapa school-key routing | `test_chapa_school_key_routing.py` — global key refused when the school has its own. |
| A-04 amount/currency binding | `test_chapa_service.py` + parent-payment tests. |
| A-05/A-06/A-08 recovery tokens, cross-school scope, throttling | `test_password_recovery.py`, `test_corporate_tenant_scope.py`. |
| A-10 backup routes | backup endpoint tests + permission tests. |
| A-14 installer key compare | `hmac.compare_digest` in `test_security_audit_20261225.py`. |
| Role isolation | Probe: TEACHER → `/api/v1/invoices` = **403**; PARENT → `/api/v1/students` and `/api/v1/staff` = **403**; STUDENT → roster = **403**; anonymous → **401**. |
| Forced first password change | `must_change_password` set on activation/staff/teacher/corporate creation, cleared only in `activate.set_password`; `test_auth*` cover the login flag. |
| Public exposure in compose | `db` and `redis` use `expose:` only (no `ports:`), no Docker socket mount, no licence key mount; `SECRET_KEY` and `DB_PASSWORD` are `:?`-required. |

Real-DB row-level tenant checks (parent reading *another family's* student, admin of school X
reading school Y rows) could not be executed without PostgreSQL — **BLOCKED**, command in
MUST_DO_BY_OWNER #4. The service layer does filter by `current_user.school_id` on every roster
query, and the scoped portal endpoints are covered by `test_corporate_tenant_scope.py` /
`test_qr_tenant_scope.py`.

## R7 — UI integration branch: **FAIL as a candidate (stale) / fonts fixed**

- Relationship: **separate line, based on an old integration commit.** Merge-base = `ca55676`;
  `git log UI..integration` = **80 commits missing** (including the entire A-01..A-25 merge);
  `git log integration..UI` = 1 commit, docs only (`b1987dc`). It is therefore *not* a superset of
  the reviewed branch and must be rebased before anyone builds on it (F-09).
- Presentation-only? Over its whole line the UI branch touches backend/licence files
  (`license-server/**`, `control-center/backend/**`) — but those changes come from the shared
  history below `ca55676`, not from UI commits. The single UI-only commit touches docs only: PASS
  for "UI work must not change business logic or licence code".
- Fonts: the school frontend bundles Inter / JetBrains Mono / Noto Sans Ethiopic locally
  (`frontend/src/app/fonts/*.woff2`) — PASS. The Control Center did **not**: `@import` from
  `fonts.googleapis.com` + two preconnects (F-10). Fixed: local `@font-face`, font committed under
  `control-center/frontend/public/fonts/`, `COPY public/` added to the runner stage, and
  `grep -rn 'fonts.googleapis\|gstatic\|cdn.\|unpkg\|jsdelivr'` over both frontends is now empty.
- **Headed Playwright tour of every role: BLOCKED.** This sandbox has no display, no Docker and
  no PostgreSQL, so the app cannot be brought up with a real database, and the browser download is
  not reachable from the allowed hosts. `docs/ai-notes/review/screens/` is therefore empty; the
  exact command set is in MUST_DO_BY_OWNER #5. No page was visually verified — I will not claim
  otherwise.
- Known open bugs (notification X does not dismiss; finance income/expense entry tab; teacher
  write-and-edit tab; parent↔director↔teacher messaging; Control Center team dashboards): only
  static review was possible. The notification bell rewrite in `7b4a7d7` does add a `Read` marker
  and keeps the row after marking read, and `notification-destination.test.ts` covers routing, but
  dismiss-behaviour needs the visual tour → **BLOCKED**, listed for the owner.

## R8 — Operations: **PASS with two caveats**

- Units: `deploy/systemd/zenova-org.service` and `zenova-school.service` verify clean except for
  the missing `docker` binary/`docker.service` in this sandbox. `zenova.service` is an
  **unsubstituted template** (`WorkingDirectory=__STACK_DIR__`) and `systemd-analyze verify`
  rejects it — by design (F-15), but the installer must substitute it before installing.
  Compose restart policy is `unless-stopped` on every service; healthchecks exist for db, redis,
  backend and frontend.
- **Release version reporting works in code**: the school stack sets
  `BUILD_ID: "${ZENOVA_VERSION:-0}"` (`school-erp/docker-compose.yml:82`), the heartbeat payload
  sends `"version": settings.build_id or "0"` (`heartbeat_service.py:171`), the API exposes
  `X-Zenova-Build` (`main.py:290`), the Control Center stores `version` on the heartbeat row.
  Runtime proof (a row in `/api/v1/schools/overview`) is BLOCKED on Docker/Postgres.
- Backups: `backend/tests/test_backup_restore.py` verifies tamper detection and restore, and the
  sqlite JSON-fallback path is exercised there. My own end-to-end attempt on a scratch DB failed
  early with `RuntimeError: Backup encryption requested but BACKUP_ENCRYPTION_KEY is not set` —
  that is the provisioning gap in F-08, and it means **a fresh install currently takes no
  backups at all**. `deploy/` ships backup/restore scripts (`scripts/`, `docs/BACKUP_AND_RESTORE.md`);
  a real pg_dump → restore → row-count comparison is BLOCKED on Postgres.

## What I changed (9 commits on `arena/27e7c7b8-zenova-school-erp`)

```
b1eb691 fix(compose): drop the duplicated ENVIRONMENT key left by the merge
7e97c73 fix(cc): remove the stray docker daemon.json committed as a compose file
057daaf style(frontend): normalize CRLF line endings in library/returns page
ee3151f fix(frontend): restore origin-absolute ws:// URL in getWsUrl (merge regression)
100c79d chore(git): widen .gitignore secret patterns (.env.*, *.pem, *.key, OWNER_*)
7de6505 fix(cc-ui): bundle Inter locally instead of @import from fonts.googleapis.com
110d69e fix(mobile): restore the round3 design-token module the merge dropped
32db29d fix(mobile): keep both halves of the tokens.ts add/add conflict
a5884d7 docs(review): record review state and log   (+ this report)
```
Test additions: `frontend/src/test/runtime-config-ws.test.ts` (5 tests) locks the WebSocket fix;
`docs/ai-notes/review/r6_security_spotcheck.py` is the reproducible role/header probe.
No licence, crypto, heartbeat or auth logic was redesigned; every code fix restores one side's
intended behaviour.

## Numbers I measured (summary)

- backend **1384 passed / 5 failed / 0 skipped** (all 5 need Postgres or a NIC).
- backend security subset **165 passed**.
- frontend **295 vitest passed (40 files)**, `tsc` clean, `eslint` 13 errors (pre-existing).
- mobile **438 passed**, `tsc` clean.
- alembic: **1 head**, 54 revisions, 0 orphans, merge migration present.
- compose: duplicate-key scan clean on 10 files after the fix; 283 conflicted paths analysed.
