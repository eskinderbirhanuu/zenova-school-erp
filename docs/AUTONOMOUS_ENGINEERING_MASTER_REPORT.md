# ZENOVA — Autonomous Engineering Master Report

**Session:** 2026-12-10
**Branch:** `feature/mobile-design-audit-cleanup`
**Scope of this record:** what was inspected, what was changed, what was verified by
running something, and what is still open. Anything not executed is listed as
NOT VERIFIED — no claim in this document is based on reading code alone.

---

## 1. Method

1. Read the current source tree, not the older audit documents. The existing
   `docs/ai-review/*` files are dated (2026-08-22 … 2026-09-21) and several of
   their findings are already fixed in the code; they are treated as leads, not
   as facts.
2. Before changing anything, recorded the state of the working tree
   (`git status`, `git diff`) so no user work was overwritten.
3. Built a repeatable page inventory from source (`scripts/page-audit.mjs`).
4. Ran the real gates: backend pytest, frontend `tsc`, Alembic revision graph.
5. Fixed only defects that were confirmed in code, and added a regression test
   for each one.

---

## 2. Architecture (verified against source)

| Component | Path | Entry point | Port |
|---|---|---|---|
| School ERP backend | `backend/` | FastAPI, `/api/v1` | 8000 |
| School ERP frontend | `frontend/` | Next.js App Router | 3000 |
| Control Center (company) | `control-center/` | FastAPI + Next.js | 8000 / 3000 |
| License server | `license-server/` | FastAPI | 8001 |
| Mobile app (APU) | `mobile-app/` | Expo / React Native | – |
| Deployment | `deploy/` | `deploy.sh`, compose files, nginx | 80 / 443 |

Modes are selected by `ZENOVA_APP_MODE` (`school` | `org`). The school stack is
`deploy/docker-compose.vps.yml` with `deploy/.env.vps`.

---

## 3. Page inventory (measured, not estimated)

Command: `node scripts/page-audit.mjs` (CSV) or `node scripts/page-audit.mjs --summary`.

The script reads every `frontend/src/app/**/page.tsx`, follows local component
imports up to two levels (so pages that delegate their data work are not counted
as empty), and looks for API calls, query hooks, forms, tables, loading states,
empty states, error handling, toasts and hardcoded arrays.

| Status | Pages | Meaning |
|---|---|---|
| WORKING | 153 | Data call + loading state + empty state |
| PARTIAL | 48 | Data call + loading state, no empty-state branch found |
| REDIRECT | 32 | Route alias or guard (`redirect()` only) |
| NO-DATA-CALL | 11 | No data call found |

The 11 NO-DATA-CALL pages are 10 static public pages (`/about`, `/careers`,
`/cookies`, `/documentation`, `/license`, `/press`, `/privacy`, `/terms`,
`/unauthorized`, plus `/installer/school`) and `/(corporate)/corporate/setup`.
The public pages are legitimately data-free. `installer/school` and
`corporate/setup` need a follow-up review before they are called complete.

`grep` over `frontend/src` found **no** `TODO`, `FIXME`, `href="#"`,
`onClick={() => {}}`, or mock-data marker in application code. The only
"coming soon" strings are the feature-flag path (`useFeatures`), which is the
documented dormant-feature behaviour, and the placeholder dashboard widget.

---

## 4. Defects fixed this session

### F-1 (P1, multi-tenant) — `payments.idempotency_key` was globally unique

**Confirmed in:** `backend/app/models/payment.py`, migrations `6c759f002a02`
(unnamed constraint) and `cf5da0e968b4` (`uq_payments_idempotency_key`).

The column declared `unique=True` **and** the table declared
`UniqueConstraint("school_id", "idempotency_key")`. The column flag is a
*global* index, so the second school to use the same client key (for example
`invoice-1`, natural in every school) failed its insert with `IntegrityError`
and the API answered 500 instead of returning that school's own payment.

**Fix**
- `models/payment.py`: removed the column-level `unique=True`; uniqueness is the
  tenant-scoped `uq_payments_school_idempotency_key` only.
- New reversible migration `c7f2a9e4b1d6_drop_global_payment_idempotency_unique.py`
  (revises `b3c4d5e6f7a8`) drops any single-column unique constraint on
  `payments.idempotency_key` (both historical names), re-creates the
  tenant-scoped constraint if it is missing, and is idempotent. SQLite is
  skipped because it cannot drop constraints in place.

### F-2 (P2, finance integrity) — concurrent duplicate payment

`record_payment` checked idempotency with a read, then inserted. Two concurrent
requests could both pass the check. The insert now catches `IntegrityError`,
rolls back, and returns the payment that won the race (FIN-001).

### F-3 (P1, tenant isolation) — `assign_fee` accepted foreign references

`assign_fee` validated the fee structure's school but inserted the supplied
`student_id` and `academic_year_id` unchecked, so a school could attach a fee to
another school's student. It now validates both against `school_id`, and rejects
non-positive amounts unless the assignment is waived (FIN-002).

### F-4 (P1, licensing) — hardware fingerprint was not stable

**Confirmed by running it:** `get_machine_fingerprint()` returned different
values in the same process. Every Windows component (machine UUID, disk serial,
BIOS UUID, last boot time) ran a fresh `wmic` subprocess with a 5 s timeout, so
on a busy machine the call sometimes timed out and sometimes did not.

Real impact: a license bound at activation no longer matched the next
verification, and the TPM software fallback could not decrypt data it had just
sealed (its AES key derives from this fingerprint). It also caused the
intermittent failure of `test_bind_license_to_hardware_stores_both_fields`.

**Fix** (`backend/app/services/license_crypto.py`)
- `_run_probe()` caches each OS probe for the process lifetime (`lru_cache`),
  including a failed probe.
- `_windows_query()` falls back from `wmic` to PowerShell CIM, because Windows 11
  24H2 removed `wmic`.
- `_first_value_line()` centralises header/blank-line parsing.

### F-5 (P1, honesty) — inbound sync claimed success without applying data

`POST /sync/receive` recorded the payload in `sync_inbound` and answered
`{"received": true, "count": n}`, which reads as "replicated". The domain tables
are not updated: `apply_sync_payload()` has no per-table apply registry (this is
SYNC-001 in `docs/ai-review/00_MASTER_FINDINGS.md`, still open).

**Fix:** the response now states the truth —
`{"received": true, "count": n, "applied": false, "note": "…apply registry not implemented."}`
— and the contract test asserts it. The apply registry itself is **not**
implemented; see Remaining Work.

---

## 5. Verification (commands actually run)

| Check | Command | Result |
|---|---|---|
| Frontend types | `cd frontend && npx tsc --noEmit` | **exit 0**, no errors |
| Page inventory | `node scripts/page-audit.mjs --summary` | 244 pages, table in §3 |
| Migration graph | `cd backend && python -m alembic heads` | single head `c7f2a9e4b1d6` |
| New finance regressions | `pytest tests/test_finance_tenancy_regressions.py` | **9 passed** |
| Fingerprint stability | `pytest tests/test_fingerprint_stability.py` | **5 passed** |
| License suite | `pytest tests/test_license.py` | **86 passed** (was 85 passed + 1 failed) |
| Sync contract | `pytest tests/test_sync_signature_contract.py` | **17 passed** |
| Finance suite | `pytest tests/test_finance*.py tests/test_payment*.py …` | **112 passed** |
| Backend, full | `pytest tests -q` | **943 passed, 0 failed** (10m 04s) |
| Frontend, full | `cd frontend && npx vitest run` | **27 test files passed, exit 0** |

Before this session the same command reported **927 passed, 2 failed**:
`test_bind_license_to_hardware_stores_both_fields` (F-4, now fixed) and
`test_sqlite_engine_shared_between_threads` (an environment flake that passed in
isolation and did not reproduce in the final run).

A defect found during the session: the first migration I wrote reused the id
`d4e5f6a7b8c9`, which already belonged to
`d4e5f6a7b8c9_add_device_change_requests.py`. Alembic reported
`CycleDetected`. The file was renamed to the free id `c7f2a9e4b1d6`; `alembic
heads` then reported a single head.

---

## 6. Documentation corrections

- The existing `docs/ai-review/*` findings are partly stale. Fixed in code and
  still listed as open there: FIN-001 (now fixed), FIN-002 (now fixed),
  SEC-002 (sync endpoints are school-scoped in the current code), SEC-001
  (atomic Lua counter + fail-closed auth limits are in the current code).
  Still open: SYNC-001 (no apply registry), API-001 (upload size/sniffing
  centralisation), ORG-001 (dynamic departments/roles), DASH-001 (capability
  contract), DB-001 (model-vs-database drift check in CI).

---

## 7. Remaining work (prioritised, evidence-based)

1. **SYNC-001 — inbound apply registry (P1).** Implement a per-table apply
   registry with validation, transactions, idempotency and an explicit conflict
   policy, or keep the honest `applied: false` contract and remove inbound sync
   from any "working" claim. *Code change, no external blocker.*
2. **Empty states on the remaining 48 pages (P2, UX).** These call the API and
   show a loading state but no empty-state branch was detected. Triage before
   editing: list pages that use the shared `DataTable` already render
   `EmptyState`, and form pages such as `(admin)/admin/students/register` have
   no meaningful empty state. The detector is copy-based, so it also has false
   misses — `(finance)/finance/ar-aging` was flagged in the first measurement and
   turned out to be correct already. Run `node scripts/page-audit.mjs` and read
   the page before changing it.
3. **`test_dependency_regressions.py::test_sqlite_engine_shared_between_threads`
   (P3, flaky).** Passes in isolation, failed in one full run. It is an
   environment/ordering issue on Windows, not a product defect; it needs a
   deterministic fixture.
4. **API-001 upload hardening (P2).** Centralise streamed size limits and
   content sniffing; several upload routes bypass the current middleware.
5. **ORG-001 / DASH-001 (P2, design).** Departments/roles and widget eligibility
   are still code-defined. Move to data-driven, versioned contracts.
6. **Browser QA — done on 2026-12-11, see §9.** Docker Desktop was down when
   the earlier sections were written; it was started in the next session and the
   deployed stack was then exercised in a real browser. Earlier runtime claims
   in this report that came from pytest, tsc and Alembic only are now backed by
   live checks for the login and dashboard path.

---

## 9. Deployed-stack verification (2026-12-11)

Both images were rebuilt from the current source (`zenova/backend:latest`,
`zenova/frontend:latest`, Next 16.2.9) and run with
`deploy/docker-compose.vps.yml` behind nginx on `https://localhost`.

**Defects found and fixed**

1. **URL-encoded credentials.** `DB_PASSWORD` in `deploy/.env.vps` contains `@`.
   Compose interpolates it raw into `postgresql://`, so the host became
   `ssw0rd@db` and every request returned 500. `backend/app/config.py` now
   percent-encodes the userinfo of `database_url`/`redis_url` before use
   (idempotent, Redis empty-user safe). Test:
   `tests/test_config_url_password_encoding.py` — 5 passed.
2. **Migration `c7f2a9e4b1d6` could not run on PostgreSQL.** The `try/except`
   around `op.drop_constraint` left the transaction aborted. Rewritten to use
   `pg_constraint` and `op.execute`; confirmed applied on the real database.

**What ran**

| Check | Result |
|---|---|
| Backend, full | **950 passed**, 0 failed (3m 37s) |
| `scripts/qa-openapi-sweep.py` (149 parameterless GETs, admin session) | 109 × 200, 20 × 403, 7 × 400, 6 × 404, 7 × 422, **0 × 5xx** |
| Health and assets over nginx | `/health/live` 200, `/login` 200, `/runtime-config.js` 200, JS chunk 200 |
| Live browser login (Playwright) | `/login` renders; login 200; `/auth/me` 200; lands on `/admin/dashboard` with real rows |

The 403/400/404/422 results were each read and attributed to a role gate, an
unlinked portal profile, or a required query parameter — no defect behind them.
The single console 401 in the browser is the pre-login `/auth/me` probe.

**Still open from this round**

- Two `Content-Security-Policy` headers are sent (nginx and `next.config.ts`).
  Harmless today; one owner should be chosen.
- **Fixed during this round**: the dashboard KPI cards showed hardcoded
  `+12% / +3 / +18%` trend badges. They were literal props in
  `kpi-grid-widget.tsx`, not values from `DashboardService`. The props are
  removed (the other dashboards already omit unbacked trends); `tsc --noEmit`
  exits 0 and the frontend image was rebuilt.
- The sweep covers only parameterless `GET` routes. Write paths and routes that
  need parameters are still covered by pytest alone.

---

## 8. Notes for the next session

- `deploy/docker-compose.vps.yml` keeps `${VAR:?required}` guards on
  `SECRET_KEY`, `DB_PASSWORD` and `REDIS_PASSWORD`. Never replace these with
  defaults or literals: that is how a production secret ends up in git. Local
  runs use `deploy/.env.vps`, which is gitignored.
- The page audit is reproducible: run `node scripts/page-audit.mjs` after UI
  changes and compare the counts.
- Every fix in §4 has a regression test. Run those four files first when
  touching finance, licensing or sync.
