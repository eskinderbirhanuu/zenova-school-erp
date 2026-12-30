# MULTI-NODE CONTROL CENTER — architecture, rules and simulation (2026-12-30)

Question from the owner: *can 4–5 more Control Center PCs be added without
licence conflicts or errors?* Short answer: **yes, but only with one writer and
the rest as read-only replicas** — running two full Control Centers against two
independent databases is not safe. Rules and evidence below.

---

## 1. Today's reality: the Control Center is single-node by design

Every piece of state is local to one node, and several of them are numbers that
two nodes would reuse:

| what | where | why two CCs conflict |
|---|---|---|
| licence, customer, staff, audit, heartbeat ids | auto-increment `Integer` PKs — `control-center/backend/app/models/{license,customer,staff,audit_log,heartbeat}.py:29/11/23/11/10` | node A and node B both mint id 1, 2, 3… going their own way; two licences end up "id 7" |
| licence keys | random (`generate_license_key_v2`), unique per row | keys do **not** collide, but each node only knows its own rows |
| staff accounts + MFA/TOTP seeds | `staff` table, seeded with `SECRET_KEY` (`services/secret_box.py`) | a different `SECRET_KEY` on node B cannot decrypt node A's TOTP seeds; a shared `SECRET_KEY` is required to share accounts at all |
| heartbeat replay cache | Redis key `hb-replay:<server_id>:<digest>` — `backend/app/api/v1/endpoints/license_authority.py:99` | with separate Redis per node, the same heartbeat is accepted twice (once per node) |
| audit log | local `audit_logs` | split history; no single record of who did what |
| update channel / partners feed | local tables + files | nodes offer different versions |
| licence sync to D1 | one 5-minute timer on U | two timers → last writer wins, an empty second node would wipe D1 (seen for real: see `docs/ai-notes/licence-remote/DEPLOY_REPORT.md`, school 2 incident) |

So: **never** run two Control Centers that both create licences or both sync to
the Worker.

## 2. Recommended topology (simple, for a small team)

```
        ┌──────────────────────────┐        ┌────────────────────┐
        │  PRIMARY (write + sign)  │        │  Control Center UI │
        │  Postgres, private key,  │◄───────┤  (owner, finance…) │
        │  sync to Worker          │        └────────────────────┘
        └───────┬──────────────────┘
                │  signed statements, 1-minute pull (read-only)
   ┌────────────┼────────────┬────────────┐
   ▼            ▼            ▼            ▼
replica-1   replica-2    replica-3    replica-4     (serve verify + heartbeat,
   │            │            │            │           never sign, never create)
   └────────────┴─────┬──────┴────────────┘
                      ▼
        schools: ZENOVA_AUTHORITY_URLS = [replica-1, replica-2, …, primary]
```

Rules:

1. **One signing authority, one writer.** The licence private key
   (`backend/app/licensing/private_key.py`, `LICENSE_PRIVATE_KEY`) exists only
   on the primary. Replicas never hold it.
2. **Replicas are read replicas.** They pull pre-signed licence statements from
   the primary every minute, verify the signature, keep the highest `epoch` per
   licence, and serve `verify`/`heartbeat` from that copy. They cannot create,
   renew, revoke or sync to D1.
3. **Statements are signed on the primary.** The RSA-PSS helper already exists
   (`services/license_crypto.py:474-570`); the statement covers key, status,
   valid_until, school_code, max_users, fingerprint and **epoch**. A replica that
   cannot verify the signature drops the statement.
4. **Heartbeat replay protection is shared.** All replicas on one host or one
   Redis, or a small shared nonce table keyed `server_id|timestamp|nonce`
   (today: `license_authority.py:99`). One nonce store per fleet, not per node.
5. **Epoch / lease fencing.** Every statement carries the primary's `epoch`.
   Promotion increments it. A write from a node whose epoch is stale is refused,
   so an old primary that comes back cannot undo a promotion (proved in the
   simulation, scenario d).
6. **Node identity + join token.** Each replica gets its own token at join
   time (`POST /api/v1/nodes/join` with a one-time token minted on the primary),
   can be revoked, and reports its last pull time. Adding a node needs no code
   change and no downtime — a new replica pulls the full statement set on its
   first poll.
7. **Failover is manual.** Promote a replica by flipping its role and bumping
   the epoch. No automatic election: with 4–5 nodes on office links, an
   automatic election risks split-brain, and a human decision is cheap.
8. **Data durability.** Only the primary writes; its Postgres is backed up
   (existing nightly backup). Replica lag is the pull interval (≤ 60 s); a
   restore drill is: restore the primary, replicas overwrite from it.

## 3. What the owner gets and what can still go wrong

Adding 4–5 PCs is **safe** when they are replicas: schools keep verifying while
any node is alive, a dead node is simply skipped by the school's ordered list,
and none of them can mint a licence. What can still go wrong, in order of
likelihood:

1. Two nodes given the primary role → split brain. Rule: one primary, written in
   the node's config, and the epoch check refuses the loser's writes.
2. Separate Redis per node and no shared nonce table → the same heartbeat is
   accepted on two nodes (telemetry duplicate, no authorization effect).
3. Two nodes running the D1 sync → the second one overwrites the Worker's
   licence table with its own (this already happened once with school 2's
   secret; with a replica it cannot happen because replicas do not sync).
4. Different `SECRET_KEY` per node → TOTP/encrypted columns unreadable across
   nodes. Use one key, kept on the primary and injected as a secret.
5. Clock skew. All nodes need NTP; ±5 min is tolerated (simulation scenario f),
   beyond that heartbeats are refused as stale.

## 4. Simulation (protocol level, run 2026-12-30)

`scripts/multinode_sim.py` models one primary, four replicas, a shared nonce
store, signed statements with epochs, and two client roles (school verify,
heartbeat), and runs the six scenarios. Output:
`docs/ai-notes/capy/EVIDENCE/multinode_sim.log` — **ALL SCENARIOS PASSED**.

| scenario | result |
|---|---|
| a. create/renew/suspend/revoke propagate to every node | pass — 0.01 ms per full replication pass in-process; all 5 nodes agree after every change |
| b. schools keep verifying while replicas die one by one | pass — every remaining node answers `valid: true` |
| c. replay of a captured heartbeat on another node | pass — `rejected: replay` (shared nonce store) |
| d. primary down → replica serves, promote, old primary fenced | pass — replica answers; after promotion the old primary's write is refused |
| e. 5th replica joins live | pass — it catches up on the first poll, no other node changed |
| f. ±5 min clock skew on one node | pass — verify and heartbeat still accepted at +300 s and −300 s |

**Not done:** the docker-compose version of this simulation (1 primary + 4
replica CC containers + 2 school backends on ports 25xxx) was **not run** —
Docker Desktop is stopped on this workstation and the five-stack build is
outside this session's budget. The protocol rules above are therefore proved,
and the container wiring is not. Implementing the replica mode in the Control
Center (`CC_NODE_ROLE=replica`, `POST /api/v1/licences/statements`,
`epoch` column, shared nonce table) is written up in `TODO_NEXT.md` with an
estimate (~2–3 days of work + tests).

## 5. Owner summary (one page)

* **Can I add 4–5 PCs? Yes**, if exactly one stays the writer/issuer and the
  others are read-only copies that pull signed licence statements every minute.
* **What must be true:** one private key (on the writer only); one `SECRET_KEY`
  shared; one shared nonce store; NTP on every node; something in the config
  that says "this node is a replica" so it cannot write.
* **What can still go wrong:** two nodes promoted at once (split brain — the
  epoch check blocks the loser), a replica accidentally given the sync timer
  (it would overwrite the Worker's licence table — never run the timer on a
  replica), nodes on a very slow link (behind by the pull interval).
* **What to buy/do:** a small VPS for the primary + Postgres backup, an own
  domain in front of the Cloudflare Worker (or Workers Paid ~$5/month before
  ~500 schools), and a written "one primary" rule signed off in the runbook.
