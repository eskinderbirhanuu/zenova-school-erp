# License Server, Heartbeat and Offline Verification

## 1. License Server surface

| Item | Value |
|---|---|
| HTTP routes | 22 |
| Tests | **27 passed, exit 0** (13.68 s) |
| Startup hook | `@app.on_event("startup")` — deprecated (ZEN-031, OPEN) |
| Security tests | school login mints role `school`; heartbeat requires HMAC; auth on school endpoints |
| Deprecated test API | 6 `datetime.utcnow()` calls (ZEN-032, OPEN) |

## 2. Licensing topology (three authorities)

| Authority | Role | Current state |
|---|---|---|
| License Server (cloud) | Internet-connected issuer/verifier | Source present, tests green; Render deployment config exists |
| Control Center / org | Offline-capable authority (`/license/ping`, `/license/school-verify`, `/heartbeat`) | Implemented; heartbeat persistence + control directives |
| School backend | Verifies at startup (cloud or local DB), caches in Redis, gates licensed features | Implemented; cache TTL 1800 s |

**INT-1 remains open:** a deployment must pin exactly one authority. Nothing at startup detects a
half-switched configuration, and a stale `license:status` cache survives a URL fix until it expires or is
deleted.

## 3. Heartbeat contract — verified behaviour and defects

| Aspect | State |
|---|---|
| Authenticity | HMAC over `timestamp|server_id|canonical_json(body)` when `SYNC_SECRET` is set |
| Production without secret | **503** (fixed; ZEN-033) |
| Production with placeholder secret | **503** + startup refusal (fixed) |
| Legacy `HMAC(school_code)` | **accepted first**, before any field binding — **ZEN-037 OPEN** |
| Timestamp bounds | `abs(now-ts) > 5min AND (now-ts) > 10min` → future timestamps unbounded — **ZEN-038 OPEN** |
| Replay | No nonce/dedup; identical signed request can be re-sent inside the window — **VER-002** |
| Persistence | Every accepted heartbeat inserts a `SchoolHeartbeat` row |
| Control directives | Derived from DB school/licence state, not from the payload — a forged heartbeat cannot force suspension by itself |
| Interval | 1 h; suspend TTL 300 s → a suspended school keeps access up to ~1 h (INT-3, accepted) |

## 4. Offline behaviour — precise boundary

**Implemented and tested (backend):**
- Attendance bulk marking with `X-Idempotency-Key` and an `attendance_batch` table; replay-safe.
- Mobile attendance offline queue with FIFO replay (`queue.ts`, `drainAttendanceQueue`).
- Read-path caching with freshness badges on mobile portals.
- FCM push + WebSocket notifications for parent/student/teacher reads.

**Not implemented (correctly documented as such):**
- A general APU sync engine (mobile ↔ CC ↔ school durable replication), device/session management,
  analytics. `sync-worker` has no engine code to run; `sync_service.py` is a receiver surface.
- Any claim of "offline-first ERP" is therefore **aspirational** and must not be used in product
  materials until the engine exists.

## 5. Verification limits

No License Server or school instance was run. The 27 tests exercise issuance, verification, lifecycle and
security in-process. HMAC boundary behaviour (ZEN-037/038) was established by reading the predicate, not by
sending requests; the fix work packages acceptance tests for exactly those boundaries.
