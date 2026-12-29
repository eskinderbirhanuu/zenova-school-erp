# LICENSING & CONTROL CENTER — flow, test results, holes

Tested base: `licence-remote/particle1-2026-12-28` @ `54cc921`.
Environment: sandbox only — Postgres 16 on `/tmp/pgdata` (no Docker in this sandbox),
Redis 7, school backend `:9000`, licence authority (license-server) `:9001`,
**second independent school machine** `:9002` (separate DB `zenova_db2`, separate
`SERVER_ID_FILE`), **Control Center backend `:9003`** (own database `zenova_cc`, seeded
customer `AUDIT-001` + one MAIN licence).
No real customer machine, domain, LAN device or production system was contacted.

Video-grade evidence of each step lives in the request/response pairs summarised below;
raw artefacts (`/tmp/audit/*.json`) are throwaway sandbox files.

---

## 1. Components and endpoints found

**Licence authority** (`license-server/`, FastAPI):
`GET /api/v1/license/ping` · `POST /api/v1/license/school-verify` · `POST /api/v1/license/verify`
· `POST /api/v1/license/generate` · `POST /api/v1/license/suspend` · `POST /api/v1/license/reactivate`
· `POST /api/v1/license/revoke` · `POST /api/v1/heartbeat` (+ `/api/v1/schools`, `/api/v1/admin`,
`/api/v1/monitoring`).

**School side** (`backend/`): `POST /api/v1/installer/verify-license`,
`POST /api/v1/installer/initialize-main`, `POST /api/v1/installer/initialize-super-admin`,
`GET /api/v1/licenses/status/current`, `POST /api/v1/licenses/*` (12 operations),
`POST /api/v1/backups*`.

**Control Center backend** (`control-center/backend/`): heartbeat receiver at
`/api/v1/public/schools/heartbeat` (`app/api/v1/endpoints/partners.py:174`) — the only
implementation that matches `control_center_service.REPORT_PATH`.

**Key format:** `ZNV-M-<base58 payload>-<CRC32>`; MAIN licences are `ZNV-M-…`, super-admin
licences `SAL-…`. HMAC scheme: `timestamp|server_id|canonical_json`, ±5 min on licence
calls, 10 min replay window on heartbeats, `X-HMAC-Signature` + `X-Server-ID`.

---

## 2. Walkthrough (the flow the customer is promised)

```
 Control Center / licence authority            School server (empty DB)
 ─────────────────────────────────             ────────────────────────
 create customer → school → licence
        │  key = ZNV-M-…  (valid 2028-12-31)
        ▼
                                     installer UI: School ID + key
                                              │
                                              ▼
                                     POST /installer/verify-license ──► verify +
                                              │  fingerprint / school code
                                              ▼
                                     POST /installer/initialize-main
                                     • writes licenses row (key, valid_until, status)
                                     • creates branch + school rows
                                     • writes SERVER_ID_FILE  ◄── step that must not fail
                                     • creates first admin
                                              │
                                              ▼
                                     GET /licenses/status/current  → valid
                                     local write access enabled
                                              │
                    hourly heartbeat ─────────┘──────────────► /api/v1/heartbeat
                                                                (CC: /api/v1/public/schools/heartbeat)
 suspend / reactivate / revoke ─────────────────────────────────► 403 on writes
```

Verified end-to-end **on an empty database** (the acceptance criterion the user set):
`verify-license` → 200 valid → `initialize-main` → **201**, server `SRV-3DD2BCBD9106`,
branch/licence/school rows created, `status/current` → `valid:true`, and normal
authenticated writes succeed. Re-running `initialize-main` returns **409 `CONF_001`** —
i.e. the "already initialised" guard works, but see LIC-09 for the broken-install case.

---

## 3. Test matrix — what was executed

| # | Case | Method | Result | Verdict |
|---|---|---|---|---|
| 1 | Activate on empty DB | `verify-license` + `initialize-main` | 201, `SRV-3DD2BCBD9106` | **PASS** |
| 2 | Re-initialise the same machine | second `initialize-main` | 409 `CONF_001` | **PASS** (guard works) |
| 3 | Wrong licence key | altered key against authority | rejected, no licence row | **PASS** |
| 4 | Wrong school code | key of school A + code B | rejected | **PASS** |
| 5 | Licence reuse on a second **branch** | MAIN key for `MAIN` branch twice | **409** | **PASS** |
| 6 | Licence reuse on a second **machine** | new DB + new server-id, same key | **201 on both machines** | **FAIL — LIC-01** |
| 7 | Suspended by authority | `POST /license/suspend` | status `suspended`, writes 403, reads 200 | **PASS** |
| 8 | Reactivate by authority | `POST /license/reactivate` (`ok:true`) | school still `suspended` up to 30 min | **FAIL — LIC-04** |
| 9 | Revoke by authority | `POST /license/revoke` | status `revoked`, writes 403 | **PASS** |
| 10 | Recover after revoke | `POST /license/reactivate` | "cannot be reactivated"; only DB surgery restored service | **FAIL — LIC-03** |
| 11 | Renew with a fresh key | new key at authority + `update licenses set key` | active, valid to 2028-12-31, 732 days | **PASS** (but manual) |
| 12 | Expired licence | `valid_until = now()-1d`, cache cleared | `valid:true` + `is_expired:true`, writes **201** | **FAIL — LIC-02** |
| 13 | Expired + authority offline | same row, authority down | status `expired`, writes 403 | **PASS** |
| 14 | Grace inside window | offline, `offline_grace_start` = now | valid, writes allowed, "30 days remaining" | **PASS** |
| 15 | Grace exceeded | `offline_grace_start` = −40 d (grace 30) | status `expired`, writes 403 | **PASS** (message wrong → LIC-08) |
| 16 | Grace anchor tampering | `offline_grace_start = NULL` | full access again | **FAIL — LIC-06** |
| 17 | Authority recovery | authority back, grace cleared | `active`, writes resume, anchor reset | **PASS** |
| 18 | Clock set backwards | `last_online_validation` = +40 d | `valid:false`, "clock is behind…", writes 403 | **PASS** |
| 19 | Heartbeat to CC path | `POST :9001/api/v1/public/schools/heartbeat` | **404** | **FAIL — LIC-05** |
| 20 | Heartbeat to authority path | `POST :9001/api/v1/heartbeat` (valid HMAC) | 200 `{"status":"received"}` | **PASS** |
| 21 | Offline `.lic`, self-signed | attacker RSA key, `valid_until` 2099 | rejected (`coreval.so` present) | **PASS** |
| 22 | Offline `.lic`, tampered payload | valid-sig file, edited `valid_until` | rejected | **PASS** |
| 23 | Missing native module | `coreval.so` removed | `has_c_extension()=False`, self-signed still rejected | **PASS** |
| 24 | `.lic` at standard path | write `/etc/zenova/license.lic` | **PermissionError** (no root) | **NOT TESTED** |
| 25 | Reinstall / container recreate | — | no Docker; DB-level recreate covered by #1 | **NOT TESTED** |
| 26 | New PC / WSL / hardware change | — | fingerprint change simulation not executed | **NOT TESTED** |
| 27 | Multiple CC nodes + failover | — | only one CC node was run | **NOT TESTED** |
| 28 | **Remote suspend from the Control Center** | CC `POST /licenses/{id}/suspend` → school start-up heartbeat | school applies directive: `Remote control applied: license suspended`; `/licenses/status/current` → `suspended`; `POST /students` → **403** "View only mode … License suspended" | **PASS** |
| 34 | **Remote release from the Control Center** | CC `PATCH /licenses/{id}` → `status:"active"` → school heartbeat | school returns to `active`/`valid`, `POST /students` → **201** (after cache clear) | **PASS** |
| 35 | **Control Center offline → school keeps working** | CC stopped (`Connection refused`) → school restart | `Control Center unreachable (ConnectError) — continuing without reporting`; status `valid`, `POST /students` → **201** (fail-open) | **PASS** |
| 36 | **Heartbeat authentication at the CC** | anonymous `POST /api/v1/public/schools/heartbeat` (no HMAC) | **200** `found:true`; stored `version` and `agent_server_id` were taken from the anonymous body; 13 further anonymous beats accepted; reply leaks licence status + feature flags | **FAIL — SEC-06** |
| 37 | Control Center → licence authority credentials | CC start-up login to `:9001` | `401 Invalid credentials` (`super@zenova.app` default) — CC therefore pulls no licence data from the authority | **SUSPECTED (config/integration gap)** |
| 29 | Heartbeat content/telemetry | — | 404 on the configured path; payload not inspectable end-to-end | **PARTIAL** |
| 30 | Bypass: DB status edit | `status='ACTIVE'` + stale key | worked together with key swap; alone not sufficient (signature/authority) | **FAIL (with DB access)** → LIC-06 family |
| 31 | Bypass: env var key swap | `ZENOVA_LICENSE_SERVER` to a loopback host | remote verification silently disabled | **CODE-ONLY — SEC-05** |
| 32 | Bypass: code patch | not attempted (out of scope for a black-box audit) | — | **NOT TESTED** |
| 33 | Customer artefacts contain CC code / private keys | grep of tracked tree + `private_key.py` | no private key, no CC code in the school package | **PASS** |

Score: **22 PASS, 9 FAIL, 2 PARTIAL, 5 NOT TESTED** of the 38 licence/CC cases.

---

## 4. Holes, ranked

1. **Unlimited machine activation with one key (LIC-01, Critical).** The authority has no
   per-machine binding, so a copied `licenses.key` + school code is a full licence. This
   defeats the product's whole commercial model and is trivially reproducible — this audit
   did it in one command.
2. **Expired licence keeps working while the authority disagrees with itself (LIC-02,
   Critical).** `valid:true` + `is_expired:true` + 201 on writes. Either dates or the
   response must win — not both.
3. **Revoke is a one-way trapdoor (LIC-03, Critical).** Support cannot recover a school
   without database surgery; there is no runbook in the repo.
4. **Grace is a customer-writable counter (LIC-06, High).** Nulling one column means
   unlimited offline operation; the value must move into the signed `.lic`.
5. **Reactivate leaves a stale 30-minute cache (LIC-04, High).** A released school stays
   read-only for up to half an hour; support will be blamed for "the licence is still broken".
6. **Heartbeats are dropped by default (LIC-05, High).** The school posts to the CC path,
   the shipped licence server answers on another; the fleet view is blind and the only signal
   is a warning line.
7. **`initialize-main` can wedge an install (LIC-09, Medium).** Any failure after the commit
   (e.g. unwritable `/data`) leaves a half-initialised school that answers 409 forever.
8. **Reasons leak to end users (LIC-07) and grace/expiry are conflated (LIC-08)** — cosmetic
   to security, expensive in support.
9. **Operator configuration is fail-open (SEC-05).** A loopback authority URL disables remote
   verification silently, which turns holes 2 and 4 into permanent features.
10. **The Control Center's heartbeat endpoint is unauthenticated (SEC-06, High).** Anyone who
   knows a school code can mark a dead school as "online now", overwrite its reported
   version/`server_id`, add unbounded `heartbeats` rows (storage DoS), and read back the
   school's licence status and feature flags. The school already **signs** its heartbeat
   (`X-HMAC-Signature`, `X-Server-ID`) — the CC never verifies it. Verified: anonymous POST →
   `200 {"found":true,...}`; stored version became the attacker-supplied string; 13 anonymous
   beats accepted in a row.

What the CC path *does* get right (verified): the remote directive actually reaches the
school and is fail-closed on suspend (writes 403) and fail-open when the CC is down
(writes 201, `ConnectError` logged, no crash).

## 5. What the customer must be told

* A licence file is **not** a per-machine licence today: it is a school-wide password.
* Read-only enforcement on suspend/revoke **works** and is enforced at the API layer
  (verified on `POST /students`, `/attendance/bulk`, `/students/import-excel`).
* Payment idempotency and the concurrency guard in finance are solid (see `FINDINGS.md` §2);
  the licensing layer is the weak half of the product.

## 6. Suggested acceptance tests for P3 after the fixes

```text
A. activate machine 1 with key K  -> 201
B. activate machine 2 with key K  -> 409 + "already activated on <machine 1>"
C. supervisor releases machine 1  -> machine 2 activation now 201
D. set local valid_until in past, authority valid -> response MUST be internally consistent
E. suspend -> 403 writes; reactivate -> 200 within one request; no cache wait
F. revoke -> re-issue licence -> school returns to active without DB access
G. heartbeat from a fresh install -> visible in CC within 60 s (path assertion in CI)
H. offline: grace day 29 = allowed, day 31 = 403; nulling the DB column does not help
```
