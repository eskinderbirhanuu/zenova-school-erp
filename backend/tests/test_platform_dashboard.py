"""Super-admin dashboard aggregation tests (platform_commission_service).

Real in-memory SQLite — verifies the REAL platform totals, 12-month trends and
heartbeat-staleness alerts that replaced the old hardcoded dashboard numbers.
"""
import os
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("SECRET_KEY", "test-secret-key-platform")

from app.config import settings
from app.database import Base
from app.models.school import School
from app.models.user import User
from app.models.license import License
from app.models.heartbeat import SchoolHeartbeat
from app.models.platform_fee import PlatformFee
from app.models.school_transaction import SchoolTransaction
from app.services.platform_commission_service import get_super_admin_dashboard


@pytest.fixture()
def db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()
    engine.dispose()


def _seed(db):
    db.add_all([
        School(id="sch-1", name="Alpha", code="AL1", is_active=True, created_at=datetime(2026, 1, 15)),
        School(id="sch-2", name="Beta", code="BE1", is_active=False, created_at=datetime(2026, 3, 2)),
        User(id="u-1", email="a@zv.test", full_name="A", hashed_password="x", school_id="sch-1"),
    ])
    db.add_all([
        License(id="lic-1", key="KEY-1", school_id="sch-1", status="active", license_type="school"),
        License(id="lic-2", key="KEY-2", school_id="sch-2", status="expired", license_type="school"),
    ])
    txn = SchoolTransaction(id="txn-1", school_id="sch-1", payment_method="chapa",
                       amount=Decimal("100"), transaction_reference="TXN-TEST-1",
                       payment_date=datetime(2026, 12, 1))
    db.add(txn)
    db.add(PlatformFee(id="pf-1", school_id="sch-1", transaction_id="txn-1", fee_amount=Decimal("25.5"),
                       status="paid", month=12, year=2026))
    db.add(PlatformFee(id="pf-2", school_id="sch-1", transaction_id="txn-1", fee_amount=Decimal("10"),
                       status="pending", month=12, year=2026))
    # heartbeat: Alpha reported 2h ago (healthy), Beta 3 days ago (stale)
    now = datetime.now(timezone.utc)
    db.add(SchoolHeartbeat(server_id="srv-a", school_code="AL1", received_at=now - timedelta(hours=2)))
    db.add(SchoolHeartbeat(server_id="srv-b", school_code="BE1", received_at=now - timedelta(days=3)))
    db.commit()


def test_totals_are_real_counts(db):
    _seed(db)
    result = get_super_admin_dashboard(db)
    totals = result["totals"]
    assert totals["schools_total"] == 2
    assert totals["schools_active"] == 1
    assert totals["users_total"] == 1
    assert totals["licenses_total"] == 2
    assert totals["licenses_active"] == 1


def test_revenue_trend_has_twelve_months_with_real_paid_fees(db):
    _seed(db)
    result = get_super_admin_dashboard(db)
    trend = result["revenue_trend"]
    assert len(trend) == 12
    current = trend[-1]
    assert current["revenue"] == 25.5  # only the paid fee counts as revenue


def test_schools_growth_counts_new_schools_per_month(db):
    _seed(db)
    result = get_super_admin_dashboard(db)
    growth = result["schools_growth"]
    assert len(growth) == 12
    jan = next(g for g in growth if g["month"].endswith("-01"))
    assert jan["schools"] == 1  # Alpha created 2026-01-15


def test_heartbeat_alerts_flag_stale_schools(db):
    _seed(db)
    result = get_super_admin_dashboard(db)
    alerts = result["heartbeat_alerts"]
    codes = [a["school_code"] for a in alerts]
    assert "BE1" in codes      # 3 days silent → flagged
    assert "AL1" not in codes  # 2h ago → healthy


def test_fee_pipeline_fields_present(db):
    _seed(db)
    result = get_super_admin_dashboard(db)
    assert result["pending_fees"] == 10.0
    assert result["paid_fees"] == 25.5
    assert result["total_revenue"] == 35.5
