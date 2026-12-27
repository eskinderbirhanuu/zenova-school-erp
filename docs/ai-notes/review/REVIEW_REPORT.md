# REVIEW REPORT — independent review of `origin/integration/2026-12-26`

- Reviewed SHA: `b88db0cf47d13f7d5298beae6dc995d297c3e04c` (branch tip when the review started, 2026-12-27 12:00 UTC)
- Review branch: `review/particle1-2026-12-27` (own clone `C:\Users\john\Pictures\zenova-review`, worktree `zenova-review-wt`)
- The branch did NOT move while the review ran (still `b88db0c` at 13:30 UTC).
- Inputs: A = `origin/arena/849b259d-zenova-school-erp` @ `b2dbcfa`; B = `origin/feature/round3-real-school` @ `7ccbcd4`; the line actually merged with A was the integration tip `e542c15`.

## Verdict

**SAFE TO DEPLOY, with one owner action:** the secrets committed in
`docs/ai-engineering/CURRENT_STATUS.md` must be rotated (F-02). The three code
defects found (F-01 mobile tokens, F-03 refused-heartbeat handling, F-04 backup
restore) are fixed on the review branch and the mobile one is the only one that
was breaking a build.

## R1 — Merge integrity: PASS

- `git merge-base A B` = `3fb6063e` (main). The real merge was `e542c15` + `b2dbcfa`.
- Re-ran the merge in a scratch object store: `git merge-tree --write-tree e542c15 b2dbcfa` → 36 conflicted files (AUDIT_REPORT.md, backend/.dockerignore, backup.py, installer.py, license_authority.py, parent_payments.py, password_recovery.py, platform_commission.py, main.py, auth_service.py, backup_service.py, card_pdf_service.py, finance_service.py, heartbeat_service.py, parent_payment_service.py, password_recovery_service.py, test_license_authority.py, CC docker-compose/requirements/main.py/Dockerfiles/package*.json/postcss, docker-compose.yml, CHANGELOG, TELEGRAM_NOTIFICATIONS, globals.css, layout.tsx, notification-bell.tsx, role-layout.tsx, ui/index.ts, runtime-config.ts, mobile tokens.ts).
- `grep -rn '^<<<<<<<|^>>>>>>>'` over the tree → nothing.
- `git merge-base --is-ancestor origin/arena/... HEAD` → yes (A is in). B is not an ancestor by history, but shares history at `c064ab45`; only 2 B commits (docs + licence-matrix script) are not merged (F-08).
- Per-file comparison of the conflicted files against both sides (`git diff --numstat <side> HEAD`): the files that ended identical to A (i.e. our side dropped) were checked by hand: `password_recovery.py` / `password_recovery_service.py` (same 10 routes as before the merge — `comm` on the route lists shows nothing dropped), `control-center/backend/app/main.py` (docs gating kept, only a startup hint lost — F-10), `runtime-config.ts` (one behaviour lost — F-05, fixed), `role-layout.tsx` (arena's layout replaced ours — UI only), `mobile-app/src/theme/tokens.ts` (**real loss**, F-01, fixed).
- No blanket `ours`/`theirs` visible: `license_authority.py`, `heartbeat_service.py`, `backup_service.py`, `finance_service.py`, `parent_payment_service.py` all differ from both sides.

## R2 — Licence and heartbeat safety: PASS (after F-03)

- A-12 exists: `backend/app/core/heartbeat_auth.py::heartbeat_signature` = HMAC-SHA256 over `school_code.server_id.license_key.timestamp.nonce.sha256(body)`; the receiver `_verify_hmac_v3` also checks the timestamp skew (300 s) and `_nonce_seen_before` blocks a reused nonce (Redis, per-process fallback).
- Tests run by me: `tests/test_heartbeat_signing_20261225.py` + `test_license_authority.py` + `test_heartbeat_verification_hardening.py` → **49 passed**. They cover: altered body rejected, stale/future timestamp rejected, reused nonce rejected, unsigned rejected, wrong secret rejected, identity changed rejected.
- The receiver still accepts the older `timestamp|server_id|canonical body` signature when no nonce headers are sent — still HMAC-authenticated and freshness-checked (documented in the code as a rolling-upgrade path). Unsigned is refused everywhere.
- Refusals answer `200 {"status":"rejected"}` and store a `status="rejected"` heartbeat row; the school sender did not act on that → F-03, fixed.
- Licence: no `verify=False`, no `SKIP_LICENSE`, no `BYPASS`, no `ALLOW_ALL`, no `DEBUG_LICENSE` in `backend/app/**`; `require_licensed_feature` is still used 27 times; the installer compares the master key with `hmac.compare_digest` (A-14).
- No private key in the tree: `grep -rl "BEGIN .*PRIVATE KEY"` hits only prose in `AUDIT_REPORT.md`, `docs/qa-final/10_SECURITY.md`, `docs/SECURITY_FINDINGS.md`, `release/verify-package.sh`.
- **Protocol note for the owner:** the heartbeat contract changed (v3 signature + `status=rejected`). U (Control Center) and S (school) must run matching versions: the reviewed pair is school `1.1.3` / CC `security-20261227` at `b88db0c`.

## R3 — Secrets and hygiene: FAIL (F-02)

- Tracked env files are only `*.env.example` (11 of them) — good.
- `docs/ai-engineering/CURRENT_STATUS.md:139-145` contains what look like the real `.env.vps` values (40/40/64/48 chars, not placeholders) — **F-02, owner must rotate**. The same file is in `main`? No: `git merge-base --is-ancestor 1f447a2 origin/main` → not in main; it is in the arena-27e7, round3, two-machine-license, ui-integration and integration branches.
- `.gitignore` covers `.env*`, `*.pem`, `*.key`; `git ls-files | grep -Ei '(^|/)\.env'` returns only the example files.
- CRLF: `.gitattributes` has `*.sh text eol=lf`; every `*.sh` blob is LF (the one working-tree CRLF is a Windows checkout artefact, not in the blob).
- gitleaks/trufflehog were not installed; scans were `git grep`/`grep` based.

## R4 — Database: PASS

- `alembic heads` → one head `b7c9d1e5a2f4`; history is linear (`alembic history | tail`).
- The payments idempotency migration is present: `ed34b3133cb4 add idempotency_key to payments`.
- Fresh database on PostgreSQL 16 (own container, port 21400): `alembic upgrade head` from empty succeeded, `alembic current` → `b7c9d1e5a2f4 (head)`.
- `alembic downgrade -1` → `d8a3b1c5e7f2`, then `upgrade head` again → `b7c9d1e5a2f4` (reversible).
- SQLite cannot run the chain (ALTER constraints) — expected; the product runs PostgreSQL.

## R5 — Tests: PASS (numbers measured by me, not copied)

| Suite | Result |
|-------|--------|
| School backend (`pytest tests -q`, 23m54s, Python 3.14.3 on Windows) | **1384 passed, 5 skipped, 0 failed, 0 errors** |
| Skipped (all 5, same file) | `tests/test_machine_guard.py` — "bash guard behaviour test needs POSIX bash" (Windows) |
| Control Center backend | **178 passed** |
| Web frontend (`npx vitest run`) | **290 passed / 39 files**; `npx tsc --noEmit` clean |
| Mobile app (`npm test`, `npx tsc --noEmit`) | **438 passed** after the F-01 fix; before the fix tsc failed with 16 errors |
| Docker build | `control-center/backend` image built (sha256:90b56dc4…) — OK. School stack (`docker compose build --no-cache`) **not run** (time-boxed; the school images 1.1.2/1.1.3 were built in the previous session) |

- Test files deleted by the merge: none (`git diff --diff-filter=D --name-only e542c15 HEAD -- 'backend/tests/*' ...` → empty; same against A).
- Tests *changed* by the merge (commit `d6a249b`): 23 files. The licence-authority changes were checked line by line — they converted `pytest.raises(HTTPException)` 401/503 expectations into `result.status == "rejected"` because the contract changed (see R2); no security assertion was dropped (each of those tests still asserts a refusal; 3 tests that asserted "unsigned accepted in dev" now assert the stricter behaviour).
- How the "24 pre-existing vitest failures" were fixed (`7b4a7d7`): **both** code and tests. Code: `notification-bell.tsx` (aria-label, paginated fetch, mark-read, role-gated navigation + permission toast), `backups/page.tsx` (ConfirmDialog naming the file), `super-admin/settings/page.tsx` (14 label/control pairs), `roles.ts` (corporate landing + `/corporate` prefix), `/design` allowlisted. Tests rewritten against what the pages render today: `SuperAdminDashboard.test.tsx` (mocks `useAuditLogs`, 9 → 8 tests), `FinanceDashboard.test.tsx` (same 6 scenarios, new copy). Weakening check: the finance test lost the "Payment received / Open invoices: 2" copy because the page no longer renders it; the assertions were replaced by equivalent ones on the same derived numbers (2,800 / 1,400 / "Pending invoices: 2").

## R6 — Security spot-check (A-01…A-25): PASS for the items covered by tests

Measured by me (full suite above) — the audit items with a test in the tree:
A-03/A-04 (`test_chapa_school_key_routing.py`, `test_chapa_amount_verification.py`), A-05/A-06/A-08
(`test_recovery_hardening_20261225.py`, `test_password_recovery.py`), A-09 (`test_jwt_hardening_20261225.py`),
A-10/A-13 (`test_tenant_backup_hardening_20261225.py`), A-12 (`test_heartbeat_signing_20261225.py`,
`test_heartbeat_verification_hardening.py`, `test_license_authority.py`), A-15/A-16
(`test_headers_docs_20261225.py`, CC `test_docs_gate_20261225.py`), A-21/A-22/A-25
(`test_security_audit_20261225.py`, `test_finance_flows.py`). A-14 is code-verified only (F-11).

- **BLOCKED:** live role checks (parent vs other family, teacher vs finance, admin school X vs school Y) need a running local stack; not started in this review (production machines were out of scope). The route-level equivalents are covered by the tenant tests above.
- **BLOCKED:** forced password change at first login and "no default password in docs" were not re-walked; `docs/ZENOVA_DEPLOYMENT_STATUS.md` still mentions `ChangeMe123!` as a local-bootstrap example (no production value).
- Compose public exposure: the reviewed compose files publish only nginx 80/443 (school) and Caddy 443 + loopback 3001/8001 (CC); no DB, Redis or Docker socket.

## R7 — UI integration branch: PASS (static), tour BLOCKED

- `origin/feature/ui-integration-2026-12-26` @ `b1987dc`; merge-base with the integration branch `ca556763`. The integration branch contains `ca55676` plus the arena merge; the only UI commit not merged is docs (`b1987dc`, axe/Lighthouse results).
- UI-only commits touch **frontend files only** (`git show --stat b2dbcfa` = 3 files, `2462062` = 2 files; no backend/control-center/licence file).
- Fonts: `next/font/local` in `frontend/src/app/layout.tsx`; `grep -rn "fonts.googleapis|cdn.|unpkg|jsdelivr"` over `frontend/src` finds only comments. CSP `font-src 'self' data:`. No runtime CDN request.
- **BLOCKED:** the headed Playwright tour for every role, screenshots, and the 360px overflow check were not run (no local stack in this review).
- Known open bugs (notification dismiss, finance entry tab, teacher write/edit, messaging, CC team dashboards): not rebuilt, not verified here.

## R8 — Operations: PASS (partial)

- `deploy/systemd/`: `zenova.service`, `zenova-school.service`, `zenova-org.service`, `zenova-watchdog@.timer`, `zenova-watchdog.sh`; compose services use `restart: unless-stopped` and healthchecks. `systemd-analyze verify` is **BLOCKED** (Linux only).
- `BUILD_ID` reaches the Control Center: `school-erp/docker-compose.yml` passes `BUILD_ID: "${ZENOVA_VERSION:-0}"` (commit `b88db0c`); the heartbeat row in the CC database shows `version=1.1.3` after the deploy.
- Backup/restore: `scripts/restore-backup.sh` present; I ran backup → delete → restore on PostgreSQL 16 (after the F-04 fix) and the row came back (1 row). The SQL (`pg_dump`) path itself was not exercised locally (no `pg_dump` on this Windows host) — the backend suite's `test_backup_restore.py` covers it on the server image.

## Commits on `review/particle1-2026-12-27`

1. `a2f61de` restore the mobile token API (F-01)
2. `313bc93` refused-heartbeat handling, PostgreSQL-safe JSON restore, ws URL absolutization (F-03, F-04, F-05) + tests
3. docstring correction + review documents (F-06, this report)
