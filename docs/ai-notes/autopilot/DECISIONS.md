# DECISIONS (made instead of asking)

1. Work in a worktree (`C:\Users\john\Pictures\ZENOVA-merge`) so the main working copy with its uncommitted edits is untouched.
2. The school-machine image deploy on 2026-12-25 used version tag 1.1.1 (backend + frontend) and a DB dump at /home/p/pre_deploy_1111.sql.
3. Heartbeat protocol (2026-12-27, arena A-12): adopted the v3 scheme as canonical — signature = HMAC-SHA256 over `school_code.server_id.license_key.timestamp.nonce.sha256(raw body)`, sent with `X-Heartbeat-Timestamp` / `X-Heartbeat-Nonce`. The receiver **also** still accepts the earlier timestamp+server_id+canonical-body signature (no nonce) so an un-upgraded school keeps working; nothing is accepted unsigned.
4. Refused heartbeats now answer HTTP 200 with `status: "rejected"` and store one `SchoolHeartbeat` row with `status="rejected"` (instead of raising 401/503). Reason: the Control Center can then *show* that a school is being refused (bad secret, clock skew, tampering) instead of the fleet going silently dark. Deploy order matters: authority (U) first, then the school (S).
5. Tests that encoded the old 401 contract were updated to the new rejected contract; no security check was removed (unsigned, bad HMAC, stale/future timestamps, replay and malformed nonces are all still refused).
