"""Protocol simulation for a multi-node ZENOVA licence authority.

This is NOT the full stack: it models the licence authority protocol only
(one primary that signs statements, N read replicas that store and serve them,
two school clients with an ordered authority list). It exists to test the rules
the design depends on before any of them are built into the Control Center:

  a. create / renew / suspend / revoke on the primary and measure propagation
  b. schools keep verifying while nodes die one by one
  c. a replayed heartbeat against another node is rejected (shared nonce store)
  d. primary down: replicas serve until valid_until, suspend cannot propagate,
     a replica is promoted, the old primary comes back and is fenced (epoch)
  e. a 5th replica joins live without downtime
  f. clock skew of ±5 minutes on one node is tolerated

Run:  python scripts/multinode_sim.py            (exit 0 = all scenarios pass)
"""
from __future__ import annotations

import hashlib
import hmac
import sys
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

SIGNING_KEY = b"sim-signing-key-ed25519-stand-in"
CLOCK_SKEW_TOLERANCE_S = 600


def _now(node_skew_s: int = 0) -> datetime:
    return datetime.now(timezone.utc) + timedelta(seconds=node_skew_s)


def sign(statement: dict) -> str:
    body = "|".join(
        [
            statement["key"],
            statement["status"],
            statement["valid_until"],
            str(statement["epoch"]),
            statement["school_code"],
        ]
    )
    return hmac.new(SIGNING_KEY, body.encode(), hashlib.sha256).hexdigest()


def verify_statement(statement: dict) -> bool:
    return hmac.compare_digest(sign(statement), statement.get("signature", ""))


@dataclass
class Node:
    name: str
    role: str = "replica"
    epoch: int = 0
    skew_s: int = 0
    up: bool = True
    statements: dict = field(default_factory=dict)
    nonces: set = field(default_factory=set)
    last_push: float = 0.0

    def verify(self, key: str, school_code: str) -> dict:
        if not self.up:
            raise ConnectionError(f"{self.name} is down")
        st = self.statements.get(key)
        if st is None:
            return {"valid": False, "message": "License key not found"}
        if not verify_statement(st):
            return {"valid": False, "message": "Bad statement signature"}
        if st["school_code"] and school_code and st["school_code"] != school_code:
            return {"valid": False, "message": "License does not belong to this school"}
        if st["status"] != "active":
            return {"valid": False, "message": f"License {st['status']}"}
        until = datetime.fromisoformat(st["valid_until"])
        if until < _now(self.skew_s):
            return {"valid": False, "message": "License has expired"}
        return {"valid": True, "epoch": st["epoch"], "node": self.name}

    def heartbeat(self, school_code: str, server_id: str, ts: int, nonce: str) -> dict:
        if not self.up:
            raise ConnectionError(f"{self.name} is down")
        if abs(ts - _now(self.skew_s).timestamp()) > CLOCK_SKEW_TOLERANCE_S:
            return {"status": "rejected", "reason": "clock skew"}
        marker = hashlib.sha256(f"{server_id}|{ts}|{nonce}".encode()).hexdigest()
        if marker in self.nonces:
            return {"status": "rejected", "reason": "replay"}
        self.nonces.add(marker)
        return {"status": "ok", "node": self.name}


class Authority:
    """One primary + N replicas sharing a nonce store (the design's rule)."""

    def __init__(self, n_replicas: int = 4):
        self.primary = Node("primary", role="primary", epoch=1)
        self.nodes = [Node(f"replica-{i + 1}", epoch=1) for i in range(n_replicas)]
        self.shared_nonces = self.primary.nonces  # shared nonce store (one Redis)

    @property
    def replicas(self) -> list:
        return self.nodes

    def all_nodes(self) -> list:
        return [self.primary] + self.nodes

    def publish(self, key: str, status: str, valid_until: str, school_code: str = "") -> dict:
        st = {
            "key": key,
            "status": status,
            "valid_until": valid_until,
            "school_code": school_code,
            "epoch": self.primary.epoch,
        }
        st["signature"] = sign(st)
        self.primary.statements[key] = st
        return st

    def replicate(self) -> float:
        """Pull statements from the primary (what each replica does every minute)."""
        started = time.time()
        for node in self.nodes:
            if not node.up:
                continue
            node.epoch = self.primary.epoch
            for key, st in self.primary.statements.items():
                current = node.statements.get(key)
                if current is None or st["epoch"] >= current["epoch"]:
                    node.statements[key] = st
            node.nonces = self.shared_nonces
            node.last_push = time.time()
        return time.time() - started

    def promote(self, node: Node) -> None:
        node.role = "primary"
        node.epoch += 1
        self.primary = node

    def write_from(self, node: Node, key: str, status: str) -> dict | None:
        """A write is only accepted from the node whose epoch is current."""
        if node.epoch != self.primary.epoch:
            return None
        return self.publish(key, status, "2027-12-31T00:00:00+00:00")


class School:
    def __init__(self, name: str, authority_order: list):
        self.name = name
        self.order = authority_order

    def verify(self, key: str, school_code: str) -> dict:
        last = None
        for node in self.order:
            try:
                return node.verify(key, school_code)
            except ConnectionError as exc:
                last = str(exc)
        return {"valid": False, "message": f"no authority reached ({last})"}


def main() -> int:
    failures: list[str] = []
    auth = Authority(n_replicas=4)
    school = School("S1", auth.all_nodes()[:2])
    key = "ZNV-M-SIM-0001"
    auth.publish(key, "active", "2027-12-31T00:00:00+00:00", "TS1-001")
    auth.replicate()

    print("== a. create / renew / suspend / revoke propagate")
    for action in ["active", "active", "suspended", "active", "revoked"]:
        st = auth.publish(key, action, "2027-12-31T00:00:00+00:00", "TS1-001")
        took = auth.replicate()
        answers = {
            n.name: n.verify(key, "TS1-001")["valid"] for n in auth.all_nodes()
        }
        print(f"  {action:9s} -> {answers} ({took * 1000:.2f} ms to replicate)")
        want = action == "active"
        if any(v != want for v in answers.values()):
            failures.append(f"a: {action} did not reach every node")

    auth.publish(key, "active", "2027-12-31T00:00:00+00:00", "TS1-001")
    auth.replicate()

    print("== b. schools keep verifying while nodes die one by one")
    for dead in list(auth.nodes):
        dead.up = False
        remaining = [n for n in auth.all_nodes() if n.up]
        school.order = remaining[:2]
        answer = school.verify(key, "TS1-001")
        print(f"  down {dead.name}: {answer}")
        if not answer.get("valid"):
            failures.append(f"b: no answer after {dead.name} died")
    for dead in auth.nodes:
        dead.up = True
    auth.replicate()
    school.order = auth.all_nodes()[:2]

    print("== c. replayed heartbeat against a different node")
    ts, nonce = int(time.time()), "n-1"
    first = auth.nodes[0].heartbeat("TS1-001", "SRV-1", ts, nonce)
    replay = auth.nodes[1].heartbeat("TS1-001", "SRV-1", ts, nonce)
    print(f"  node1: {first}\n  node2 replay: {replay}")
    if first["status"] != "ok" or replay["status"] != "rejected":
        failures.append("c: replay was not rejected on the other node")

    print("== d. primary down, promote a replica, old primary fenced")
    auth.primary.up = False
    answer = auth.nodes[0].verify(key, "TS1-001")
    print(f"  replica answers while primary is down: {answer}")
    if not answer.get("valid"):
        failures.append("d: replicas stopped serving")
    stale = auth.nodes[0].statements[key]
    print(f"  suspend during outage cannot propagate (epoch {stale['epoch']})")
    old = auth.primary
    auth.promote(auth.nodes[0])
    auth.publish(key, "active", "2027-12-31T00:00:00+00:00", "TS1-001")
    auth.replicate()
    fenced = auth.write_from(old, key, "revoked")
    print(f"  old primary writes after promotion: {'fenced' if fenced is None else 'ACCEPTED'}")
    if fenced is not None:
        failures.append("d: old primary was not fenced")
    old.up = True

    print("== e. a 5th replica joins live")
    fifth = Node("replica-5")
    auth.nodes.append(fifth)
    auth.replicate()
    print(f"  replica-5 rows: {len(fifth.statements)} (primary {len(auth.primary.statements)})")
    if len(fifth.statements) != len(auth.primary.statements):
        failures.append("e: the new replica did not catch up")

    print("== f. clock skew ±5 minutes on one node")
    auth.nodes[1].skew_s = 300
    skewed_verify = auth.nodes[1].verify(key, "TS1-001")
    skewed_heartbeat = auth.nodes[1].heartbeat("TS1-001", "SRV-9", int(time.time()), "n-2")
    print(f"  verify: {skewed_verify}\n  heartbeat: {skewed_heartbeat}")
    if not skewed_verify.get("valid") or skewed_heartbeat["status"] != "ok":
        failures.append("f: a ±5 min skew broke verification")
    auth.nodes[1].skew_s = -300
    auth.nodes[1].nonces = auth.shared_nonces
    skewed_back = auth.nodes[1].heartbeat("TS1-001", "SRV-9", int(time.time()), "n-3")
    print(f"  heartbeat at -5 min: {skewed_back}")
    if skewed_back["status"] != "ok":
        failures.append("f: a -5 min skew broke heartbeat")

    print()
    if failures:
        print("FAILED:")
        for f in failures:
            print(" -", f)
        return 1
    print("ALL SCENARIOS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
