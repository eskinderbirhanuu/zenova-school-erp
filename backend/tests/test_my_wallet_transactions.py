"""Tests for the ownership-scoped wallet transactions endpoint
(GET /wallet/my/transactions) — students see their own, parents their
linked children's, staff fall back to the school-wide view, and other
roles are denied by default. Fixes the parent/student wallet pages
hitting the staff-only GET /wallets (403)."""
from datetime import UTC, datetime
from unittest.mock import MagicMock, patch

import pytest
from fastapi import FastAPI, HTTPException
from starlette.routing import Match

from app.api.v1.endpoints.finance import my_wallet_transactions, router as finance_router

SCOPING_RESOLVE = "app.core.student_scoping.resolve_accessible_student_ids"


def _make_user(is_superuser=False, school_id="school-1", role_name=None):
    user = MagicMock()
    user.is_superuser = is_superuser
    user.school_id = school_id
    user.id = "user-1"
    user.can_include_deleted.return_value = False
    if role_name is not None:
        role = MagicMock()
        role.name = role_name
        user.role = role
    return user


def _txn(txn_id="txn-1", created_at=None):
    t = MagicMock()
    t.id = txn_id
    t.created_at = created_at
    return t


def _db_with_wallets(wallets):
    db = MagicMock()
    # db.query(Wallet).filter(...)[.filter(...)].all() → wallets: make
    # filter() chain to itself so .all() hits the configured return (the
    # endpoint conditionally applies a second .filter for scoping).
    # finance_service.get_wallet_transactions is patched separately.
    q = db.query.return_value
    q.filter.return_value = q
    q.all.return_value = wallets
    return db


class TestMyWalletTransactions:
    def test_student_sees_own_wallet_transactions(self):
        user = _make_user(role_name="STUDENT")
        wallet = MagicMock()
        db = _db_with_wallets([wallet])
        with patch(SCOPING_RESOLVE, return_value={"student-1"}), patch(
            "app.services.finance_service.get_wallet_transactions",
            return_value=[_txn()],
        ):
            result = my_wallet_transactions(limit=200, db=db, current_user=user)
        assert [t.id for t in result] == ["txn-1"]

    def test_parent_no_linked_children_returns_empty(self):
        user = _make_user(role_name="PARENT")
        db = MagicMock()
        with patch(SCOPING_RESOLVE, return_value=set()):
            result = my_wallet_transactions(limit=200, db=db, current_user=user)
        assert result == []

    def test_parent_sees_linked_children_transactions_merged(self):
        user = _make_user(role_name="PARENT")
        w1, w2 = MagicMock(), MagicMock()
        db = _db_with_wallets([w1, w2])
        older, newer = _txn("older", created_at=None), _txn("newer", created_at=datetime.now(UTC))
        with patch(SCOPING_RESOLVE, return_value={"child-1", "child-2"}), patch(
            "app.services.finance_service.get_wallet_transactions",
            side_effect=[[older], [newer]],
        ):
            result = my_wallet_transactions(limit=200, db=db, current_user=user)
        # newest-first, naive created_at must not raise TypeError
        assert [t.id for t in result] == ["newer", "older"]

    def test_staff_viewer_gets_school_wide(self):
        user = _make_user(role_name="ADMIN")
        wallet = MagicMock()
        db = _db_with_wallets([wallet])
        with patch(SCOPING_RESOLVE, return_value=None), patch(
            "app.services.finance_service.get_wallet_transactions",
            return_value=[_txn("staff-txn")],
        ):
            result = my_wallet_transactions(limit=200, db=db, current_user=user)
        assert [t.id for t in result] == ["staff-txn"]

    def test_unknown_role_denied_by_default(self):
        user = _make_user(role_name="CAFETERIA_POS")
        db = MagicMock()
        with patch(SCOPING_RESOLVE, return_value=set()):
            result = my_wallet_transactions(limit=200, db=db, current_user=user)
        assert result == []

    def test_user_without_school_raises_400(self):
        user = _make_user(role_name="STUDENT", school_id=None)
        with patch(SCOPING_RESOLVE, return_value={"student-1"}):
            with pytest.raises(HTTPException) as exc_info:
                my_wallet_transactions(limit=200, db=MagicMock(), current_user=user)
        assert exc_info.value.status_code == 400

    def test_limit_caps_results(self):
        user = _make_user(role_name="STUDENT")
        wallet = MagicMock()
        db = _db_with_wallets([wallet])
        txns = [_txn(f"txn-{i}") for i in range(10)]
        with patch(SCOPING_RESOLVE, return_value={"student-1"}), patch(
            "app.services.finance_service.get_wallet_transactions",
            return_value=txns,
        ):
            result = my_wallet_transactions(limit=5, db=db, current_user=user)
        assert len(result) == 5

    def test_my_route_matches_before_wallet_student_id_route(self):
        """Regression: /wallet/my/transactions must be matched by the static
        route, not captured by /wallet/{student_id}/transactions (registered
        first would swallow "my" as a student_id and 403 under VIEW_FINANCE).
        Pure route matching against the router's own flat route list (kept in
        declaration order) — no DB, no dependency execution. FastAPI >= 0.138
        wraps included routers in _IncludedRouter objects on the app, so the
        router itself is the stable surface for ordering assertions.
        """
        scope = {
            "type": "http", "method": "GET",
            "path": "/wallet/my/transactions", "headers": [],
        }
        matched = None
        for route in finance_router.routes:
            match, _child_scope = route.matches(scope)
            if match == Match.FULL:
                matched = route
                break
        assert matched is not None, "no route matched /wallet/my/transactions"
        assert getattr(matched, "path", "") == "/wallet/my/transactions", (
            f"/wallet/my/transactions matched {matched.path!r} instead of the "
            "static my/ route — move the static declaration before "
            "/wallet/{student_id}/transactions"
        )
