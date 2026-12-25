# 05 — Licence Integration

This documents the contract that is actually implemented in the repository, the states that must be rejected, the defects found during inspection, and the exact end-to-end checks that must pass before deployment is called complete.

---

## 1. The flow

```
Control Center (admin)                  Licence Server (authority)            School ERP
──────────────────────                  ─────────────────────────            ───────────
1. create school + licence  ──────────▶ generate key (ZNV-…)
   POST /api/v1/customers/               POST /api/v1/license/generate
        school-with-license              → school_code bound to key
                                        (audit: issue)

2. hand School ID + key to the school   (out of band)

                                        3. installer validates  ◀────────────  installer:
                                           POST /api/v1/license/school-verify    School ID + key
                                           {key, school_code,                   (backend only)
                                            machine_fingerprint, …}
                                           ← {valid, status, valid_until, max_users}

                                                                           4. ERP startup validation
                                                                           5. hourly heartbeat ────▶ POST /api/v1/heartbeat
                                                                              ← {suspend|force_verify}
```

Activation (`POST /api/v1/license/activate`) additionally binds the key to the machine fingerprint, after which a different machine is rejected with `Hardware fingerprint mismatch`.

## 2. Endpoints

### Authority — public/machine contracts

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/license/ping` | none | Liveness for the school's startup probe |
| POST | `/api/v1/license/school-verify` | HMAC headers (or school bearer) | **Canonical verification** used by the ERP |
| POST | `/api/v1/heartbeat` | HMAC of `school_code` | Periodic check-in + control directives |

`school-verify` request body (all keys always sent, `null` when unset — the HMAC is computed over the parsed model, so dropping a `null` key breaks the signature):

```json
{
  "key": "ZNV-M-…",
  "machine_fingerprint": "…",
  "tpm_sealed": null,
  "environment": "production",
  "school_code": "SCHOOL-CODE"
}
```

Response:

```json
{
  "valid": true,
  "license_type": "main",
  "status": "active",
  "valid_until": "2027-11-29T00:00:00",
  "max_users": 100,
  "school_code": "SCHOOL-CODE",
  "message": "License is valid"
}
```

### Authority — admin contracts (bearer token)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/auth/login` | Admin/super-admin login |
| POST | `/api/v1/auth/school/login` | School-scoped token (role `school`, not `super_admin`) |
| POST | `/api/v1/license/generate` | Issue a key for a school |
| POST | `/api/v1/license/verify` | Admin verification |
| POST | `/api/v1/license/activate` | Bind key to hardware fingerprint |
| POST | `/api/v1/license/suspend` | Reversible suspension |
| POST | `/api/v1/license/revoke` | Permanent revocation |
| POST | `/api/v1/license/renew` | Extend `valid_until` |
| GET | `/api/v1/license/school/{school_id}` | All licences for a school |
| GET | `/api/v1/admin/audit` | Licence audit trail |
| GET | `/api/v1/admin/dashboard` | Issuance/status summary |

### ERP side

| Item | Value |
|---|---|
| Client module | `backend/app/services/license_authority_client.py` |
| Authority URL | `LICENSE_SERVER_URL` (compose also maps `ZENOVA_LICENSE_SERVER` onto it) |
| Contract tried first | `POST /api/v1/license/school-verify` |
| Fallbacks | `POST /api/v1/license/verify`, then CC's `/api/v1/licenses/validate-public` |
| Transport failure | returns `None` → **grace window**, never a silent "valid" |
| Authoritative refusal | returns `{valid: false}` → rejected |
| Result cache | Redis key `license:status`, TTL 1800 s |
| Heartbeat | every 1 hour (`HEARTBEAT_INTERVAL_HOURS`) with HMAC |
| Offline grace | 45 days |

## 3. Rejection matrix (must all hold)

| Case | Expected | Where enforced |
|---|---|---|
| Key does not exist | `valid: false`, "not found" | `verify_license` |
| `school_code` does not match the key's binding | `valid: false`, "does not belong to this school" | `verify_license` |
| `school_id` mismatch (admin path) | `valid: false` | `verify_license` |
| Hardware fingerprint differs after binding | `valid: false`, "fingerprint mismatch" | `verify_license` / `activate_license` |
| Status `suspended` | `valid: false`, "suspended" | `verify_license` |
| Status `revoked` | `valid: false`, "revoked" (terminal) | `verify_license` |
| `valid_until` in the past | `valid: false`, "expired"; row flips to `EXPIRED` + audit | `verify_license` |
| `valid_until` ≤ issue date at issuance | licence is created **EXPIRED**, never `ACTIVE` | `create_license` (fixed this pass) |
| Unparseable `valid_until` | `HTTP 422`, no key issued | `create_license` + endpoint (fixed this pass) |
| Renewal to a past date | `ok: false`, licence unchanged | `renew_license` (fixed this pass) |
| Authority unreachable | grace window, loudly logged with the URL and contract | `license_authority_client` |
| Frontend/JS tampering | cannot unlock: every gate is server-side | ERP backend |

## 4. Defects found during this inspection, and the fixes

### 4.1 Issuance defects (fixed in code, tests green)

`license-server/app/services/license_service.py`:

1. **Silent one-year fallback.** An unparseable `valid_until` was replaced with `now + 365 days` and the licence issued as `ACTIVE`. A typo (`31/12/2026`) produced a valid year-long licence. → now raises, endpoint returns **422**.
2. **Back-dated licence born `ACTIVE`.** A past `valid_until` produced a row whose status claimed `active` while its expiry was already in the past — the two facts disagreed until the first verification silently rewrote the row. → now issued as `EXPIRED` with an `issue` + `expire` audit pair, so no code path can treat it as active and the renewal path still works.
3. **Renewal to a past date.** `renew` accepted any date and, for an expired licence, flipped it back to `ACTIVE`. → now rejected with `ok: false` and the licence is left untouched.

New tests: `test_generate_rejects_unparseable_expiry`, `test_backdated_license_is_never_active`, `test_renew_rejects_past_expiry`. Full licence-server suite: **30 passed**.

### 4.2 Previously reported verification problem (already fixed in the repo, re-verified here)

The reported symptom was: a school with a valid-looking key ran "view only", imports blocked, and the school silently fell back to the public default authority. Three independent root causes had been found earlier:

| Root cause | Fix in repo |
|---|---|
| Compose passed `ZENOVA_LICENSE_SERVER`, but settings read `LICENSE_SERVER_URL` → the ERP used the **default public URL** (`superadmin.free.nf`) | `deploy/docker-compose.vps.yml` maps `LICENSE_SERVER_URL: ${ZENOVA_LICENSE_SERVER:-…}` |
| Self-signed HTTPS made `httpx` fail with `CERTIFICATE_VERIFY_FAILED` | Internal licensing calls use plain HTTP on the Docker network (never across the internet) |
| Redis cached a stale `license:status` failure for 30 minutes | Clear the key after fixing configuration; TTL documented |

Additionally, `license_authority_client.py` now centralises the three possible contracts and **logs which contract answered**, so a 404 from a wrong `LICENSE_SERVER_URL` is visible instead of silently degrading to grace.

**Deployment consequence:** on this host, `LICENSE_SERVER_URL` will point at `http://zenova-license-server:8000` — the canonical contract, internal network, no TLS handshake problems and no public default.

## 5. Time and expiry handling

- All authority timestamps are stored as **naive UTC** (`_utcnow()`), matching the SQLite column type; comparisons are made in the same space, so the naive/aware `TypeError` class of bug that previously produced 500s is avoided.
- `Z` suffixes are normalised on input (`+00:00`), so clients may send either form.
- The host runs UTC. Attendance gating already computes Ethiopian time (UTC+3) itself, so setting the host timezone to `Africa/Addis_Ababa` is for log/report readability only and does **not** change licence behaviour.
- Expiry is evaluated on the server at verification time; a client clock is never trusted.

## 6. End-to-end verification plan (Phase 7 gate)

Executed against the real deployment, in this order. Deployment is not "complete" until every line passes.

| # | Check | Pass condition |
|---|---|---|
| L1 | Licence server liveness | `GET /api/v1/license/ping` → 200 |
| L2 | CC → authority admin login | CC backend obtains a token with its configured credentials |
| L3 | Register school via CC | school + licence created; key returned once; appears in `/api/v1/license/school/{id}` |
| L4 | Installer with matching School ID | accepted → super-admin/admin created → `/login` reachable |
| L5 | Installer with wrong School ID | rejected, no partial state |
| L6 | Installer with expired licence | rejected (create via API with a past date; expect `expired`) |
| L7 | Suspended licence | ERP refuses licence-gated action within one cache TTL (or immediately after cache clear) |
| L8 | Revoked licence | permanent rejection; `renew` returns `ok: false` |
| L9 | Renewal | `valid_until` moves forward, ERP accepts again |
| L10 | Heartbeat | ERP log shows successful heartbeat; authority `/api/v1/admin/dashboard` shows the school last-seen |
| L11 | Authority down | ERP continues on grace, logs the transport failure clearly, does **not** report "valid" |
| L12 | Audit trail | `issue`, `activate`/`suspend`/`revoke`/`renew`, `expire` events present and ordered |

Each result is recorded in `09_DEPLOYMENT_RESULTS.md` with the timestamp and the observed response (no secrets).
