# FINDINGS — all defects, sorted by severity

*Base audited: `licence-remote/particle1-2026-12-28` @ `54cc921` (see `BRANCHES.md` §4).
Every finding states its **evidence label**:
`CONFIRMED` = reproduced live against a running instance in this sandbox;
`CODE-ONLY` = read from source, not executed; `SUSPECTED` = indirect evidence.
No customer data, secrets or personal data appear in this file — only file/line and type.*

| ID | Sev | Title | Evidence |
|---|---|---|---|
| LIC-01 | Critical | One MAIN licence key activates unlimited machines | CONFIRMED |
| LIC-02 | Critical | Expired licence keeps working while the authority says "valid" | CONFIRMED |
| LIC-03 | Critical | Authority revoke is irreversible and has no in-app recovery | CONFIRMED |
| OPS-01 | Critical | Restore of every `pg_dump` backup fails (`psql --no-owner`) | CONFIRMED |
| OPS-02 | Critical | Backups fail out of the box (encryption on, key unset) | CONFIRMED |
| LIC-04 | High | Authority `reactivate` does not clear the school's cached suspend | CONFIRMED |
| LIC-05 | High | Heartbeat path mismatch → heartbeats silently dropped (404) | CONFIRMED |
| LIC-06 | High | Offline grace is anchored on a mutable DB column (resettable) | CONFIRMED |
| OPS-03 | High | Only `LICENSES_MANAGE` can restore — school admin cannot restore own backup | CONFIRMED |
| SEC-01 | High | Known-vulnerable Python deps (python-jose, ecdsa, pillow, dotenv) | CONFIRMED |
| SEC-02 | High | Frontend dependency tree: 1 critical, 7 high | CONFIRMED |
| UI-01 | High | Tigrinya absent, Amharic on 23% of pages | CONFIRMED |
| DATA-01 | High | No national-ID field; student photo is a URL with no upload endpoint | CONFIRMED |
| SEC-03 | High | MFA first-login trap: FINANCE/SUPER_ADMIN locked out with no self-service path | CONFIRMED |
| SEC-04 | High | Staff roster readable by 14 roles incl. AUDITOR/LIBRARY/CAFETERIA | CONFIRMED |
| SEC-06 | High | Control Center heartbeat is unauthenticated and trusts the caller | CONFIRMED |
| LIC-07 | Medium | Suspend/revoke reasons leak verbatim to end users | CONFIRMED |
| LIC-08 | Medium | Licence message states "expired" when only offline grace expired | CONFIRMED |
| LIC-09 | Medium | `initialize-main` not transactional: 500 after commit → permanent 409 | CONFIRMED |
| OPS-05 | Medium | Sync-status enum mismatch blinds health, metrics and backlog alerts | CONFIRMED |
| API-01 | Medium | 55 backend endpoints have no frontend caller | CONFIRMED |
| UI-02 | Medium | Director dashboard shows a fabricated enrolment trend | CONFIRMED |
| DATA-02 | Medium | No CLINIC role or clinic pages despite clinic requirement | CONFIRMED |
| SEC-05 | Medium | `localhost`/`127.0.0.1` licence URL silently disables remote verification | CODE-ONLY |
| BUILD-01 | Medium | 12 frontend ESLint errors committed | CONFIRMED |
| BUILD-02 | Medium | 2 backend + 6 Control-Center test failures | CONFIRMED (env-only: SUSPECTED) |
| UI-03 | Low | Excel import preview is a placeholder string, not a preview | CONFIRMED |
| UI-04 | Low | Dead-end UX on `/students/count` (404 used by UI code) | CONFIRMED |
| API-02 | Low | `is_view_only` is nullable with no default → `/auth/me` 500 (bare HTML) | CONFIRMED |

Positive results that must not be lost in the noise are in §3.

---

## 1. Detailed findings

### LIC-01 — One MAIN licence key activates unlimited machines  · **Critical** · CONFIRMED

* **Where:** `backend/app/api/v1/endpoints/installer.py` (`initialize-main` path),
  `license-server/app/api/…/licenses` (no per-machine binding state).
* **Repro:** machine A (port 9000, DB `zenova_db`) → `POST /installer/verify-license`
  (key `ZNV-M-…`, school `AUDIT-001`) → 200 → `POST /installer/initialize-main` → 201
  `SRV-3DD2BCBD9106`. Then **second, independent machine**: new empty database
  `zenova_db2`, new `SERVER_ID_FILE=/tmp/audit/server_id2.json`, same key → `verify-license`
  200 → `initialize-main` **201** `SRV-5ABE3AB877F3`, new school `856c1c5a-…`.
* **Actual:** the same MAIN key produces two fully-licensed, permanently-online installs.
  The authority keeps no "activated on machine X" record, so it cannot refuse the second
  activation (unlimited acts of piracy, and the second install is indistinguishable from
  the first in the Control Center).
* **Expected:** one activation per licence (or an explicit, audited seat count);
  a re-activation of an already-bound key must return a conflict with the machine that
  holds it, exactly as the *branch*-level check already does (409 for branch reuse).
* **Impact:** the entire commercial control of the product is bypassable by copying
  `licenses.key` + school code to another server. **This is the single biggest licensing
  hole found.**
* **Fix:** record `license_id → server_id, activated_at, last_seen` at activation;
  reject `initialize-main` when a different `server_id` is already bound unless the
  Control Center explicitly releases/migrates it; keep the branch-level 409 behaviour.
* **Effort:** M.

### LIC-02 — An expired licence keeps working while the authority says "valid"  · **Critical** · CONFIRMED

* **Where:** `backend/app/services/license_crypto.py` (cloud-verify branch overrides local
  `valid_until`), `backend/app/api/v1/endpoints/licenses.py` (status payload assembly).
* **Repro:** `update licenses set valid_until = now() - interval '1 day'`; drop the cached
  status (`redis-cli del license:status`); `GET /api/v1/licenses/status/current`.
* **Actual:** `{"status":"active","valid":true,"message":"License renewed by the licence
  authority","valid_until":"2026-12-28T…","days_remaining":0,"is_expired":true}` —
  **self-contradictory** — and `POST /students` still returns **201**.
* **Expected:** either the authority's dates are the only truth (then the local row must be
  refreshed so `is_expired` is false and the payload is consistent), or local expiry wins
  (then writes must 403). Today the response says both.
* **Impact:** a school that stops paying but whose authority record is not updated keeps
  full write access indefinitely; the UI simultaneously shows "expired" to the user, so the
  customer will dispute any block.
* **Fix:** on a successful cloud verification, persist the authority's `valid_until` into
  the local row before reporting; never emit `valid:true` together with `is_expired:true`.
* **Effort:** S.

### LIC-03 — Authority revoke is irreversible and has no in-app recovery  · **Critical** · CONFIRMED

* **Where:** `license-server` reactivate handler (rejects revoked), school side has no
  endpoint to re-key or recover.
* **Repro:** `POST :9001/api/v1/license/revoke` → school `status: revoked`, writes 403 →
  `POST :9001/api/v1/license/reactivate` → *"cannot be reactivated"*.
* **Actual:** the only recovery is DB surgery (`update licenses set key=…, status='ACTIVE'`),
  which this audit had to perform. There is no UI, no API, no support runbook in the repo.
* **Expected:** a documented, audited re-issue path (new key + `update-license` on the school)
  that works after a revoke.
* **Impact:** one mis-click in the Control Center bricks a paying school until an engineer
  edits the database by hand. **Support-cost and data-loss risk.**
* **Fix:** add an audited "re-issue licence" action (new key, revoke old, allow the school to
  accept it), plus `notifications` to the school; document the runbook.
* **Effort:** M.

### OPS-01 — Restore of every `pg_dump` backup fails  · **Critical** · CONFIRMED

* **Where:** `backend/app/services/backup_service.py:638`
  `subprocess.run([psql_path, "--no-owner", "--no-acl", "-f", sql_path, clean_url], …)`.
* **Repro:** create a backup (265.9 KB `pg_dump`), add a marker student, then
  `POST /api/v1/backups/{file}/restore {"confirm":true}`.
* **Actual:** `500 {"detail":"psql restore failed: …/psql: unrecognized option '--no-owner'"}`.
  `psql` does not accept `pg_dump`'s `--no-owner/--no-acl`; the options belong to
  `pg_dump`/`pg_restore`. The backup file is fine — **the restore path is dead**.
* **Expected:** restore works, or the deployment uses `pg_restore` for the archive format.
* **Impact:** the product advertises backup + restore; **in a disaster the school's data
  cannot be recovered through the product**. The nightly job produces files that the product
  itself cannot read back.
* **Fix:** drop the two flags from the `psql` call (or use `pg_dump -Fc` + `pg_restore`);
  add an integration test that restores a real `pg_dump` file into a real Postgres.
* **Effort:** S (fix) + M (test).

### OPS-02 — Backups fail out of the box  · **Critical** · CONFIRMED

* **Where:** `backend/app/config.py:146-147` — `backup_encrypt_enabled: bool = True`,
  `backup_encryption_key: str = ""`; `backend/app/api/v1/endpoints/backup.py:56-68`
  (no way to request an unencrypted backup over the API).
* **Repro:** fresh install, `POST /api/v1/backups` (super-user with `SETTINGS_MANAGE`).
* **Actual:** `500 … "Backup encryption requested but BACKUP_ENCRYPTION_KEY is not set;
  unencrypted backup removed"`, and `GET /backups/status` →
  `{"healthy":false,"reason":"last_backup_failed","last_success_at":null}`.
  The 3 AM scheduled job therefore fails every night and **no backup has ever succeeded**.
* **Expected:** either generate/require the key during install, or default the switch to
  `False` and warn loudly; never ship a default state in which the only backup feature fails.
* **Impact:** a school that believes it has nightly backups has **none**, and it only learns
  this when it needs them.
* **Fix:** default `backup_encrypt_enabled=False` (or auto-generate + store the key in the
  installer), expose `encrypt` in the request, and surface `backups/status` on the admin
  dashboard.
* **Effort:** S.

### LIC-04 — `reactivate` does not clear the school's cached suspend  · **High** · CONFIRMED

* **Where:** Redis key `license:status` (TTL 1800 s) in the status cache; the authority
  callback never invalidates it; `server_identities.remote_suspend` is not the state used
  for authority-issued suspends.
* **Repro:** authority `suspend` → school `status:suspended`, writes 403 → authority
  `reactivate` (`ok:true`) → school still `suspended` with the stale reason until the cache
  expires.
* **Actual:** up to **30 minutes** of avoidable read-only time after the authority releases
  the school; `remote_suspend` remained `False` throughout.
* **Expected:** a successful re-verification clears the cached status immediately.
* **Fix:** on any successful cloud verification, `del license:status` (or overwrite with the
  fresh result) and set `remote_suspend=False`.
* **Effort:** S.

### LIC-05 — Heartbeat path mismatch, heartbeats silently dropped  · **High** · CONFIRMED

* **Where:** `backend/app/services/control_center_service.py:28`
  `REPORT_PATH = "/api/v1/public/schools/heartbeat"` vs
  `license-server/app/main.py:190` `@app.post("/api/v1/heartbeat")`.
  (`backend/app/services/heartbeat_service.py:169` uses the *correct* `{base}/api/v1/heartbeat`
  — two heartbeats, two paths, one of them always wrong.)
* **Repro:** both requests with the same HMAC (`timestamp|server_id|canonical_json`,
  `X-HMAC-Signature`, `X-Server-ID`):
  `POST :9001/api/v1/heartbeat` → **200** `{"status":"received"}`;
  `POST :9001/api/v1/public/schools/heartbeat` → **404**.
  At every startup the school logs `Control Center rejected the heartbeat: HTTP 404`.
* **Impact:** when `ZENOVA_LICENSE_SERVER` points at the shipped licence server (the default
  in the compose/.env templates), the Control Center sees **no school telemetry at all**:
  no fleet view, no version/usage reporting, no last-seen. Nobody notices because it is a
  warning log, not an error.
* **Fix:** one constant for the heartbeat path (agree with the CC contract), fail the
  startup health check when the first heartbeat 404s, and add a CC-side alias
  `/api/v1/public/schools/heartbeat` for backward compatibility.
* **Effort:** S.

### LIC-06 — Offline grace is anchored on a mutable DB column  · **High** · CONFIRMED

* **Where:** `backend/app/services/license_crypto.py:1010-1050`
  (`offline_grace_start` set to `now()` on the first failed contact, persisted, and
  `grace_days = now - offline_grace_start`); `grace_period_enforcer.py:13-43`.
* **Repro:** with the authority down, set `licenses.offline_grace_start = now() - 40 days`
  (`vm` grace = 30 days) → status `expired`, writes 403 (**good**). Then
  `update licenses set offline_grace_start = NULL` → status `active`, writes 201 again.
* **Actual:** grace length is decided by a plain column any DB-level actor can rewrite
  (or an old backup can restore); a customer with write access to their own database can
  run offline forever by nulling the column on every failed check.
* **Expected:** the grace anchor is derived from data the customer cannot rewrite —
  a signed `.lic` with `last_verified_at`, or a hash-chained local ledger.
* **Fix:** record the anchor in the signed `.lic` (or a tamper-evident local file) and take
  the **minimum** of DB value and signed value; alarm when they disagree.
* **Effort:** M.

### OPS-03 — Only `LICENSES_MANAGE` can restore  · **High** · CONFIRMED

* **Where:** `backend/app/api/v1/endpoints/backup.py:112` (`restore_backup` dependency).
* **Repro:** school ADMIN: `POST /backups/{file}/verify` and `/restore` → **403**
  `"Missing one of: licenses.manage"`. Only after promoting the account to super-user did the
  call reach the backup service (and then fail per OPS-01).
* **Impact:** the school's own administrator cannot restore the school's own data; restore
  looks like a platform-operator privilege. Combined with OPS-01/OPS-02 this means **no
  school can restore anything, ever, by design**.
* **Fix:** require `SETTINGS_MANAGE` (same as create) or a dedicated `BACKUP_RESTORE`
  permission granted to school ADMIN; keep super-user override.
* **Effort:** S.

### SEC-01 — Known-vulnerable Python dependencies  · **High** · CONFIRMED

`pip-audit -r backend/requirements.txt` (run in the sandbox, `--no-deps`):

| Package | Version | Advisory | Fix |
|---|---|---|---|
| python-jose | 3.5.0 | `PYSEC-2026-4298` — asymmetric keys accepted in HMAC init (algorithm-confusion class; JWT forgery risk) | none published |
| ecdsa | 0.19.2 | `PYSEC-2026-1325` — Minerva timing attack on P-256 signing | none published |
| pillow | 13.0.0 | `CVE-2026-137940` — ImageMath INT32_MIN/-1 overflow | none published |
| python-dotenv | 1.0.1 | `PYSEC-2026-2270` — symlink-following `.env` rewrite | 1.2.2 |

* **Impact:** `python-jose` is the JWT library — the class of bug matters for session
  forgery if a public key is ever passed where an HMAC secret is expected. No exploit was
  written in this audit (see `NOT_TESTED.md`).
* **Fix:** pin `python-dotenv>=1.2.2`; replace `python-jose` with `PyJWT>=2.10` (or vendor the
  advisory patch); rebuild images weekly; add `pip-audit` to CI.
* **Effort:** S (dotenv) / M (jose swap).

### SEC-02 — Frontend dependency tree: 1 critical, 7 high  · **High** · CONFIRMED

`npm audit` in `frontend/`: 19 advisories (1 critical, 7 high, 11 moderate), all with fixes
available. Critical: **vite 8.0.0–8.1.6** (dev-server scope). High: `zod <4.6.6`,
`undici 8.0.0–8.12.1`, `js-yaml 4.0.0–4.3.1`, `parse5`, `postcss`, `browserslist`,
`brace-expansion`. `zod` and `undici` are runtime-reachable (validation / HTTP).
Control Center frontend: **0** advisories.
* **Fix:** `npm audit fix` in a dedicated PR after the i18n merge freeze; pin `vite` off the
  vulnerable range; add `npm audit --audit-level=high` to CI.
* **Effort:** S.

### UI-01 — Tigrinya absent, Amharic on 23% of pages  · **High** · CONFIRMED

Counted on the audited base (251 `page.tsx` files under `frontend/src/app`):

| Language | Marker present in |
|---|---|
| English | every page (default copy) |
| Amharic (`am:`) | **58 / 251 pages (23%)**, 68 files incl. components |
| Afaan Oromoo (`om:`) | 74 files (not a stated requirement) |
| **Tigrinya (`ti:`)** | **0 files** |

Per role (translated pages / total pages): admin 9/28, super-admin 11/21, finance 4/18,
director 3/16, registrar 2/13, teacher 3/13, student 2/8, parent 2/9, inventory 4/10,
installer 2/5, **hr 0/10, library 0/7, cafeteria 0/7, auditor 0/4**.
Mobile app: `src/i18n/index.tsx` types `Language = "en" | "am"` — no Tigrinya, no Oromo;
16 files carry `om:`, 3 carry `am:`.
* **Reality check:** the Tigrinya work exists only on `capy/i18n-ti-01…36` + `ti-mobile`
  branches (see `BRANCHES.md` §2.4) — i.e. **the feature the customer asked for is not in
  any shippable tree**.
* **Fix:** land one i18n lineage, then finish per-page dictionaries covering 100% of
  navigation + form labels for en/am/ti; add a CI check that fails on a hardcoded string in
  a page.
* **Effort:** L.

### DATA-01 — No national-ID field; photo is a URL with no upload endpoint  · **High** · CONFIRMED

* `backend/app/models/student.py` has `photo_url` (String(500)) and **no `national_id`
  column anywhere**; `StudentCreate` accepts `photo_url` only.
* `openapi.json` (358 paths / 441 operations) contains **no** upload/photo/image endpoint —
  grep for `upload|photo|image` in path names returns nothing.
* **Impact:** the mandated national ID cannot be stored or validated, and a registrar has to
  host the photo elsewhere and paste a URL; ID-card printing therefore depends on an
  external host, and there is no image validation/size limit.
* **Fix:** add `national_id` (unique per school, optional for under-18s), a
  `POST /students/{id}/photo` upload with MIME sniffing + size cap + re-encode, and surface
  both on the ID card.
* **Effort:** M.

### SEC-03 — MFA first-login trap  · **High** · CONFIRMED

* **Where:** `backend/app/core/constants.py:30` `MFA_REQUIRED_ROLES={SUPER_ADMIN, FINANCE}`;
  `backend/app/api/v1/endpoints/auth.py:839-878` (bootstrap endpoints).
* **Repro:** a freshly provisioned FINANCE user cannot log in: `POST /auth/login` returns an
  MFA challenge, and the only way in is the out-of-band bootstrap
  (`/auth/mfa/bootstrap/setup` → `/verify` → `/login` with **`mfa_code`**, not `code` —
  the wrong field name yields `422 VAL_001`). No UI path exists for a locked-out finance
  user who lost the device; recovery codes are only shown once at bootstrap.
* **Impact:** day-one lockout of every finance user; support ticket per user; and the
  field-name mismatch breaks any integrator following the obvious convention.
* **Fix:** an in-app "MFA lost device" flow for FINANCE (admin-assisted reset), accept
  `code` as an alias for `mfa_code`, and a first-login wizard that forces enrolment.
* **Effort:** M.

### SEC-04 — Staff roster readable by 14 roles  · **High** · CONFIRMED

* **Where:** `backend/app/core/permissions.py:67` `STAFF_STUDENT_VIEWER_ROLES` and
  `require_staff_viewer` (`:268`) — includes AUDITOR, LIBRARY, CAFETERIA, INVENTORY,
  ZENOVA_CARD_OFFICER, ZENOVA_SUPPORT, etc.
* **Repro:** each of ADMIN/DIRECTOR/REGISTRAR/AUDITOR/TEACHER/LIBRARY/HR/INVENTORY/CAFETERIA
  logged in with `GET /students` → 200 (see `role_matrix.json`).
* **Impact:** a cafeteria or library account can enumerate the full student roster
  (names, DOB, guardians) — over-exposure under any data-protection reading, and it
  amplifies any credential leak.
* **Fix:** split "viewer" into `student:read:basic` (name + section) vs
  `student:read:pii` (DOB, guardian, address, medical), and give the 14 roles only the first.
* **Effort:** M.

### SEC-06 — Control Center heartbeat is unauthenticated  · **High** · CONFIRMED

* **Where:** `control-center/backend/app/api/v1/endpoints/partners.py:174`
  (`POST /api/v1/public/schools/heartbeat`) — no HMAC check, rate limit per source IP only.
  The school already signs its heartbeat (`X-HMAC-Signature`, `X-Server-ID`,
  `timestamp|server_id|canonical_json`) but the CC never verifies it.
* **Repro (no credentials at all):**
  `POST http://<cc>/api/v1/public/schools/heartbeat`
  `{"school_code":"AUDIT-001","version":"9.9.9-spoof","server_id":"SPOOFED-SERVER-ID"}` →
  **200** `{"found":true,"school_code":"AUDIT-001","is_active":true,"license_status":"suspended",
  "features":{…},"control":{…}}`. Reading the customer back as the operator shows
  `version = 9.9.9-spoof` and `agent_server_id = SPOOFED-SERVER-ID` (attacker values
  persisted). 13 more anonymous beats were accepted in a row.
* **Actual:** anyone who knows (or guesses) a school code can
  1. make a switched-off school look **online** (`last_seen_at` refreshed) — the monitoring
     "online now" figure is therefore not trustworthy;
  2. overwrite the reported **version** and **server_id** (asset/inventory data integrity);
  3. append unbounded `heartbeats` rows (storage growth / cheap DoS);
  4. read back the school's **licence status and feature entitlements** (commercial data).
* **Expected:** verify the HMAC the school already sends (shared `HEARTBEAT_SECRET`/
  `SYNC_SECRET`), reject unsigned bodies, and answer with a minimal payload when the caller
  is not authenticated.
* **Impact:** the fleet dashboard and the remote-lock audit trail can be manipulated without
  any credential; the CC's "is the school alive?" signal is decorative.
* **Fix:** enforce the same HMAC verification the licence server already implements
  (`license-server/app/main.py:150-190` is a working reference), bind the body's `server_id`
  to the header, and record the signer in the heartbeat row.
* **Effort:** S.

### LIC-07 — Suspend/revoke reasons leak verbatim to end users  · **Medium** · CONFIRMED

`403 {"detail":"View only mode: changes are disabled (License rejected by license server:
License has been suspended)"}` — surfaced in the UI toast. Internal commercial/abuse notes
would appear here. **Fix:** map to a neutral user message ("Your school's subscription needs
attention — contact your administrator") and keep the reason in logs/CC only. **Effort:** S.

### LIC-08 — "License has expired" when only the offline grace expired  · **Medium** · CONFIRMED

With `valid_until` **699 days** in the future and grace exceeded, the API reports
`status:"expired"`, `message:"License has expired"`. Support will chase the wrong problem.
**Fix:** distinct `grace_exceeded` status and message; show `valid_until` explicitly.
**Effort:** S.

### LIC-09 — `initialize-main` is not transactional  · **Medium** · CONFIRMED

First run wrote the school/licence rows, then raised `PermissionError: '/data'` on the
server-ID file **after the commit**; every retry thereafter returned `409 CONF_001`
("already configured") and the install could only be recovered by dropping the schema.
**Fix:** write the server-ID file first (or inside the transaction), and make
`initialize-main` idempotent when the previous attempt left a partial state.
**Effort:** S.

### OPS-05 — Sync-status enum mismatch disables sync monitoring  · **Medium** · CONFIRMED

* **Where:** DB enum `syncstatus` has only `{PENDING, SYNCED, FAILED}`
  (`alembic/versions/73ccf4e21e6d_add_sync_queue.py`, model `app/models/sync_queue.py:17`),
  but three call sites filter on a value that does not exist:
  `health.py:63`, `metrics.py:98`, `platform_commission.py:159` —
  `SyncQueue.status.in_(["pending", "retrying"])`.
* **Repro:** any call to those paths →
  `psycopg2.errors.InvalidTextRepresentation: invalid input value for enum syncstatus: "retrying"`
  (observed live on the upgraded database and reproducible on a fresh one; `enum_range(NULL::syncstatus)`
  = `{PENDING,SYNCED,FAILED}` on both).
* **Actual:** every call site catches the exception and degrades silently:
  `GET /api/v1/health/` → `"sync": {"pending": -1, "last_synced_at": null}`;
  `GET /api/v1/metrics` → gauge `-1`; platform-commission view → `"Sync Worker": "unknown"`.
  The `pending > 100` backlog alert in `platform_commission.py` can therefore **never** fire.
* **Expected:** either add `retrying` to the enum (with a migration) or query the two values the
  enum actually has; a failing health sub-check should make `/health` non-green, not "ok".
* **Impact:** offline-sync backlog is invisible to operators; a school can accumulate an
  unbounded queue while every dashboard reports health. It also masks the `-1` sentinel as if
  it were a count.
* **Fix:** `ALTER TYPE syncstatus ADD VALUE IF NOT EXISTS 'retrying';` (or drop the value from
  the queries), replace the `except: return -1` with a real `degraded` status in `/health`, and
  add a test that asserts `pending` is a non-negative integer.
* **Effort:** S.

### API-01 — 55 backend endpoints have no frontend caller  · **Medium** · CONFIRMED

`/tmp/audit/backend_unused_paths.json` (from `openapi.json` × 269 distinct frontend paths):
`/nfc/assign`, `/notifications*` (7), `/auth/csrf-token`, `/licenses/status/current`,
`/parent-payments/*` (11), `/archive/*` (3), `/assignments`, `/periods` (3),
`/promotions` (2), `/purchase-requests` (2), `/journal-entries` (5), `/leave-*` (5), …
Note: the 7 "missing" frontend calls are covered by the dynamic `/reports/{module}` route
(false positive — do not report them as defects).
**Impact:** dead surface area that must still be secured and tested; several are
features the customer asked for (parent payments, promotions, notifications).
**Fix:** either wire a screen or delete the endpoint; add a contract test that lists
endpoints with no UI. **Effort:** M.

### UI-02 — Director dashboard shows a fabricated enrolment trend  · **Medium** · CONFIRMED

`frontend/src/app/(director)/director/dashboard/page.tsx:57-62`:

```ts
const enrollmentTrend = [
  { month: "Sep", students: Math.round(studentsCount * 0.7) },
  { month: "Oct", students: Math.round(studentsCount * 0.85) },
  { month: "Nov", students: Math.round(studentsCount * 0.95) },
  { month: "Dec", students: studentsCount },
]
```
i.e. the chart is **invented** from the current total (70/85/95/100 %), while the rest of the
dashboard is real. A director reading enrolments will draw false conclusions.
(The finance dashboard by contrast computes real aging buckets and a real payment feed —
`(finance)/finance/dashboard/page.tsx:156-210`.)
**Fix:** compute monthly enrolment from `students.admission_date`, or label the card
"illustrative". **Effort:** S.

### DATA-02 — No CLINIC role or clinic pages  · **Medium** · CONFIRMED

Page-group census: admin 28, super-admin 21, finance 18, director 16, teacher 13,
registrar 13, hr 10, inventory 10, parent 9, student 8, library 7, cafeteria 7,
installer 5, auditor 4 — **no clinic group**, and no `CLINIC*` role in
`app/core/constants.py`. The customer requirement lists Clinic as a role.
**Fix:** define the role, its permissions and the 3-5 clinic screens (visit, medication,
referral); or formally drop the requirement. **Effort:** M.

### SEC-05 — `localhost`/`127.0.0.1` licence URL silently disables remote verification  · **CODE-ONLY**

The licence client treats a loopback authority URL as "no authority", so a
misconfigured `.env` (a very likely copy-paste) turns off remote verification **without an
error** — the app then runs on the local DB row alone (which LIC-02/LIC-06 show is
customer-writable). **Fix:** refuse to start when `ENVIRONMENT=production` and the authority
URL is loopback, or log `CRITICAL` and show a banner. **Effort:** S.

### BUILD-01 — 12 committed frontend ESLint errors  · **Medium** · CONFIRMED

`npx eslint .` → 12 errors on the release base (log `/tmp/audit/eslint.log`); `tsc --noEmit`
is clean and vitest is 295/295. **Fix:** fix or explicitly disable per-rule with a comment;
make `npm run lint` a CI gate. **Effort:** S.

### BUILD-02 — 2 backend + 6 Control-Center test failures  · **Medium** · CONFIRMED (cause SUSPECTED env-only)

Backend 1397/1399, license-server 46/46, Control Center 247/253. The 6 CC failures cluster in
tests needing a live Postgres/Redis/network; the 2 backend failures need `fakeredis`-style
providers. **SUSPECTED** environment-only — must be confirmed in CI with the real stack before
being closed. **Fix:** run the suite against the compose stack in CI; mark environment
dependencies explicitly. **Effort:** S.

### UI-03 — Excel preview is a placeholder  · **Low** · CONFIRMED

`(registrar)/registrar/students/import/page.tsx` shows
`{ info: "Excel file selected — preview available after import" }` in the preview table —
the CSV branch has a real parser, the Excel branch does not. **Fix:** parse `.xlsx` in the
browser (or call `POST /students/import-preview-file`, which already exists). **Effort:** S.

### API-02 — NULL `is_view_only` crashes `/auth/me`  · **Low** · CONFIRMED

* **Where:** `backend/app/api/v1/endpoints/auth.py:670` (`UserResponse(...)`), DB column
  `users.is_view_only` is `is_nullable = YES` **and has no default** (`mfa_enabled` by
  contrast defaults to `false`).
* **Repro:** any user row created without `is_view_only` (portal accounts imported by SQL, an
  old row, a partially-applied migration) → `GET /api/v1/auth/me` returns
  **500 Internal Server Error** as a bare HTML page (not the JSON error envelope), because
  pydantic rejects `is_view_only=None` for a `bool` field.
* **Impact:** the profile endpoint — the first call every SPA makes after login — breaks for
  that user with no actionable message. Verified on parent and student portal accounts before
  the column was set.
* **Fix:** `is_view_only = Column(Boolean, nullable=False, default=False, server_default="false")`
  and coerce `None → False` in the response model; add a regression test that inserts a user
  without the field.
* **Effort:** S.

### UI-04 — `/students/count` returns 404  · **Low** · CONFIRMED

`GET /api/v1/students/count` → 404 while the UI computes counts client-side.
**Fix:** delete the call site or add the endpoint. **Effort:** S.

---

## 2. Bugs NOT found (things that are genuinely correct)

Recorded so the fix list stays honest and nobody "fixes" working code:

* **Payment idempotency** — replaying a payment with the same `idempotency_key` returns the
  same payment id; overpayment returns 400 ("would exceed invoice balance"); a missing
  `idempotency_key` returns 400; **8 concurrent 60-unit payments against a 100-unit invoice
  produced exactly one payment and `paid_amount=60.00`.**
  (`app/api/v1/endpoints/finance.py:233` guard.)
* **Suspend → read-only** — writes 403, reads 200, across `/students`, `/attendance/bulk`,
  `/students/import-excel`.
* **Clock rollback guard** — moving the clock **behind** the high-water mark yields
  `valid:false`, message "System clock is behind the last licence check", writes 403
  (`license_crypto.py:574-600, 834-849`).
* **Grace expiry** — beyond grace (30 days for `vm`) the app is read-only (`403`), and the
  4-hourly `grace_period_enforcer` job exists as a backstop.
* **Authority recovery** — with the authority back online and `offline_grace_start`
  cleared, status returns `active/valid` and writes resume, with `offline_grace_start`
  reset to NULL.
* **Offline `.lic` integrity** — a self-signed `.lic` (attacker RSA-2048, `valid_until`
  2099) is **rejected**, and a tampered payload is **rejected**, both with `coreval.so`
  present and absent (the Python fallback still verifies). Removing the native module does
  **not** disable licensing.
* **Bulk student import** — `POST /students/import-excel` (CSV) works: `dry_run` reports
  "3 row(s) would import, 2 row(s) failed" with per-row `kind: duplicate|invalid`; the real
  run imports 3, skips 2; wrong MIME → 400 "File must be .xlsx, .xls or .csv"; empty file →
  400 "CSV must have header + at least 1 row".
* **Performance at scale** — with **2 015 students** (2 000 inserted in 0.65 s):
  `GET /students?page=1&page_size=50` **24 ms**, `search=Perf` 18 ms,
  `/dashboard/overview` 29 ms, `/reports/admin` 27 ms, `/invoices` 11 ms — well inside a
  2-core/8 GB budget for 2 000 students.
* **Migrations, empty DB** — `alembic upgrade head` on an empty Postgres 16 reached
  `b7c9d1e5a2f4` with no errors; 54 migrations applied.
* **Migrations, UPGRADE path (was OPS-04, now verified PASS)** — a database created at
  `main`'s head (`ab1c2d3e4f50`, 43 migrations, 118 tables) with a seeded school + student was
  upgraded to the release head with the release tree's `alembic upgrade head`: **11 migrations
  applied** (`ffb62ad6668e` → `b7c9d1e5a2f4`) touching telegram-webhook secret, PO lines, GRNs,
  supplier payments/allocations, user preferences, remote-suspend persistence, created_at
  backfill, payment-idempotency constraint drop, `licenses.hardware_id` widening and heartbeat
  metrics. Result: head `b7c9d1e5a2f4`, 123 tables, **seed rows preserved**, new columns present
  (`users.preferences`, `server_identities.remote_suspend*`, `licenses.hardware_id = text`) and
  the release backend **boots against the upgraded DB** (`/health` 200, DB + Redis operational,
  protected route 401 without a token). Remaining recommendation: put this exact sequence in CI
  so a future migration cannot break it silently.
* **No private key in the repository** — `app/licensing/private_key.py` only *loads* the key
  from `LICENSE_PRIVATE_KEY` or `backend/keys/license_private.pem` (absent); the files that
  merely *mention* `PRIVATE KEY` are docs/scripts (`AUDIT_REPORT.md`,
  `docs/SECURITY_FINDINGS.md`, `docs/qa-final/10_SECURITY.md`, `release/verify-package.sh`).
* **Parent and student portals, and their scoping** — parent login works, `/parent-portal/dashboard`
  200 with the linked child, `/parent-portal/invoices` returns **only** the child's invoice
  (a decoy invoice for another student, `INV-2026-00003`, was invisible), `/parent-portal/profile`
  200, and a parent calling `/student-portal/finance` gets **404** (correct). Attendance is
  scoped too: a decoy absence inserted for another student was invisible to both the parent and
  the student, while the child's own absence was visible. Student portal: `/student-portal/dashboard`,
  `/student-portal/finance`, `/students/me` all 200.
* **Remote suspend / release via the Control Center** — CC `POST /licenses/1/suspend` →
  school start-up heartbeat applies the directive (`Remote control applied: license
  suspended`), status `suspended`, writes **403**; setting the licence back to `active` →
  school `active/valid`, writes **201**.
* **Control Center offline tolerance** — with the CC stopped the school logs
  `Control Center unreachable (ConnectError) — continuing without reporting`, stays `valid`
  and accepts writes (**201**): fail-open, as documented.
* **Control Center heartbeat HMAC** — the correct endpoint accepts the timestamped scheme
  `timestamp|server_id|canonical_json` with `X-HMAC-Signature` + `X-Server-ID`, rejects
  skew/replay (10-minute window) and logs the deprecated school-code scheme.

## 3. Severity spread

Critical 5 · High 11 · Medium 12 · Low 2 = **30 findings**
(within these, 29 CONFIRMED, 1 CODE-ONLY, 2 marked SUSPECTED sub-causes).
One earlier candidate (upgrade-path migrations) was **verified PASS** during the audit and moved
into §2 rather than being reported as a defect.
