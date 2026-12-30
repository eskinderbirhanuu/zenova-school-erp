# CLOUDFLARE LICENCE AUDIT (read-only, 2026-12-30)

Scope: the Cloudflare Worker `zenova-licence-api` (+ D1 `zenova-licence`) that now
answers school licence verification, and what it means for durability and trust.
Nothing remote was changed. All Cloudflare facts are from the owner's dashboard
screenshot (2026-12-30) and from the files named below; live checks were a single
`GET /api/v1/license/ping` (200, `{"status":"ok","runtime":"cloudflare-workers"}`).

Verdict summary

| # | question | verdict |
|---|---|---|
| 1 | what is on Cloudflare | **SAFE** (small, explicit surface) |
| 2 | trust model (can Cloudflare forge "valid"?) | **RISK** |
| 3 | staleness when U is off | **RISK** (bounded, unlabelled) |
| 4 | durability / limits | **SAFE** up to ~1,000 schools, but free-plan caps are real |
| 5 | ownership / bus factor | **RISK** (single account, manual deploys, observability off) |

---

## 1. What is on Cloudflare

Worker `zenova-licence-api` (Python Workers runtime), one D1 binding `DB`
(database `zenova-licence`), no KV, no queues, no other workers, no custom
domain, no routes. Source: `cloudflare/licence-worker/src/main.py`
(on `licence-remote/particle1-2026-12-28`).

| route | line | purpose |
|---|---|---|
| `GET /api/v1/license/ping` | main.py:51 | health probe |
| `POST /api/v1/license/school-verify` | main.py:56 | answers "is this key valid?" from D1 |
| `POST /api/v1/heartbeat` | main.py:150 | records a heartbeat, returns control directives |
| `POST /api/v1/licence-sync` | main.py:225 | upsert licence rows (needs `X-Sync-Secret`) |

D1 tables: `licences` (the 13 rows synced from U: key, type, status, valid_until,
max_users, plan, features, school_code, school_name, machine_fingerprint) and
`school_heartbeats` (one row per `server_id`: school_code, version, licence_key,
cpu_percent, backup_healthy, reported_at, received_at).

Secrets, by name only: `HEARTBEAT_SECRET` (verified on every school request —
main.py:59 and main.py:159) and `SYNC_SECRET` (the push from U — main.py:229).
Both are Worker secrets; their values are not in git.

Stays only on U: the licence-server SQLite source of truth, the Control Center,
staff accounts and MFA seeds, the RSA licence signing key
(`backend/app/licensing/private_key.py` → `LICENSE_PRIVATE_KEY`), Postgres, and
the 5-minute sync timer that pushes the `licences` table to D1.

## 2. Trust model — RISK

* What is HMAC-signed is the **request** (school → Worker): the v3 signature
  covers `school_code.server_id.license_key.timestamp.nonce.sha256(body)`
  (`backend/app/core/heartbeat_auth.py`, checked at main.py:127-147). It
  authenticates the school; it does not sign the **answer**.
* The verify answer is plain JSON (`valid`, `license_type`, `valid_until`, …)
  and the school trusts it because it arrived over HTTPS from the authority
  (`backend/app/services/license_authority_client.py:157-200`;
  `_normalise` copies the body). Nothing in the school verifies a signature on
  the statement.
* Consequence: **whoever controls the Cloudflare account can make any key
  "valid"** (change the Worker code or the D1 rows). Every school trusts that
  answer. Cloudflare is therefore part of the trust root, not just a courier.
* The asymmetric machinery already exists but is only used for the offline
  `.lic` file: `create_license_file` signs with RSA-PSS
  (`backend/app/services/license_crypto.py:474-508`) and
  `verify_license_file` checks it with the public key (same file, 529-570).
  The remote path never uses it.
* Smallest safe change (recommended, not implemented here — it touches both U
  and the Worker, so it is a TODO with a flag): have U sign each licence row
  into a compact statement (`key|type|status|valid_until|max_users|fingerprint|
  epoch`, RSA-PSS or Ed25519), store the signature in D1, return it with the
  verify answer, and have the school verify it with the **public** key it
  already ships. Then a stolen Worker secret or a hostile Cloudflare account can
  withhold or replay an old statement but cannot mint a new one.

Replay and abuse, as built today:

* Heartbeat: timestamp window ±(300+600) s plus a nonce in the signature, but
  the **Worker stores no nonce**, so a captured heartbeat can be replayed
  inside the window. Impact is low: the handler only upserts telemetry and
  derives the control directive from D1, never from the request
  (main.py:196-222) — a replay cannot change authorization.
* Verify: timestamp window only, read-only, no state change. Same low impact.
* No rate limiting at the Worker. The free plan's 100,000/day cap is the only
  limiter (see §4).
* An attacker holding `HEARTBEAT_SECRET` can call verify/heartbeat (learn the
  facts of keys they already know, and write junk heartbeat rows). An attacker
  holding `SYNC_SECRET` can **rewrite the whole `licences` table** through
  `/api/v1/licence-sync` — that is the crown jewel, it is the only way to mint
  validity remotely. Rotation steps are in `docs/ai-notes/licence-remote/MUST_DO_BY_OWNER.md`.

## 3. Staleness — RISK (bounded, but invisible)

* D1 is a snapshot refreshed by U every 5 minutes
  (`zenova-licence-sync.timer`; last recorded run `200 {"synced":14}`).
* If U is off: D1 keeps serving the last synced state **indefinitely**. A
  suspend/revoke made on U cannot reach D1, so a school keeps passing the
  Worker's check for as long as the outage lasts (+ up to 5 minutes).
* The school also caches its last decision in Redis for 1800 s
  (`license_crypto.py:1081`, key `license:status`), and verifies on a 30-minute
  cache expiry; the heartbeat runs hourly (`HEARTBEAT_INTERVAL_HOURS = 1`,
  `backend/app/core/constants.py:36`). So a change on U reaches a school in
  roughly 5 min (sync) + ≤30 min (cache) worst case, normally faster.
* Grace: a school with no authority answer at all keeps working for
  `OFFLINE_GRACE_DAYS = 45` (`constants.py:43`), then the 4-hourly
  `enforce_grace_periods` job locks it.
* Missing: nothing records **when D1 was last synced**. Minimal fix: add
  `synced_at` to the sync payload, write it on each row, have the Worker return
  `stale: true` when older than 15 minutes, and show "stale since" on the CC
  dashboard. Not implemented (TODO).

## 4. Durability and limits (numbers from Cloudflare's docs, read 2026-12-30)

Sources: <https://developers.cloudflare.com/workers/platform/limits/> and
<https://developers.cloudflare.com/d1/platform/pricing/>.

| plan | requests | CPU per invocation | D1 rows read | D1 rows written | D1 storage |
|---|---|---|---|---|---|
| Workers Free | 100,000 / day | 10 ms | 5,000,000 / day | 100,000 / day | 5 GB |
| Workers Paid | no cap | 5 min (30 s default) | 25 bn / month incl. | 50 M / month incl. | 5 GB incl., $0.75/GB-mo |

Measured today (owner dashboard): 289 invocations / 24 h, 31 ms CPU total, 0
errors → **~0.1 ms CPU per request**, far below the 10 ms free cap. 289/day is
almost exactly the 5-minute sync (288/day) — the schools' heartbeats are not
even visible in that window (hourly heartbeat = 24/day/school).

Per-school cost (today's code, hourly heartbeat, 30-minute verify cache):

* heartbeat: 24 requests/day, 24 rows written/day
* verify: at most 48/day (one per 30-minute cache miss), 48 rows read/day
* sync: fixed 288 requests/day and 13–20 rows written/day (grows with school count)

| schools | requests/day (sync + 24 + 48 each) | % of 100k free | rows written/day | % of 100k free |
|---|---|---|---|---|
| 10 | 1,008 | 1 % | 4,752 | 5 % |
| 100 | 7,488 | 7 % | 11,232 | 11 % |
| 500 | 36,288 | 36 % | 40,032 | 40 % |
| 1,000 | 72,288 | 72 % | 76,032 | 76 % |
| 1,400 | ~101,000 | **over** | ~105,000 | **over** |

So the free plan is good to roughly **1,000 schools** at today's cadence, and
would run out around 1,400.

What happens at the limit: Workers Free returns **Error 1027** for the rest of
the UTC day (or bypasses the Worker if the route is set to fail open — this is
a workers.dev Worker with no route, so requests get 1027). A school that gets a
non-200 treats the authority as unreachable, so it works on its cached state
and its 45-day grace: **schools do not all lock at once**. That is the right
failure direction, and it is what we want to keep.

Recommendations: keep hourly heartbeat; verify every 6 h instead of 30 min
(saves ~2/3 of verify traffic); widen the sync to 15 minutes; move to Workers
Paid ($5/month) before ~500 schools; add the `stale` flag from §3.

## 5. Ownership and bus factor — RISK

* The Worker lives on a `workers.dev` subdomain (`zenova-licence`), deployed by
  **one** account holder, **six manual deploys** in an hour, no Git/CI link,
  observability disabled, 2FA/membership UNKNOWN.
* Source of truth is git (`cloudflare/licence-worker/`), which is good — but the
  deployed build is not pinned to a commit: nothing records which git SHA
  produced the live version. Fix: redeploy only from a tagged commit and write
  the runtime SHA into `/api/v1/license/ping` (a build-time env var).
* Redeploy from scratch (no secrets in git):
  `cd cloudflare/licence-worker && uv run pywrangler deploy` with
  `CLOUDFLARE_API_TOKEN` exported in the shell only; the two secrets are set
  once with `wrangler secret put HEARTBEAT_SECRET` and `SYNC_SECRET`.
* If the account is lost: schools keep working on their cache + 45-day grace,
  but no new verification or sync is possible until a new Worker is deployed
  and its URL added to `ZENOVA_AUTHORITY_URLS`. Buying an own domain now (and
  adding it in front of the Worker) removes the `workers.dev` dependency; when
  a custom hostname is added, put it **first** in the school's authority list
  and keep the `workers.dev` host as the second entry, so nothing breaks.
* Fallback order at the school: Worker → second authority → LAN
  (`settings.authority_url_list()`); the fallback is covered by
  `backend/tests/test_heartbeat_service_control_center.py::test_heartbeat_fails_over_to_the_next_authority_url`
  (on the licence-remote branch) and by the verify loop in
  `license_authority_client.verify_license_remote` (tries every base and
  contract).
* Observability to turn on (no secrets): Workers Logs with sampling, logging
  only route, status code, latency and outcome, **never** the request body,
  the licence key or the signature header.

## Fixes, ranked

1. **Sign the statements on U and verify them on the school** (removes
   Cloudflare from the trust root). Medium effort, behind a flag.
2. **Rotate `SYNC_SECRET`** and treat it as the licence-master secret; keep it
   out of every machine except U and the Worker.
3. **Add `synced_at` + `stale`** to D1 and the CC dashboard (5-minute outage
   visibility).
4. **Pin deploys to a commit SHA** and surface it on `/ping`; enable Workers
   Logs.
5. **Own domain + second account member + 2FA**, then move the Worker behind it
   with the old hostname kept as fallback.
6. **Workers Paid before ~500 schools**; widen the verify cache to 6 h.
