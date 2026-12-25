"""Fleet telemetry + print-status notification regression tests.

1. Heartbeat receiver persists cpu/backup telemetry (school_heartbeat_metrics)
   and skips the row when the payload carries none (older servers).
2. /platform/fleet-health surfaces the latest telemetry per school.
3. CC processing a print request notifies the requesting school (requester +
   CARD_PRINT permission holders).
"""
import io
import os
import uuid as uuid_mod
from datetime import datetime, timezone

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.school import School
from app.models.user import User
from app.models.role import Role
from app.models.user_role import UserRole
from app.models.student import Student
from app.models.heartbeat import SchoolHeartbeat, SchoolHeartbeatMetrics
from app.models.communication import Notification
from app.api.v1.endpoints.license_authority import license_heartbeat
from app.api.v1.endpoints.platform_commission import platform_fleet_health
from app.api.v1.endpoints.license_authority import HeartbeatPayload
from app.services import nfc_v2_service
from app.schemas.nfc_v2 import CardPrintRequestCreate
from app.main import app


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    yield session
    session.close()
    engine.dispose()


class TestHeartbeatTelemetry:
    def test_metrics_persisted_when_payload_carries_them(self, db):
        db.add(School(id="sch-t1", name="Telemetry Academy", code="TL1"))
        db.commit()
        payload = HeartbeatPayload(
            server_id="srv-1", school_code="TL1", server_role="primary",
            version="1.2.3", license_key="ZNV-X",
            cpu_percent=42.5, backup_healthy=False,
        )
        class _Req:
            client = None
        resp = license_heartbeat(
            payload=payload, request=_Req(), x_server_id="srv-1",
            x_hmac_signature=None, db=db,
        )
        assert resp.status == "ok"
        rows = db.query(SchoolHeartbeatMetrics).all()
        assert len(rows) == 1
        assert rows[0].cpu_percent == 42.5
        assert rows[0].backup_healthy is False

    def test_no_metrics_row_when_payload_has_none(self, db):
        db.add(School(id="sch-t2", name="Legacy Academy", code="LG1"))
        db.commit()
        payload = HeartbeatPayload(server_id="srv-2", school_code="LG1", version="1.0.0")
        class _Req:
            client = None
        license_heartbeat(payload=payload, request=_Req(), x_server_id="srv-2",
                          x_hmac_signature=None, db=db)
        assert db.query(SchoolHeartbeatMetrics).count() == 0

    def test_fleet_surfaces_latest_telemetry(self, db):
        db.add(School(id="sch-t3", name="Fleet Academy", code="FL1"))
        db.commit()
        admin = User(id="su-t1", is_superuser=True, full_name="SU", email="su@x.demo", hashed_password="x")
        db.add(admin)
        hb = SchoolHeartbeat(
            server_id="srv-3", school_code="FL1", version="9.9.9",
            received_at=datetime.now(timezone.utc),
        )
        db.add(hb)
        db.flush()
        db.add(SchoolHeartbeatMetrics(
            heartbeat_id=hb.id, school_code="FL1", cpu_percent=12.3, backup_healthy=True,
            received_at=datetime.now(timezone.utc),
        ))
        db.commit()
        result = platform_fleet_health(db=db, current_user=admin)
        row = result["schools"][0]
        assert row["cpu_percent"] == 12.3
        assert row["backup_healthy"] is True
        assert result["summary"]["backup_unhealthy"] == 0


class TestPrintStatusNotification:
    def test_approval_notifies_requester(self, db):
        school = School(id="sch-n1", name="Notify Academy", code="NT1")
        db.add(school)
        db.flush()
        role = Role(id=str(uuid_mod.uuid4()), name="ADMIN")
        db.add(role)
        db.flush()
        requester = User(
            id=str(uuid_mod.uuid4()), school_id="sch-n1", role_id=role.id,
            full_name="School Admin", email="admin@n1.demo",
            hashed_password="x", is_active=True,
        )
        db.add(requester)
        db.flush()
        db.add(UserRole(user_id=requester.id, role_id=role.id))
        db.commit()

        # request_card_print signature: (db, card_type, reference_id, requested_by, notes, school_id)
        req = nfc_v2_service.request_card_print(
            db, "student", "stu-1", requested_by=requester.id, notes=None, school_id="sch-n1",
        )
        assert req.status == "pending"
        assert db.query(Notification).count() == 0  # request alone doesn't notify

        processed = nfc_v2_service.process_print_request(db, req.id, "cc-officer-1", "approve")
        assert processed.status == "approved"

        notes = db.query(Notification).all()
        assert len(notes) >= 1
        assert any(n.user_id == requester.id for n in notes)
        assert "approved" in notes[0].title.lower() or "approved" in (notes[0].message or "").lower()
