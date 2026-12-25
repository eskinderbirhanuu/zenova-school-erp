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
from datetime import datetime, timedelta, timezone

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
from app.services.heartbeat_service import notify_backup_status_change, purge_old_telemetry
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
        import time, secrets as _s
        from app.core.heartbeat_auth import heartbeat_signature
        from app.config import settings as real_settings
        NONCE = "n-" + _s.token_urlsafe(12)  # fresh per run: nonces are stored in Redis
        body = payload.model_dump_json().encode()
        ts = str(int(time.time()))
        sig = heartbeat_signature("test-secret", payload.school_code, payload.server_id,
                                  payload.license_key, ts, NONCE, body)
        from unittest.mock import patch as _patch
        with _patch.object(real_settings, "sync_secret", "test-secret"):
            resp = license_heartbeat(
                payload=payload, request=_Req(), x_server_id="srv-1",
                x_hmac_signature=sig, db=db, x_heartbeat_timestamp=ts,
                x_heartbeat_nonce=NONCE, raw_body=body,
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
        now = datetime.now(timezone.utc)
        for i, cpu in enumerate([10.0, 30.0, 20.0]):
            hb = SchoolHeartbeat(
                server_id=f"srv-3-{i}", school_code="FL1", version="9.9.9",
                received_at=now - timedelta(minutes=30 - i * 10),
            )
            db.add(hb)
            db.flush()
            db.add(SchoolHeartbeatMetrics(
                heartbeat_id=hb.id, school_code="FL1", cpu_percent=cpu, backup_healthy=True,
                received_at=now - timedelta(minutes=30 - i * 10),
            ))
        db.commit()
        result = platform_fleet_health(db=db, current_user=admin)
        row = result["schools"][0]
        assert row["cpu_percent"] == 20.0  # newest sample
        assert row["backup_healthy"] is True
        assert result["summary"]["backup_unhealthy"] == 0
        hist = row["cpu_history"]
        assert [h["cpu_percent"] for h in hist] == [10.0, 30.0, 20.0]  # chronological
        assert all(h["received_at"] for h in hist)

    def test_fleet_no_telemetry_gives_empty_history(self, db):
        db.add(School(id="sch-t4", name="Quiet Academy", code="QT1"))
        db.commit()
        admin = User(id="su-t2", is_superuser=True, full_name="SU2", email="su2@x.demo", hashed_password="x")
        db.add(admin)
        db.add(SchoolHeartbeat(server_id="srv-4", school_code="QT1", version="1.0",
                               received_at=datetime.now(timezone.utc)))
        db.commit()
        result = platform_fleet_health(db=db, current_user=admin)
        row = result["schools"][0]
        assert row["cpu_percent"] is None
        assert row["cpu_history"] == []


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


class TestBackupAlert:
    def _school(self, db, code):
        db.add(School(id=f"sch-{code}", name=f"{code} Academy", code=code))
        db.commit()

    def _heartbeat_with_backup(self, db, code, healthy):
        hb = SchoolHeartbeat(server_id=f"srv-{code}-{healthy}", school_code=code, version="1.0",
                             received_at=datetime.now(timezone.utc))
        db.add(hb)
        db.flush()
        db.add(SchoolHeartbeatMetrics(heartbeat_id=hb.id, school_code=code,
                                      backup_healthy=healthy, received_at=datetime.now(timezone.utc)))
        db.commit()
        notify_backup_status_change(db, code, healthy)

    def test_alert_once_then_silent_then_recovery(self, db):
        from app.models.communication import Notification
        self._school(db, "BA1")
        su = User(id="su-b1", is_superuser=True, full_name="SU", email="su.b1@x.demo", hashed_password="x")
        db.add(su)
        cc_admin_role = Role(id=str(uuid_mod.uuid4()), name="ZENOVA_CORPORATE_ADMIN")
        db.add(cc_admin_role)
        db.flush()
        cc_admin = User(id="u-cc-b1", full_name="Corp Admin", email="corp.b1@x.demo",
                        hashed_password="x", is_active=True)
        db.add(cc_admin)
        db.flush()
        db.add(UserRole(user_id="u-cc-b1", role_id=cc_admin_role.id))
        db.commit()

        self._heartbeat_with_backup(db, "BA1", False)  # first unhealthy -> alert
        notes = db.query(Notification).filter(Notification.notification_type == "fleet_alert").all()
        assert len(notes) == 2  # superuser + corporate admin
        assert all("backup unhealthy" in n.title for n in notes)
        assert {n.user_id for n in notes} == {"su-b1", "u-cc-b1"}

        self._heartbeat_with_backup(db, "BA1", False)  # still unhealthy -> silent
        assert db.query(Notification).filter(Notification.notification_type == "fleet_alert").count() == 2

        self._heartbeat_with_backup(db, "BA1", True)  # recovery -> notice
        notes = db.query(Notification).filter(Notification.notification_type == "fleet_alert").all()
        assert len(notes) == 4
        assert sum(1 for n in notes if "recovered" in n.title) == 2

        self._heartbeat_with_backup(db, "BA1", True)  # still healthy -> silent
        assert db.query(Notification).filter(Notification.notification_type == "fleet_alert").count() == 4


class TestTelemetryRetention:
    def test_purge_deletes_only_old_rows(self, db):
        from datetime import timedelta as td
        now = datetime.now(timezone.utc)
        old_hb = SchoolHeartbeat(server_id="old", school_code="OLD1", version="1.0",
                                 received_at=now - timedelta(days=120))
        new_hb = SchoolHeartbeat(server_id="new", school_code="OLD1", version="1.0",
                                 received_at=now - timedelta(days=1))
        old_keep_hb = SchoolHeartbeat(server_id="oldest-keep", school_code="KEEP1", version="1.0",
                                      received_at=now - timedelta(days=200))
        db.add_all([old_hb, new_hb, old_keep_hb])
        db.flush()
        db.add_all([
            SchoolHeartbeatMetrics(heartbeat_id=old_hb.id, school_code="OLD1", received_at=now - timedelta(days=120)),
            SchoolHeartbeatMetrics(heartbeat_id=new_hb.id, school_code="OLD1", received_at=now - timedelta(days=1)),
            SchoolHeartbeatMetrics(heartbeat_id=old_keep_hb.id, school_code="KEEP1", received_at=now - timedelta(days=200)),
        ])
        db.commit()

        counts = purge_old_telemetry(db, metrics_days=30, heartbeat_days=90)
        assert counts["metrics_deleted"] == 2  # both old samples
        assert counts["heartbeats_deleted"] == 1  # old_hb only (old_keep_hb is newest for KEEP1)
        remaining_hb = {hb.server_id for hb in db.query(SchoolHeartbeat).all()}
        assert remaining_hb == {"new", "oldest-keep"}
        remaining_m = db.query(SchoolHeartbeatMetrics).count()
        assert remaining_m == 1  # the fresh sample
