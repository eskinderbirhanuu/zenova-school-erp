"""Backup API endpoint tests: status, verify, restore (confirm gate + audit).

Sub-app pattern (no app.main import — that opens a real Postgres connection).
The endpoints call backup_service functions that open their OWN engine from
settings.database_url, so the fixture points settings at a real file-backed
SQLite database shared with the request session.
"""
import os
import uuid as uuid_mod
from datetime import date

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("SECRET_KEY", "test-secret-key-backup")

from app.config import settings
from app.database import Base, get_db
from app.models.school import School
from app.models.student import Student
from app.models.user import User
from app.api.v1.endpoints import backup as backup_router_module
from app.api.v1.deps import get_current_user
from app.services import backup_service


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_path = tmp_path / "app.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setattr(settings, "database_url", url, raising=False)
    # Plain JSON dump path: no encryption key is configured in tests, and a
    # keyless encrypted backup must raise (covered in test_backup_encryption.py).
    monkeypatch.setattr(settings, "backup_encrypt_enabled", False, raising=False)
    engine = create_engine(url)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    db = Session()
    db.add(School(id="sch-1", name="Zenova", code="ZV1"))
    db.add(User(id="user-1", email="admin@zv.test", full_name="Admin", is_active=True,
                hashed_password="x", school_id="sch-1", is_superuser=True))
    db.add(Student(id=str(uuid_mod.uuid4()), student_id="STU-2026-00001", first_name="A",
                   last_name="B", gender="male", date_of_birth=date(2012, 5, 15),
                   admission_date=date(2026, 9, 1), school_id="sch-1", status="active"))
    db.commit()

    monkeypatch.setattr(backup_service, "BACKUP_DIR", str(tmp_path), raising=False)
    monkeypatch.setattr(backup_service, "MANIFEST_PATH", str(tmp_path / "manifest.json"), raising=False)

    def override_get_db():
        yield db

    user = db.query(User).first()

    def override_user():
        return user

    # NOTE: require_permission(Permission.LICENSE_MANAGE) is a factory-produced
    # Depends(_check) closure — overriding the factory does NOT work. Instead the
    # fixture user is is_superuser=True, which passes has_permission() directly.
    app = FastAPI()
    app.include_router(backup_router_module.router, prefix="/api/v1")
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_user
    client = TestClient(app)
    yield client, db
    app.dependency_overrides.clear()
    db.close()
    engine.dispose()


def _make_backup():
    return backup_service.create_backup()


class TestBackupStatusEndpoint:
    def test_status_no_backups(self, client):
        client, _db = client
        r = client.get("/api/v1/backups/status")
        assert r.status_code == 200
        body = r.json()
        assert body["healthy"] is False
        assert body["reason"] == "no_backups"

    def test_status_after_backup(self, client):
        client, _db = client
        _make_backup()
        r = client.get("/api/v1/backups/status")
        assert r.status_code == 200
        assert r.json()["healthy"] is True


class TestVerifyRestoreEndpoints:
    def test_verify(self, client):
        client, _db = client
        entry = _make_backup()
        r = client.post(f"/api/v1/backups/{entry['filename']}/verify")
        assert r.status_code == 200
        body = r.json()
        assert body["ok"] is True
        assert body["test_restore_rows"]["students"] == 1

    def test_restore_refused_without_confirm(self, client):
        client, _db = client
        entry = _make_backup()
        r = client.post(f"/api/v1/backups/{entry['filename']}/restore", json={"confirm": False})
        assert r.status_code == 400
        assert "confirm" in r.json()["detail"].lower()

    def test_restore_with_confirm(self, client):
        client, db = client
        entry = _make_backup()
        # damage live data: wipe students, add a junk school
        db.query(Student).delete()
        db.add(School(id="sch-junk", name="Junk", code="JUNK"))
        db.commit()
        r = client.post(f"/api/v1/backups/{entry['filename']}/restore", json={"confirm": True})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["restored"] == entry["filename"]
        assert body["pre_restore_snapshot"]
        assert body["loaded"]["students"] == 1
        assert body["loaded"]["schools"] == 1  # junk school wiped by the restore
        assert body["health"]["ok"] is True
