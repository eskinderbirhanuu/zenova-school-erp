# ZENOVA — Full Audit Report

> **Scope:** End-to-end audit per the agreed plan (Claude session, 2026-12-25):
> priority order — (1) Registrar bulk import, (2) License enforcement, (3) security
> of license artifacts, then remaining roles. This report is updated as each area
> is audited and fixed.

> **Security audit (line-by-line, attacker-minded):** see
> [`docs/SECURITY_AUDIT_2026-12-25.md`](docs/SECURITY_AUDIT_2026-12-25.md) for the fixed
> findings (F-01 to F-13, A-01 to A-06, A-08 to A-10, A-12 to A-16, A-21, A-22, A-24, A-25) and the open items waiting for an owner decision (A-05b, A-06b, A-07, A-11, A-12b, A-17 to A-20, A-23; A-17, A-18 and A-23 are held).

**Status legend:** ✅ Fixed & tested · 🟡 Partially fixed (remaining work listed) · ⬜ Audited, queued

---

## Session 1 — 2026-12-25

### 1. Registrar bulk student import ✅

**Reported bug:** importing a file registers only ONE student at a time.

**Root cause (reproduced on a real DB, not just hypothesized):**
`student_service.bulk_create_students()` added every student to the session and
made ONE `db.commit()` at the end. Any single bad row (duplicate `student_id`,
FK typo, etc.) raised `IntegrityError` at commit → HTTP 500 → **every row was
lost**. Registrars then fell back to one-by-one registration, which matches the
reported symptom. Secondary issues: Excel numeric cells became `"251911000000.0"`,
datetime cells broke date parsing, Windows `\r` polluted values, and IDs were
generated in the endpoint *outside* the row transaction (a row failure wiped
earlier sequence reservations).

**Fixes:**
- `backend/app/services/student_service.py` — `bulk_create_students()` rewritten:
  - per-row SAVEPOINT (`db.begin_nested()`) → one failing row rolls back alone;
    all other rows survive and are committed once at the end
  - row validation: required fields, gender normalization (Male/F/MALE → male),
    date parsing, duplicate `student_id` inside the file, `student_id` already
    registered in the school, FK existence scoped to the tenant
    (grade_id / section_id / academic_year_id / branch_id)
  - sequence IDs generated inside the savepoint; every imported student gets a
    `STUDENT_CREATED` audit row (registration rule) and a QR code; sync enqueue
    per student (unchanged)
  - response now includes `imported`, `failed`, `errors` (strings, back-compat)
    and structured `error_details` [{row, student_id, first_name, last_name, error}]
- `backend/app/utils/excel.py` — `parse_excel()`:
  - CSV support (`.csv`, UTF-8 BOM, sniffed delimiters `;`/`,`/tab)
  - type-aware cells: floats → clean ints (`251911000000`), datetime cells → ISO
    date, `\r\n` and whitespace stripped — no more "gender is required" false
    failures from Excel
- `backend/app/api/v1/endpoints/students.py`:
  - `POST /students/bulk-import` and `POST /students/import-excel` now thin
    wrappers over the service (ID generation inside the transaction)
  - **NEW** `GET /students/import-template` — proper Excel template
    (the old page downloaded the full student *export* as "template")
- `frontend/src/app/(registrar)/registrar/students/import/page.tsx`:
  - template button now downloads the real import template
  - result panel shows Imported / Failed counters and a row-level error table
- **Tests:** `backend/tests/test_student_import.py` — 19 tests on a real
  in-memory SQLite DB: 20-row clean import with sequential IDs, one-bad-row
  isolation, in-file duplicates, already-registered detection, invalid FK
  isolation, gender/date/whitespace normalization, Excel cell artifacts, CSV
  `\r\n`/BOM/semicolon parsing. Existing `test_student_service.py` updated for
  the new lookups (mock `.first()` chains). **Suite: 563 passed** (2 pre-existing
  host-dependent failures in `test_license.py::TestFingerprintBinding`, see §3).

### 2. License enforcement ✅ (critical path)

**Bug 1 — Control Center rejected every key it generated (CRITICAL, verified):**
`generate_secure_license_key()` emits Base58 (contains lowercase letters), but
`verify_license_key_format()` required `[A-Z0-9]{24}`. Reproduced: **0/2000**
generated keys passed the check → every `/validate-public` call returned
"Invalid license key format" (HTTP 200, so the installer did not even fall back
to local validation) → **activation against a real Control Center always failed**.
- Fixed regex to the exact Base58 charset `[1-9A-HJ-NP-Za-km-z]` → **2000/2000** pass.
- Also fixed: duplicate `@router.get("")` route definition (second silently
  shadowed the first); `int(req.school_id)` crash when a school *code* string was
  sent (now ownership is compared only for numeric ids).

**Bug 2 — license-server silently bound fingerprints (CRITICAL):**
`license-server verify_license()` stored the request fingerprint when none was
bound — anyone who obtained a key could claim hardware binding and lock out the
real school. Binding now happens only via the authenticated `/activate` endpoint.

**Bug 3 — heartbeat authentication hardened:**
- School side no longer falls back to the well-known `"dev-heartbeat-secret"`;
  without `SYNC_SECRET` the heartbeat fails loud instead of leaking an
  unsigned channel.
- v2 HMAC signs `school_code.server_id.license_key` (replay-safe); the org
  accepts v2 + legacy school_code-only signatures during rolling upgrades.
- Org rejects unsigned heartbeats when a secret is configured (previously
  accepted with a warning).

**Test status:** `test_license_authority.py` (incl. heartbeat accept/reject)
and `test_license.py` pass except the 2 pre-existing host-dependent tests below.

### 3. Security of license artifacts ✅

Checked per the Claude session warning:

| Artifact | Tracked in git? | Verdict |
|---|---|---|
| `backend/app/licensing/private_key.py` | yes | **Safe** — it is a *loader* (env `LICENSE_PRIVATE_KEY` → gitignored `backend/keys/license_private.pem`); no key material embedded |
| `backend/app/licensing/embedded_key.h` / `public_key.py` | yes | **Safe** — RSA **public** key only |
| `backend/keys/` | no (gitignored) | ✅ correct |
| `k8s/secret.yaml` | yes | Safe — `stringData` intentionally omitted, imperative creation documented |
| `license-server/zenova_cloud.db` | **was tracked** | **Removed from tracking** + `.gitignore` rule added (`license-server/*.db`). Contents inspected: only local test rows ("Test School", trial keys, bcrypt hashes) — no production data. **Note:** the file remains in git history; purge with `git filter-repo` if history rewriting is desired. |

⚠️ **Action for the owner:** the public key embedded in the app is paired with a
private key only you hold. If `license_private.pem` was EVER committed or shared,
rotate the keypair (`backend/app/licensing/public_key.py` + `LICENSE_PRIVATE_KEY`).

### 4. Pre-existing known failures (not introduced here)

- `tests/test_license.py::TestFingerprintBinding::test_bind_license_to_hardware_stores_both_fields`
  and `::test_hardware_id_contains_all_8_components` fail on a clean checkout —
  they assert against the *host machine's* fingerprint values and are
  environment-dependent. Should be refactored to inject components.

### 5. Queued next (per plan, in order)

- ⬜ **Frontend build/type-check** — `node_modules` not installed in this sandbox;
  run `npm ci && npx tsc --noEmit && npm run build` and fix any issues (changed
  file: registrar import page only).
- ⬜ NFC assign/validate/print flows end-to-end (backend passes; need device-level test)
- ⬜ QR generation/scan end-to-end + print layouts (CR80 card size check)
- ⬜ Finance calculations deep audit (receipts, partial payments, export/print)
- ⬜ Per-role page audit: admin, student, teacher, director, finance, parent,
  super-admin/control-center/corporate
- ⬜ Unify `require_role` vs `PermissionChecker`; Alembic-only migrations (long-standing debt)
- ⬜ Backend HTTPException-in-services refactor (10+ services)

---

### Verification commands

```bash
cd backend && python -m pytest tests/ -q          # 563 passed (2 pre-existing env failures)
# frontend: npm ci && npx tsc --noEmit && npm run build
```

---

## Phase 2 — NFC + QR end-to-end (2026-12-25)

**Goal:** registrar/corporate NFC assign/validate and QR generate/scan buttons must work against the backend; human-readable IDs (STU-2026-00001) accepted everywhere; unified scan handles NFC UIDs *and* QR UUIDs; recent-assignments shows persisted data.

### Contract mismatches found (all fixed)
| Where | Was | Now |
|---|---|---|
| Frontend → `POST /nfc/v2/*` | sent `{card_uid, student_id}` → 422 on **every** assign | alias `model_validator` in `NfcAssignRequest` accepts `student_id/staff_id/staff_profile_id/parent_id/employee_id/entity_id` → `reference_id` |
| Frontend bulk assign | sent `entity_type/entity_id` rows | `BulkAssignItem` alias validator **and** `bulk_assign_cards` normalizes alias keys (defense-in-depth); errors include `reference_id` |
| `assign_*` services | stored caller-supplied ref directly → FK integrity errors on typos; accepted UUIDs only | resolve via `_resolve_student/_staff_profile/_parent/_employee` (UUID **or** human ID, school-agnostic by design of callers) → `409 Conflict "Student 'X' not found"` |
| `qrService.generate` | sent `{entity_type, entity_id}` vs backend `reference_type/reference_id` | alias validator on `QRGenerateRequest`; new `QRBatchGenerateRequest {student_ids[]}` |
| Registrar QR page | batch generate **impossible** (no endpoint) | `POST /qr/generate-batch` (school-scoped, reuses existing active QR, per-item errors, cap 200) → `{results, generated, reused, failed, total}` |
| Corporate qr-scan | called NFC scan with a QR payload → QR UUIDs unresolvable as card UIDs | `scan_nfc` falls back to `QRCode.uuid` lookup → `_scan_via_qr` (logs `NfcScanLog`, "(QR)" in message) |
| Recent assignments | client-only state, empty after reload | `GET /nfc/cards/recent?limit=` (school-scoped, 1–50) reading real card rows |
| Scan revocation check | status check was shadowed by my QR-fallback edit (regression caught by new test) | restored explicit `card.status != "active"` → "Card not found or inactive" |

**Regression caught by tests:** the QR-fallback edit originally dropped the inactive/revoked-card guard; `test_scan_inactive_card_fails` exposed it — fixed in `scan_nfc`.

### Test evidence
- NEW `backend/tests/test_nfc_qr_flows.py` — 22 tests, real in-memory SQLite: schema aliases, assign by human/UUID ID, unknown-target 409, cross-table UID uniqueness, audit row, bulk alias shape + partial failure + `reference_id` in errors, unified scan (card UID / QR UUID / unknown / **revoked**), batch QR (resolve / reuse / school-scope / unknown ID), recent-cards scoping. **22/22 pass.**
- `tests/test_nfc_v2_service.py` updated to model-aware mocks (resolver contract). 21/21 pass.
- Full backend suite: **585 passed / 2 failed** — only the pre-existing env-dependent `TestFingerprintBinding` (see Phase 1).

### Notes
- DB stores `uid_hash = sha256(f"{raw_uid}:{settings.secret_key}")`; UI shows 16-char truncated hash on purpose.
- Card PDF already CR80 (85×54 mm) front+back — verified, no change needed.

```bash
cd backend && /tmp/zv/bin/python -m pytest tests/test_nfc_qr_flows.py tests/test_nfc_v2_service.py -q   # 43 passed
cd backend && /tmp/zv/bin/python -m pytest tests/ -q                                                   # 585 passed, 2 pre-existing
```

---

## Phase 3 — Finance calculations deep audit (2026-12-25)

**Scope:** `finance_service.py`, `parent_payment_service.py`, finance schemas, finance/parent-payments endpoints.

### Critical bugs found & fixed
| # | Bug | Impact | Fix |
|---|---|---|---|
| 1 | `parent_payment_service._create_payment_journal_entry` passed `reference=` to `JournalEntry` (column doesn't exist) **and** omitted `entry_number` (NOT NULL) | **Every Chapa webhook crashed** after inserting the payment → rollback → online payments never completed | Rewrote JE: `entry_number=_next_sequence_number(db,"JE",school)`, auto-create default Cash/Receivable accounts, balanced Dr Cash / Cr Receivable lines, link `payment.journal_entry_id` |
| 2 | `process_chapa_payment` created payments for **any** validated status incl. `"failed"` | Money recorded for failed transactions (defense-in-depth; webhook handler already filtered `status=="success"`) | Non-success statuses → session marked `failed`, payload stored, `PaymentError` raised, no payment row |
| 3 | `finance_service.get_wallet` created Wallet **without `school_id`** (NOT NULL column) | `GET /finance/wallet/{id}` → IntegrityError/500 for every new wallet | `school_id` included |
| 4 | `record_payment` accepted **negative amounts** → reduced `invoice.paid_amount`; silently no-op'd on missing/other-school invoice while still booking the payment | Wrong balances + phantom journal | Schema `gt=0` + service guard; missing invoice → `404 NotFoundException` **before** any insert (reordered: validate → insert) |
| 5 | `wallet_transaction`: negative amount on "payment" **increased** balance (`-(-x)`); `transaction_type` accepted anything; period-lock checked *after* mutation | Balance corruption vector | `gt=0` + `_validate_type` validator + service `VALID_WALLET_TX_TYPES` + `_check_period` moved **before** mutations |
| 6 | Refunds unvalidated: `request_refund` accepted any amount (incl. > payment); `process_refund` could drive `invoice.paid_amount` **negative**; **no journal entry** for processed refunds | Books didn't reflect money returned; negative balances | Amount `>0` & `≤ payment.amount`; `paid_amount` floored at 0; new `_create_refund_journal_entry` (Dr Receivable / Cr Cash) |
| 7 | `create_invoice` checked student existence **after commit** → invoice committed then 404 (dangling rows); empty/negative lines allowed; notification hardcoded `$` | Orphan invoices; wrong currency | Student validated **before** insert; `lines` non-empty + non-negative; `ETB` in notification text |
| 8 | Invoice aging excluded `status="overdue"` invoices (parent portal marks them overdue) | Aging report blind to overdue bucket | Filter now `pending/partial/overdue` |
| 9 | Schemas had no amount constraints (`PaymentCreate`, `WalletTransactionCreate`, `FeeStructureCreate`, `FeeAssignmentCreate`, `ScholarshipCreate.value`, `BudgetItemCreate.planned_amount`) | Zero/negative money accepted at API edge | `Field(gt=0)` on all six |

### Left as-is (noted, non-blocking)
- Payment `payment_number` sequence race → unique constraint catches it as 500 (rare, acceptable).
- `trial_balance` includes original + reversal lines (nets correctly; totals inflated for reversed entries only).
- `create_fee_structure` allows duplicate (fee_type, class) rows — UI-level concern.

### Test evidence
- NEW `tests/test_finance_flows.py` — 26 real-SQLite tests: full/partial payments + balanced JE, negative/zero/overpay/missing-invoice rejections, idempotency, wallet school_id + top-up JE + overspend guard, invoice validation-before-commit, aging overdue bucket, Chapa success/failed/auto-account JE, refund full flow with reversal JE + paid_amount floor.
- Updated mocks in `test_finance_security.py`, `test_finance_service.py`, `test_parent_payment_service.py` for the new contract.
- Full suite: **612 passed / 2 failed** (pre-existing env-dependent `TestFingerprintBinding` only).

```bash
cd backend && /tmp/zv/bin/python -m pytest tests/ -q   # 612 passed, 2 pre-existing
```

---

## Phase 4 — UI/UX: theme engine + role polish (2026-12-25)

**Goal (from the user's ZENOVA_UIUX_THEMES_PROMPT):** professional, calm, token-first themes with
Auto as the default; every page usable at 390px and AA-contrast in every theme. Additive only —
backend/auth untouched except one small read-only student self-service endpoint.

### Delivered (commits cbd2a84 → ba48e25)
- **Theme engine**: `lib/themes.ts` registry + `ThemeProvider` + no-flash inline script
  (data-theme + .dark before first paint; localStorage-only — no migration).
- **9 themes as pure token blocks**: Auto (default), Light, Dark, High contrast, Frosted (glass),
  Paper, Graphite (dark), Carbon (dark), Slate. Reduce-effects + prefers-reduced-transparency
  fallbacks; dark presets toggle .dark for legacy dark: utilities.
- **Surfaces**: ThemeToggle on every role shell + login; AppearanceSettings gallery (token-generated
  previews) in Admin → Settings and on the dev-only `/design` gallery page (not in nav).
- **ETB money fix**: 8 finance/cafeteria pages rendered `$` → shared `formatCurrency` (Br) +
  tabular-nums.
- **Role polish**: login theme toggle + reserved announcements strip; parent payments sticky mobile
  "Pay now" bar + theme-aware StatusBadge; teacher grade-entry Enter/↑/↓ keyboard nav; attendance
  theme-aware status colors; director KPI icons fixed centrally in KPICard (dark: variants, all 29
  call sites); registrar NFC/QR pages on PageHeader/StatusBadge/EmptyState.
- **Student digital ID**: new `GET /students/me` + license-gated self-service `POST /students/me/qr`
  (reuse-first, tenant-scoped; route declared before /{student_id}); profile page rewritten on real
  data — mock John Doe fallback removed; CR80-style digital ID with QR.
- **Director approvals inbox**: pending leave requests widget with inline approve/reject.
- **Finance reconciliation**: read-only `GET /finance/reconciliation` (billed vs allocated vs
  collected vs journal cash; mismatch codes with exact differences) + `/finance/reconciliation`
  page + nav entry.
- **Registrar import**: "Download failed rows" CSV (UTF-8 BOM, quoted) + theme-aware results.
- **WebGL/3d note**: Three.js backgrounds are not mounted anywhere (dormant) — no lite-mode work
  needed; recorded in UI_PLAN.md.

### Verification
- Backend: **620 passed / 2 pre-existing** (new: 5 router tests for /students/me, 3 reconciliation).
- Frontend: tsc clean; next build green (232 pages); vitest **29/29** (8 theme-engine tests).
- Blocked: Playwright per-theme screenshot matrix + axe runs (no display in this sandbox); the
  `/design` page is the prepared target. Docs: DESIGN_SYSTEM.md, UI_PLAN.md, UNDERSTANDING.md.

## Phase 5 — Backup & Restore round (2026-12-25)

### What was broken (REALWORLD_ADDENDUM §F)
1. **No restore function at all** — backups could be created/downloaded but never restored.
2. **Placeholder dumps** — without `pg_dump` installed, the "backup" was a JSON file with
   table names and **zero rows** (unrestorable fiction).
3. **Credentials over plain HTTP** — cloud upload sent access/secret keys over `http://`.
4. **No integrity check** — manifest had no checksum; a corrupted backup looked identical to a good one.

### What was built
- **Real JSON dump** (`zenova-json-backup` v1): every table, every row, columns+row counts,
  ISO-encoded values; used whenever `pg_dump` is unavailable. Manifest entries now carry
  `format` + `checksum_sha256`.
- **`verify_backup(filename)`**: exists → checksum vs manifest → full test-restore into a
  throwaway in-memory DB (real app schema) with per-table row counts. Reasons:
  `file_missing|checksum_mismatch|unknown_json_format|empty_file|json_restore_failed`.
- **`restore_backup(filename, confirm=True)`**: refuses without explicit confirm; takes a
  **pre-restore safety snapshot** first; DELETE-first restore with row-level tolerance
  (`loaded._skipped`); post-restore health check (core row counts + journal balance).
  Encrypted `.age`/`.gpg` handled via `age`/`gpg` decryption; `.sql` via `psql` (PG-only).
- **`backup_status()`**: healthy = newest backup ≤ 24 h; rides along in every heartbeat
  payload (`backup_status`) so the Control Center can alert on staleness. Never fails a heartbeat.
- **API**: `GET /backups/status`, `POST /backups/{filename}/verify`,
  `POST /backups/{filename}/restore` (body `confirm`, `LICENSE_MANAGE` permission,
  `BACKUP_VERIFIED`/`BACKUP_RESTORED` audit entries with who/when/snapshot).
- **CLI**: `backend/scripts/restore_backup.py` (`--list`, `--verify`, `--yes` gate).
- **HTTP guard**: cloud upload refuses credentials over `http://` unless
  `backup_cloud_allow_http` is explicitly true.
- **Frontend**: admin Settings → **Backup & Restore** card — health banner (red when
  stale/none), backup list with Verify badge, Download, Restore with type-`RESTORE`
  confirmation dialog; design tokens only, solid surfaces.
- **Docs**: `docs/RECOVERY_RUNBOOK.md` (formats, health rules, DR checklist, offsite rules).

### Two subtle bugs caught by tests before they shipped
1. **Snapshot collision**: pre-restore snapshot in the same second overwrote the backup
   being restored (timestamp granularity) → filenames now carry microseconds.
2. **Verify restored into an empty schema** → every table was "missing in target" and the
   test-restore silently loaded nothing → verify now creates the real app schema first.

### Verification
- Backend: **636 passed / 2 pre-existing** (new: 11 service tests in test_backup_restore.py,
  5 endpoint tests in test_backup_endpoints.py — full create→verify→wipe→restore→health cycle).
- Frontend: tsc clean; build green (232 pages); vitest 29/29.
- `.gitignore`: `backend/app/data/` + `backend/data/` (backups never in git).

## Phase 6 — Debt round (2026-12-25)

### Scope re-survey (much was already clean)
- **HTTPException-in-services**: **0 occurrences** — the services layer already raises domain
  exceptions (`BadRequestException`, `NotFoundException`, `PaymentError`, ValueError/RuntimeError).
- **Alembic-only migrations**: **43 revisions**, single base/head, no `create_all` in runtime
  code (the only hit is the backup verifier's throwaway in-memory DB, which is correct usage).
- **require_role**: defined but used **nowhere** — dead parallel auth API.

### What changed
1. **Unified authorization gates** — 5 inline `if not has_permission(...)` 403 blocks converted
   to the canonical `require_permission(...)` dependency pattern (behavior-identical: the
   superuser short-circuit inside `has_permission` makes `not is_superuser and not has_permission`
   ≡ `require_permission`):
   - `parent_payments.py` — refund approve + process (FINANCE_ENTRY)
   - `password_recovery.py` — emergency token (LICENSE_MANAGE) + audit list (AUDIT_VIEW)
   - `report_cards.py` — card generation (STUDENT_VIEW); the positive conditional branch stays
2. **Dead helpers removed**: `require_role`, `has_any_role`, `has_all_roles` from
   `app/core/permissions.py` (zero call sites in app/ and tests).
3. **Debt-regression guards** (`tests/test_auth_patterns.py`, 5 tests):
   - no inline `if not has_permission(` gates in endpoints (locked)
   - dead role helpers stay removed (locked)
   - services never import fastapi (locked)
   - Alembic chain: exactly one base, one head, no dangling down_revisions (locked)
   - no `create_all` outside the backup verifier (locked)
4. **Test fix**: `test_phase3_security.py` fixture user now sets `is_view_only = False`
   (MagicMock attribute was truthy → accidental view-only bypass in the test); the
   blocked-for-parent test now exercises the unified `require_permission` check directly.

### Verification
- Backend: **646 passed / 2 pre-existing** (TestFingerprintBinding, env-dependent).
- No frontend changes this phase.

## Phase 7 — Live preview integration round (2026-12-25)

Running the full stack in the sandbox preview (Next.js :3000 → proxy → FastAPI :8000,
SQLite demo DB, fakeredis, mock Control Center on :8100) surfaced three integration
bugs the earlier lax static cross-check had missed:

1. **GET /finance/reconciliation 404** — route lived at `/reconciliation` (finance.py
   router has no prefix) while the frontend/docs call `/finance/reconciliation`.
   Route moved to the contracted path; HTTP-level route test added.
2. **/activate/reset-password dead flow** — page POSTed a path that doesn't exist, and
   its license-key-only contract was deliberately removed from the backend (account-
   takeover vector). Frontend migrated to the recovery-code flow
   (`POST /activate/recovery/reset`), page asks for the admin-issued Recovery Code.
   Security design preserved, page revived.
3. **GET /auth/recovery/codes missing** — page listed codes but no endpoint existed;
   added on top of the existing `list_recovery_codes()` service (masked prefixes only).

Verification (through the preview): login/session cookies, MFA bootstrap + TOTP login
flow (FINANCE role requires MFA — works end to end), `/auth/me`, `/finance/reconciliation`
(full contract), `/auth/recovery/codes`, `/students/me`, dashboard/overview, settings.
License cloud-verified via mock CC → NFC/QR/import/ID-card features unrestricted.

### Demo environment (sandbox only, not repo config)
SQLite demo DB (`backend/data/demo.db`, gitignored): 117 tables, super admin + demo
license + ZENOVA Demo Academy (8 grades/16 sections/12 subjects/8 teachers/24 students
+24 parents/5 staff). fakeredis on :6379; mock license server on :8100. Backend: 648
passed / 2 pre-existing; tsc clean; vitest 29/29.
