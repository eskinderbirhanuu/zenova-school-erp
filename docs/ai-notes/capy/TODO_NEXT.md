# TODO_NEXT — what the next AI should pick up

Ordered by value. Nothing here was started unless marked.

1. **Sign licence statements on U and verify them on the school** (audit §2).
   Primary signs `key|status|valid_until|max_users|fingerprint|epoch` with
   RSA-PSS (the helper exists: `services/license_crypto.py:474-570`), D1 stores
   the signature, `/api/v1/license/school-verify` returns it, the school checks
   it with the public key before trusting `valid`. Behind a flag
   `LICENCE_SIGNED_STATEMENTS=false` default so nothing changes until turned on.
   Estimate: 1–2 days with tests both sides.
2. **Multi-node replica mode in the Control Center** (architecture §4):
   `CC_NODE_ROLE=primary|replica`, `epoch` column on licences,
   `GET /api/v1/licences/statements?since_epoch=N` on the primary,
   a 60-second pull loop on replicas, shared nonce table, join token.
   Estimate: 2–3 days; the protocol rules are already proved by
   `scripts/multinode_sim.py`.
3. **`synced_at` + `stale` on D1 and the CC dashboard** (audit §3). Small.
4. **Pin Worker deploys to a commit** and expose the SHA on `/ping`
   (audit §5). Small.
5. **Widen the school verify cache to 6 h** and the D1 sync to 15 minutes
   (audit §4) — saves most of the free-plan traffic.
6. **Turn on Workers Logs** with sampling, without bodies/keys (audit §5).
7. **deps**: `frontend/src/app` and `control-center/frontend` `node_modules`
   were junctions to `C:/Users/john/Pictures/ZENOVA/...` in this worktree; they
   are not committed (junctions are ignored by git on Windows) — recreate them
   with `New-Item -ItemType Junction` before running frontend checks.
