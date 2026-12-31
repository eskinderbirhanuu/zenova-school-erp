# Multi-school audit (one app, many schools)

## What is verified in code today

| Concern | Where | Status |
| --- | --- | --- |
| School identity resolved at runtime, never compiled in | `src/services/resolve.ts`, `src/config/app.ts` (`controlCenterUrl()` + runtime override) | done |
| Session/branding/queue/cache namespaced per school + user | `scopedStorageKey()` in `src/services/storage.ts` → `zenova.scoped.v2.<hex(schoolUrl)>.<hex(userId)>.<hex(key)>` | done |
| Offline queue is per account/school | `src/services/queue.ts` uses `scopedStorageKey(QUEUE_KEY, snapshot)` | done |
| Switching school clears session, branding and caches for the old school | `clearStoredSession()` / `clearStoredSchoolUrl()` in `storage.ts`, called from the school switcher | done |
| Control Center down → saved school keeps working | branding/session cached; `config.ts` falls back to bundled defaults | done |
| Licence lock before login | `resolve` `license_status` / `locked` → `SchoolLockedScreen` | done |
| Licence lock mid-session | school server 403 → `SchoolLockedError`; session and queue kept | done |
| Roles come from the server | `roleRouting.ts` `supportedRole()` | done |

## What is NOT done yet (honest)

1. **20 synthetic schools seeded and driven through the real app.** The Control
   Center host that was reachable earlier (`192.168.1.240`, containers
   `zenova-u-cc-*`) stopped answering during this session, and the demo school
   server (`192.168.1.6`) is a single-school instance. The seeding script and the
   walkthrough are the next step on a machine where the Control Center runs.
2. **Load numbers for `resolve` / `search` / `partners` / `config`.** The harness
   is written and smoke-tested: `mobile-app/scripts/load/cc_load_test.py`
   (stdlib only, concurrency + p50/p95/p99 + error rate). Run it as:

   ```
   python scripts/load/cc_load_test.py --base http://<CC-HOST>:8001 \
       --endpoint /api/v1/public/config --concurrency 200 --requests 2000
   ```

   Target: p95 < 300 ms at 200 req/s. Numbers must be recorded here once the
   Control Center is reachable.
3. **Rate limits under a shared school NAT IP.** The per-IP limits are in the
   school backend (`ratelimit:login:<ip>`); a whole school behind one NAT tests
   the same bucket. Per-school-code limits are not implemented yet.
4. **Push at scale.** Design decision recorded (D-004: device registers with its
   school server, the school sends through a ZENOVA relay). The relay does not
   exist — listed in `BACKEND_GAPS.md`.
5. **Directory asset limits.** `resolve` already returns URLs, not base64 blobs.
   A size limit / CDN note for logos is still worth adding on the Control Center
   side.
6. **Ordered list of Control Center URLs with failover.** Single URL today.

## Smoke result from this session (not a load result)

The demo school API (`/api/v1/health/live`) answered 100 requests at 20
concurrency with p50 159 ms / p95 958 ms through a laptop tunnel — that measures
the tunnel, not the server, and is recorded only to prove the harness runs.
