# Independently Verified Findings

**Method:** each ID was re-checked against the current working tree; route claims were re-tested by
walking the constructed FastAPI app in declaration order (293 static routes). Statuses below are this
audit's verdict, not a copy of the previous register.

## 1. Canonical findings (ZEN-001 … ZEN-038)

| ID | Prior status | Independent verdict | Evidence |
|---|---|---|---|
| ZEN-001 | OPEN (HIGH) | **FIXED — verified** | `students.py:112` declares `/students/export-excel`; the parameterized `/students/{student_id}` is at `:134`. Full scan: 0 shadowed routes. |
| ZEN-002 | OPEN → stale note | **FIXED — verified** | `licenses.py:81` `/licenses/device-changes` precedes `:98` `/licenses/{license_id}`. |
| ZEN-003 | OPEN | **FIXED — verified** | `teachers.py:72` `PATCH /teachers/me` precedes `:115` `/teachers/{teacher_id}`. |
| ZEN-004 | OPEN (intermittent) | **FIXED — verified** | `control-center/backend/app/services/audit.py` orders by `created_at.desc(), id.desc()` with a ZEN-004 comment; monotonic tiebreaker present. |
| ZEN-005 | OPEN (HIGH) | **FIXED — verified (dirty tree)** | `control-center/backend/app/config.py:63-87` refuses production start for `ChangeMe123!`, other defaults, `CHANGE_ME…`, or <12 chars. |
| ZEN-006 | OPEN (MEDIUM) | **OPEN — confirmed** | `auth.py:323` `register()` restricts role to PARENT/STUDENT and validates password strength, but still accepts `data.school_id` with no school existence, licence, invite or email verification. |
| ZEN-007 | SHIPPED (T-15) | **FIXED — verified** | `auth_deps.py:51-62` computes outside-network; `main.py:289-298` warns on proxy misconfig; `permissions.py:232` applies view-only after the superuser check. |
| ZEN-008 | SHIPPED (T-16) | **FIXED — verified** | `frontend/src/lib/session-roles.ts` exists; `proxy.ts:94-95` derives roles from the signed HttpOnly token, not the cookie. |
| ZEN-009 | PARTIAL | **PARTIAL — measured** | 255 controls in 78 files still lack `id`/`aria-label`; 117 `<label>` elements lack `htmlFor`; `aria-invalid` appears once. The 12 screened pages remain clean; the backlog is real. |
| ZEN-010 | SHIPPED (T-11) | **FIXED — verified** | 14 `EmailStr` uses in schemas; 21 `type="email"` inputs. `LoginRequest.email` remains `str` by design (employee-ID sign-in). |
| ZEN-011 | OPEN (MEDIUM) | **FIXED — verified** | `navigation.ts:52,53,58,89` link `/platform/admin`, `/platform/services`, `/super-admin/backups`, `/admin/password-recovery`. |
| ZEN-012 | OPEN (HIGH) | **FIXED — verified** | Backups page imports `ConfirmDialog` and renders it (`page.tsx:113`); delete is no longer immediate. |
| ZEN-013 | OPEN (LOW) | **OPEN — confirmed** | `rate_limit.py` still does `get` → `setex`/`incr` (read-modify-write race); auth limits still `fail_closed=True`. |
| ZEN-014 | SHIPPED (T-13) | **FIXED — verified** | `requirements.txt:8` `python-jose>=3.4.0,<4.0.0`; `auth_service.py:140-147` pins one algorithm per attempt and catches `JOSEError`. Advisory note in the prior register still applies (no fully clean jose release). |
| ZEN-015 | OPEN (HIGH) | **FIXED — verified** | `finance_service.py:339-343` validates the student before any write; line validation at `:300-328`; single commit at `:364`. |
| ZEN-016 | OPEN (MEDIUM) | **FIXED — verified** | `schemas/finance.py:159` `amount: Decimal = Field(gt=0, max_digits=15)`. |
| ZEN-017 | SHIPPED | **FIXED — verified** | `installer.py:46-52` `_require_strong_password`, called at `:183`, `:250`, `:331`. |
| ZEN-018 | CLOSED by decision | **CLOSED — accepted** | Models intentionally platform-scoped; `test_corporate_tenant_scope.py` pins the role gate. Product decision, not a defect. |
| ZEN-019 | OPEN (LOW) | **FIXED — verified** | `schemas/settings.py` declares a typed payload with `model_config = {"extra": "forbid"}`; the endpoint stores `model_dump()`. |
| ZEN-020 | PARTIAL | **PARTIAL — confirmed** | `nfc_v2.py:32` rate-limits 60/min/IP, but `nfc_v2_service.py:426/435/444` still returns `"This card belongs to {school}…"` for registered vs generic for unknown. |
| ZEN-021 | PARTIAL | **PARTIAL — confirmed** | Only `feature_chapa` and `feature_push` exist (`config.py:132,134`; `features.py:12-13`; `use-features.ts:22`). Six AGENTS.md modules still have no flag. |
| ZEN-022 | INFO | **CONFIRMED (INFO)** | 50 migrations; exactly **3** no-op downgrades (`3f5a9c1d2e4b`, `b4c5d6e7f8a0`, `fe06878765f8`); single head `g7h8i9j0k1l2`. |
| ZEN-023 | INFO | **PARTIALLY CORRECTED** | Several contradictions are now resolved in docs/code (Next.js version, caching, migration heads). Remaining gaps are documentation-only and outside this task's change scope. |
| ZEN-024 | INFO | **CONFIRMED (INFO)** | 244 `page.tsx` files, **37** of them in the `(legacy)` group; `RouteReachability.test.ts` documents the deliberate gate. |
| ZEN-025/026/027 | FIXED | **FIXED — accepted** | Mobile UX fixes present; tests referenced by the prior register exist. Not re-executed here (mobile suite out of scope). |
| ZEN-030 | CLOSED, not reproduced | **CLOSED / sets result in `18`** | Control Center suite run this session; see `18_FINAL_REGRESSION_RESULTS.md`. |
| ZEN-031 | OPEN (INFO) | **OPEN — confirmed** | `license-server/app/main.py:90` still `@app.on_event("startup")`; no `lifespan=` migration. |
| ZEN-032 | OPEN (LOW) | **OPEN — confirmed** | 6 `utcnow()` calls remain across LS + CC tests. |
| ZEN-033 | OPEN → mitigated | **FIXED — verified** | `config.py:22-29,176-222` rejects placeholder/short `SYNC_SECRET`; `license_authority.py:214-245` also refuses placeholder/absent secret with 503 in production. |
| ZEN-034 | INFORMATIONAL | **PARTIAL — confirmed** | `staff.ts` clears on logout (`:34,:94`) but `verifyStaffToken()` (`:129-143`) never calls `clearStoredStaffToken()` on `"rejected"`. |
| ZEN-035 | RESOLVED | **RESOLVED — verified** | `29_AUDIT_INDEX_MASTER.md` documents the real inventory; the 7 phantom Stage-A reports remain absent and are correctly marked as never delivered. |
| ZEN-036 | OPEN (LOW) | **OPEN — confirmed** | `control-center/backend/app/config.py:55` still `if len(self.super_admin_password) < 12: sys.exit(1)` unconditionally, while `:19` documents a hash-only mode that ignores the plaintext. |
| ZEN-037 | OPEN (MEDIUM) | **OPEN — confirmed** | `license_authority.py:93-103` returns `True` for `HMAC(school_code)` before any server-ID/timestamp/body binding; persisted fields come from the unsigned payload. |
| ZEN-038 | OPEN (LOW) | **OPEN — confirmed** | `:112-120` predicate `abs(now-ts) > SKEW and (now-ts) > WINDOW` — a far-future `ts` makes the second clause negative, so it passes. |
| ZEN-039 | withdrawn | **WITHDRAWN — verified** | All four cited endpoints and delegations exist (`queries.ts:976,984`; `api.ts:280,296`; `finance.py:273,390`). |

### Counts

| Verdict | Count |
|---|---|
| Fixed (verified in tree) | 19 |
| Closed by decision / resolved audit artifact | 3 (018, 030, 035) |
| Partially fixed | 4 (009, 020, 021, 034) |
| Informational, still true | 3 (022, 023, 024) |
| **Open defects** | **7** (006, 013, 031, 032, 036, 037, 038) |
| Withdrawn (not canonical) | 1 (039) |

## 2. Group findings (SEC / DB / API / FORM / A11Y / INF / REL / INT)

| ID | Verdict | Evidence |
|---|---|---|
| SEC-1 / DB-1 | **OPEN** | No `ROW LEVEL SECURITY`, `CREATE POLICY` or `row_security` anywhere in code or migrations. Tenancy is application-layer only. |
| SEC-2 | **OPEN** | 6 workflows; no `pip-audit`, `npm audit`, `gitleaks`, `trivy` or `safety` step. |
| SEC-3 | **FIXED via ZEN-033** | See above. Production now 503s on placeholder/absent secret, and `Settings.validate()` refuses placeholders at startup. |
| SEC-4 | **ACCEPTED TRADE-OFF** | `nginx-org.conf` proxies `/api/v1/` to `http://backend` internally; TLS terminates at nginx. Document as LAN-only trust. |
| SEC-5 | **OPEN** | Login and MFA login share the `login` bucket; `LOGIN_RATE_LIMIT`/`MFA_LOGIN_RATE_LIMIT` allow env tuning but not separate keys. |
| SEC-6 | **INFO — accepted** | `backend/app/licensing/coreval.so|.exp|.dll` are unauditable binaries. Provenance hashing is a release-process task. |
| API-1 | **OPEN** | `PaginatedResponse{items,…}` (`core/pagination.py`) coexists with plain-array endpoints; **27** `unwrapPaginated` call sites in `queries.ts`. |
| API-2 | **WITHDRAWN** | Alias of ZEN-039. |
| FORM-1 | **OPEN** | `bulk_import_students(data: list[dict])` — a `{students:[…]}` body is 422; the raw list is undocumented in the UI contract. |
| FORM-2 | **OPEN (low)** | No client-side schema validation layer; server-only errors. |
| FORM-3 | **PARTIALLY FIXED** | Document upload enforces MIME allow-list and 10 MB cap (`students.py:496-516`); the JSON bulk import has no row-size cap. |
| FORM-4 | **OPEN** | `ZENOVA_LICENSE_SERVER` vs `LICENSE_SERVER_URL` dual naming still bridged only in compose. |
| FORM-5 | **INFO** | Shared limiter bucket documented for CI via env overrides. |
| A11Y-1 | **OPEN** | No axe/jest-axe anywhere in `frontend/package.json` or tests. |
| A11Y-2 | **OPEN (partial)** | Legacy pages still use placeholder-as-label; measured backlog in ZEN-009. |
| A11Y-3 | **OPEN** | Only 2 `aria-live` regions in `components/dashboard` + `components/ui`. |
| A11Y-4 | **OPEN** | `components/auth/mfa-flow.tsx` has no focus trap; only state/phase logic. |
| A11Y-5 | **NOT ASSESSED** | Web palette contrast needs a rendered page; no browser session was run. |
| INF-1 / REL-2 | **OPEN (ops)** | DHCP backend drift → nginx 502 until reload. No static lease or DNS-based upstream in compose. |
| INF-2 | **OPEN — verified** | `deploy/nginx.cc.conf:33-34` sets frame/nosniff but **no CSP**; school and org configs do set CSP (`nginx.conf:48`, `nginx-org.conf:56`). |
| INF-3 | **OPEN — verified** | `school-erp/` still contains the legacy compose + PHP setup wizard that contradict the Docker deploy model. |
| INF-4 | **OPEN — verified** | `deploy.sh` performs no post-load image-ID check; only `e2e-verify.sh`/`setup-fcm.sh` inspect containers. |
| INF-5 | **OPEN** | No centralized monitoring/alerting; health endpoints only. |
| REL-1 | **FIXED — verified** | Both stacks use `start_period: 60s` for the backend healthcheck (`docker-compose.vps.yml:96`, `docker-compose.cc.yml:66`). |
| REL-3 | **OPEN — verified** | No deploy script copies `.next/static` into the standalone output. |
| REL-4 | **ACCEPTED** | Redis restart clears cache/ratelimits; acceptable at school scale with the documented runbook. |
| INT-1..4 | **OPEN/PARTIAL** | Dual license authority modes remain config-pinned; see `11`. |
