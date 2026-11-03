#!/usr/bin/env python
"""Seed deterministic Control Center data for the staff E2E suite.

Idempotent / additive: get-or-create three demo customers by school_code so
`staff.mjs` has meaningful drill-down rows to assert against on a fresh CC:

  CC-E2E-ONLINE  last_seen_at = now          → online, fresh version
  CC-E2E-STALE   last_seen_at = 30 days ago  → offline, old version
  CC-E2E-NEVER   last_seen_at = NULL         → offline, "never reported"

Safe to run against a live CC with real customers — existing rows (matched by
school_code) are left untouched, and real rows are never modified or deleted.

Usage (from control-center/backend, with a python that has sqlalchemy):
    DATABASE_URL=sqlite:///./cc-e2e.db python ../../mobile-app/scripts/e2e/seed-cc-demo.py

DATABASE_URL defaults to the CC's own setting; set it to a scratch sqlite file
for local runs.
"""
import os
import sys
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.getcwd())

from app.database import Base, engine, SessionLocal, init_db  # noqa: E402
from app.models.customer import Customer  # noqa: E402

NOW = datetime.now(timezone.utc).replace(tzinfo=None)  # naive UTC, as the CC stores presence
SEEDS = [
    {
        "school_code": "CC-E2E-ONLINE",
        "name": "E2E Online Academy",
        "domain": "cc-e2e-online.demo.zenova.app",
        "version": "2.4.1",
        "last_seen_at": NOW,
    },
    {
        "school_code": "CC-E2E-STALE",
        "name": "E2E Stale Academy",
        "domain": "cc-e2e-stale.demo.zenova.app",
        "version": "1.0.0",
        "last_seen_at": NOW - timedelta(days=30),
    },
    {
        "school_code": "CC-E2E-NEVER",
        "name": "E2E Never Academy",
        "domain": "cc-e2e-never.demo.zenova.app",
        "version": "1.0.0",
        "last_seen_at": None,
    },
]


def main() -> int:
    Base.metadata.create_all(bind=engine)
    init_db()
    db = SessionLocal()
    try:
        created = 0
        for seed in SEEDS:
            row = db.query(Customer).filter(Customer.school_code == seed["school_code"]).first()
            if row is None:
                row = Customer(
                    email="e2e@zenova.demo",
                    phone="",
                    address="",
                    notes="mobile-app/scripts/e2e staff suite seed",
                    **seed,
                )
                db.add(row)
                created += 1
            # presence semantics are the suite's job to verify, but keep the
            # online row genuinely online even on re-runs days later
            elif seed["last_seen_at"] is not None and seed["school_code"] == "CC-E2E-ONLINE":
                row.last_seen_at = NOW
        db.commit()
        total = db.query(Customer).count()
        print(f"seeded {created} new customer(s); fleet total now {total}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
