# Offline, LAN, and Sync Review

## Current Design
Outbound records are added to `SyncQueue`; a worker/process sends signed payloads to `/api/v1/sync/receive`. HMAC signatures include server ID and timestamp, with a newer body-hash format plus an older compatibility format. `SyncInbound` deduplicates by payload hash/source server. Conflict rows are recorded for selected student version checks. LAN/local URL and mobile cache/queue designs are documented and partly implemented.

## Confirmed Findings
- **P1 SYNC-001:** `apply_sync_payload()` stores inbound metadata/conflicts but contains no domain-table apply dispatch for the received operation.
- **P1 SEC-002:** queue administration is not visibly school-scoped.
- **P1 SYNC-002:** HMAC authenticity is not equivalent to sender authorization; server ID is not visibly bound to a registered school in the receive path.
- **P1 SEC-003:** outbound URL validation does not require HTTPS.
- Outbound failed entries become `FAILED`; retry behavior and dead-letter handling need operational testing.

## Replay and Conflicts
Timestamp skew limits old messages, and payload hash/source deduplication exists. The compatibility signature omits the body hash, so an authorized sender could alter a payload within the timestamp window if the old format remains accepted. Conflict resolution is implemented only for a visible student path; module-wide conflict policy is **UNVERIFIED — requires runtime verification**.

## Recommendations
Use a registered sender identity, per-school keys or mTLS, body-bound signatures only, nonce/idempotency records, schema/version allowlists, transactional apply handlers, leases for queue workers, deterministic conflict policies, and metrics for lag/failure/replay. Require HTTPS except an explicitly constrained trusted-LAN mode.
