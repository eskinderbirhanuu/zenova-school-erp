"""T-03 guard: the audit history must be deterministic when timestamps tie.

`AuditLog.created_at` has second precision on SQLite (`server_default=func.now()`),
so several administrative actions inside the same second produce identical
timestamps. Ordering by `created_at DESC` alone then leaves the "newest" row to
the database's discretion — ZEN-004: the licence-lifecycle test intermittently
read `license.suspend` where it expected `license.revoke`, and the audit UI could
show a stale event as the latest one.

This test pins the contract: with three rows sharing one identical timestamp,
`GET /api/v1/licenses/audit` must return them newest-first, i.e. in reverse
insertion order. It failed before the tiebreaker was added.
"""
from datetime import datetime

from app.models.audit_log import AuditLog
from conftest import TestingSessionLocal

SAME_INSTANT = datetime(2026, 10, 27, 9, 30, 0)


def _insert_tied_events() -> None:
    """Three events written in the same second, oldest first."""
    db = TestingSessionLocal()
    try:
        for action in ("license.create", "license.activate", "license.revoke"):
            db.add(AuditLog(
                actor="admin",
                action=action,
                entity_type="license",
                entity_id="1",
                detail="",
                ip="",
                created_at=SAME_INSTANT,  # identical on purpose
            ))
        db.commit()
    finally:
        db.close()


def test_audit_history_is_newest_first_when_timestamps_tie(client, admin_token):
    _insert_tied_events()

    r = client.get(
        "/api/v1/licenses/audit",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code == 200, r.text
    actions = [e["action"] for e in r.json()["events"]]
    assert actions == ["license.revoke", "license.activate", "license.create"], (
        "Equal timestamps must fall back to insertion order (newest first) — "
        f"got {actions}"
    )


def test_audit_history_is_stable_across_repeated_reads(client, admin_token):
    """The same request must not reorder rows between calls (the flake's shape)."""
    _insert_tied_events()
    headers = {"Authorization": f"Bearer {admin_token}"}

    first = [e["action"] for e in client.get("/api/v1/licenses/audit", headers=headers).json()["events"]]
    for _ in range(3):
        again = [e["action"] for e in client.get("/api/v1/licenses/audit", headers=headers).json()["events"]]
        assert again == first, f"audit order changed between reads: {first} → {again}"
