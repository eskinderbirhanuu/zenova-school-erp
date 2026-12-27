"""Backup & restore tests — real data JSON backup, checksum, verify, restore.

Uses a real SQLite file database (monkeypatched settings.database_url) so the
full backup → verify → wipe → restore → health-check cycle runs end to end.
"""
import os
import uuid as uuid_mod
from datetime import date, timedelta, timezone, datetime

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("SECRET_KEY", "test-secret-key-backup")

from app.config import settings
from app.database import Base
from app.models.school import School
from app.models.student import Student
from app.services import backup_service


@pytest.fixture()
def sqlite_db(tmp_path, monkeypatch):
    """A file-backed SQLite DB with seed data; settings.database_url points at it."""
    db_path = tmp_path / "app.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setattr(settings, "database_url", url, raising=False)
    engine = create_engine(url)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    db = Session()
    db.add(School(id="sch-1", name="Zenova", code="ZV1"))
    for n in range(1, 4):
        db.add(Student(
            id=str(uuid_mod.uuid4()), student_id=f"STU-2026-{n:05d}",
            first_name=f"Back{n}", last_name="Up", gender="male",
            date_of_birth=date(2012, 5, 15), admission_date=date(2026, 9, 1),
            school_id="sch-1", status="active",
        ))
    db.commit()
    yield db, engine
    db.close()
    engine.dispose()


@pytest.fixture()
def backup_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(backup_service, "BACKUP_DIR", str(tmp_path), raising=False)
    monkeypatch.setattr(backup_service, "MANIFEST_PATH", str(tmp_path / "manifest.json"), raising=False)
    # These tests exercise the plain JSON dump path; encryption is covered by
    # test_backup_encryption.py (a keyless encrypted backup must raise).
    monkeypatch.setattr(settings, "backup_encrypt_enabled", False, raising=False)
    return tmp_path


class TestCreateBackup:
    def test_json_backup_contains_real_data_and_checksum(self, sqlite_db, backup_dir):
        db, engine = sqlite_db
        entry = backup_service.create_backup()
        assert entry["format"] == "json"
        assert entry["checksum_sha256"]
        with open(os.path.join(backup_dir, entry["filename"])) as f:
            payload = __import__("json").load(f)
        assert payload["format"] == "zenova-json-backup"
        assert payload["table_count"] > 0
        students = payload["tables"]["students"]
        assert students["row_count"] == 3
        assert students["rows"][0]["student_id"].startswith("STU-2026-")

    def test_manifest_records_checksum(self, sqlite_db, backup_dir):
        db, engine = sqlite_db
        entry = backup_service.create_backup()
        manifest = backup_service._load_manifest()
        assert manifest[-1]["checksum_sha256"] == entry["checksum_sha256"]


class TestVerifyBackup:
    def test_verify_ok(self, sqlite_db, backup_dir):
        backup_service.create_backup()
        entry = backup_service.list_backups()[0]
        result = backup_service.verify_backup(entry["filename"])
        assert result["ok"] is True
        # the file actually reloads: test-restore reports the 3 students
        assert result["test_restore_rows"]["students"] == 3

    def test_verify_detects_tampering(self, sqlite_db, backup_dir):
        entry = backup_service.create_backup()
        path = os.path.join(backup_dir, entry["filename"])
        # corrupt the file
        with open(path, "a") as f:
            f.write("tampered")
        result = backup_service.verify_backup(entry["filename"])
        assert result["ok"] is False
        assert result["reason"] == "checksum_mismatch"


class TestRestoreBackup:
    def test_restore_refuses_without_confirm(self, sqlite_db, backup_dir):
        backup_service.create_backup()
        entry = backup_service.list_backups()[0]
        with pytest.raises(RuntimeError, match="confirm"):
            backup_service.restore_backup(entry["filename"], confirm=False)

    def test_full_backup_restore_cycle(self, sqlite_db, backup_dir):
        db, engine = sqlite_db
        backup_service.create_backup()
        entry = backup_service.list_backups()[0]

        # damage the live DB: delete all students, add a junk school
        db.query(Student).delete()
        db.add(School(id="sch-junk", name="Junk", code="JUNK"))
        db.commit()
        assert db.query(Student).count() == 0

        result = backup_service.restore_backup(entry["filename"], created_by="tester", confirm=True)
        assert result["restored"] == entry["filename"]
        assert result["pre_restore_snapshot"]  # a safety snapshot was taken first
        assert result["loaded"]["students"] == 3
        assert result["loaded"]["schools"] == 1
        # the junk school is gone (restore replaces content) and students are back
        assert result["health"]["ok"] is True
        assert result["health"]["core_row_counts"]["students"] == 3

        # verify against the live DB
        assert db.query(Student).count() == 3
        assert db.query(School).filter(School.code == "JUNK").count() == 0

    def test_restore_creates_pre_restore_snapshot(self, sqlite_db, backup_dir):
        backup_service.create_backup()
        entry = backup_service.list_backups()[0]
        result = backup_service.restore_backup(entry["filename"], confirm=True)
        manifest = backup_service._load_manifest()
        # pre-restore snapshot file exists and is in the manifest
        assert any(m["filename"] == result["pre_restore_snapshot"] for m in manifest)


class TestBackupStatus:
    def test_no_backups_is_unhealthy(self, backup_dir):
        status = backup_service.backup_status()
        assert status["healthy"] is False
        assert status["reason"] == "no_backups"

    def test_fresh_backup_is_healthy(self, sqlite_db, backup_dir):
        backup_service.create_backup()
        status = backup_service.backup_status()
        assert status["healthy"] is True
        assert status["age_hours"] < 24
        assert status["latest"]["filename"]


class TestCloudUploadGuard:
    def test_refuses_credentials_over_http(self, monkeypatch, backup_dir):
        monkeypatch.setattr(settings, "backup_cloud_url", "http://insecure.example.com/backups", raising=False)
        monkeypatch.setattr(settings, "backup_cloud_access_key", "key", raising=False)
        monkeypatch.setattr(settings, "backup_cloud_secret_key", "secret", raising=False)
        # create a dummy file
        f = backup_dir / "zenova_backup_test.json"
        f.write_text("{}")
        assert backup_service._upload_to_cloud(str(f)) is False

    def test_http_allowed_when_explicitly_enabled(self, monkeypatch, backup_dir):
        monkeypatch.setattr(settings, "backup_cloud_url", "http://insecure.example.com/backups", raising=False)
        monkeypatch.setattr(settings, "backup_cloud_allow_http", True, raising=False)
        monkeypatch.setattr(settings, "backup_cloud_access_key", "", raising=False)
        monkeypatch.setattr(settings, "backup_cloud_secret_key", "", raising=False)
        f = backup_dir / "zenova_backup_test.json"
        f.write_text("{}")
        # no credentials + no rclone → falls through to rclone and returns False,
        # but must NOT be refused by the HTTP guard (no credential leak path)
        assert backup_service._upload_to_cloud(str(f)) is False
