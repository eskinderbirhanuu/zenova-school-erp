"""Backups are the school's last line of defence — the fake ones must go.

Three defects this suite pins:

* a cloud upload sent the database and its Basic-auth credentials over plain
  HTTP, which is readable by anyone on the school LAN;
* when `pg_dump` was missing the service wrote a small JSON file and listed it as
  a backup, so the screen showed a backup while holding none of the data;
* `restore_backup()` existed in the service but no endpoint called it, so no
  school could restore from the product.
"""
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints import backup as backup_endpoint
from app.api.v1.endpoints.backup import RestoreRequest
from app.services import backup_service


def _temp_file(tmp_path):
    path = tmp_path / "zenova_backup_20260101_030000.sql"
    path.write_bytes(b"-- dump\n")
    return str(path)


class TestCloudUploadScheme:
    def test_plain_http_is_refused_without_the_override(self, tmp_path):
        path = _temp_file(tmp_path)
        with patch.object(backup_service.settings, "backup_cloud_url", "http://nas.school.local/backups"), \
                patch.object(backup_service.settings, "backup_cloud_access_key", "key"), \
                patch.object(backup_service.settings, "backup_cloud_secret_key", "secret"), \
                patch.object(backup_service.settings, "backup_cloud_allow_insecure", False), \
                patch("urllib.request.urlopen") as urlopen:
            assert backup_service._upload_to_cloud(path) is False
        urlopen.assert_not_called()

    def test_https_upload_is_allowed(self, tmp_path):
        path = _temp_file(tmp_path)
        with patch.object(backup_service.settings, "backup_cloud_url", "https://backups.zenova.et/school"), \
                patch.object(backup_service.settings, "backup_cloud_access_key", "key"), \
                patch.object(backup_service.settings, "backup_cloud_secret_key", "secret"), \
                patch.object(backup_service.settings, "backup_cloud_allow_insecure", False), \
                patch("urllib.request.urlopen") as urlopen:
            assert backup_service._upload_to_cloud(path) is True
        assert urlopen.call_count == 1

    def test_http_is_allowed_when_an_operator_accepts_the_risk(self, tmp_path):
        path = _temp_file(tmp_path)
        with patch.object(backup_service.settings, "backup_cloud_url", "http://192.168.1.50/backups"), \
                patch.object(backup_service.settings, "backup_cloud_access_key", "key"), \
                patch.object(backup_service.settings, "backup_cloud_secret_key", "secret"), \
                patch.object(backup_service.settings, "backup_cloud_allow_insecure", True), \
                patch("urllib.request.urlopen") as urlopen:
            assert backup_service._upload_to_cloud(path) is True
        assert urlopen.call_count == 1


class TestNoPlaceholderBackup:
    def test_missing_pg_dump_fails_instead_of_writing_a_fake_backup(self, tmp_path):
        with patch.object(backup_service, "BACKUP_DIR", str(tmp_path)), \
                patch.object(backup_service, "MANIFEST_PATH", str(tmp_path / "manifest.json")), \
                patch.object(backup_service.shutil, "which", return_value=None):
            with pytest.raises(RuntimeError) as excinfo:
                backup_service.create_backup()
        assert "pg_dump" in str(excinfo.value)
        assert list(tmp_path.glob("*.json")) == []
        assert list(tmp_path.glob("*.sql*")) == []


class TestDumpCredentials:
    def test_percent_encoded_password_is_decoded_for_psql(self):
        """`@` in DB_PASSWORD arrives as %40 in the URL and must reach psql raw."""
        url = "postgresql://zenova:Str0ngP%40ssw0rd@db:5432/zenova_prod"
        with patch.object(backup_service.settings, "database_url", url):
            target, env = backup_service._psql_target()
        assert env["PGPASSWORD"] == "Str0ngP@ssw0rd"
        assert "ssw0rd" not in target  # the URL handed to psql carries no password

    def test_a_plain_password_is_passed_through(self):
        url = "postgresql://zenova:simplepass@db:5432/zenova_prod"
        with patch.object(backup_service.settings, "database_url", url):
            _, env = backup_service._psql_target()
        assert env["PGPASSWORD"] == "simplepass"


class TestRestoreIsAtomic:
    """A failed load must not leave the school with an empty schema.

    The wipe and the load ran as two separate psql commands, so a dump that
    failed half way (a 17-client dump loaded by a 16 server) left the database
    empty: the drop had committed, the load had not. One transaction fixes it.
    """

    def _run(self, tmp_path, monkeypatch, returncode):
        dump = tmp_path / "zenova_20260101_030000_ab12cd.sql"
        dump.write_text("-- dump\nCREATE TABLE t (id int);\n")
        monkeypatch.setattr(backup_service, "BACKUP_DIR", str(tmp_path))
        monkeypatch.setattr(backup_service.shutil, "which", lambda name: f"/usr/bin/{name}")
        monkeypatch.setattr(backup_service, "_psql_target", lambda: ("postgresql://u@db:5432/z", {}))
        calls = []

        class Result:
            def __init__(self, code, err=""):
                self.returncode = code
                self.stderr = err
                self.stdout = ""

        def fake_run(cmd, **kwargs):
            calls.append(cmd)
            if returncode != 0:
                return Result(returncode, 'ERROR: unrecognized configuration parameter "transaction_timeout"')
            return Result(0)

        monkeypatch.setattr(backup_service.subprocess, "run", fake_run)
        return dump, calls

    def test_one_psql_call_with_single_transaction(self, tmp_path, monkeypatch):
        dump, calls = self._run(tmp_path, monkeypatch, 0)
        result = backup_service.restore_backup(dump.name)
        assert len(calls) == 1, "the wipe and the load must be one command, not two"
        assert "--single-transaction" in calls[0]
        assert "ON_ERROR_STOP=1" in calls[0]
        assert result["restored_from"] == dump.name
        # no temporary combined file is left behind
        assert [p.name for p in tmp_path.iterdir() if p.name.startswith(".restore-")] == []

    def test_a_failed_load_says_it_was_rolled_back(self, tmp_path, monkeypatch):
        dump, _ = self._run(tmp_path, monkeypatch, 1)
        with pytest.raises(RuntimeError, match="rolled back"):
            backup_service.restore_backup(dump.name)
        assert [p.name for p in tmp_path.iterdir() if p.name.startswith(".restore-")] == []


class TestListingSeesFilesOnDisk:
    """The deployment's backup-worker writes dumps without the manifest."""

    def test_worker_dump_without_a_manifest_entry_is_listed(self, tmp_path):
        dump = tmp_path / "zenova_20260101_030000_ab12cd.sql"
        dump.write_bytes(b"-- dump\n")
        with patch.object(backup_service, "BACKUP_DIR", str(tmp_path)), \
                patch.object(backup_service, "MANIFEST_PATH", str(tmp_path / "manifest.json")):
            rows = backup_service.list_backups()
        assert [r["filename"] for r in rows] == [dump.name]
        assert rows[0]["size_display"]
        assert rows[0]["encrypted"] is False

    def test_encrypted_file_is_marked_and_non_backups_ignored(self, tmp_path):
        (tmp_path / "zenova_20260101_030000_ab12cd.sql.age").write_bytes(b"x")
        (tmp_path / "notes.txt").write_text("ignore me")
        (tmp_path / "manifest.json").write_text("[]")
        with patch.object(backup_service, "BACKUP_DIR", str(tmp_path)), \
                patch.object(backup_service, "MANIFEST_PATH", str(tmp_path / "manifest.json")):
            rows = backup_service.list_backups()
        assert len(rows) == 1
        assert rows[0]["encrypted"] is True

    def test_manifest_time_is_kept_when_present(self, tmp_path):
        name = "zenova_20260101_030000_ab12cd.sql"
        (tmp_path / name).write_bytes(b"-- dump\n")
        manifest = [{"filename": name, "created_at": "2026-01-01T03:00:00+00:00", "size_display": "9 B"}]
        (tmp_path / "manifest.json").write_text(__import__("json").dumps(manifest))
        with patch.object(backup_service, "BACKUP_DIR", str(tmp_path)), \
                patch.object(backup_service, "MANIFEST_PATH", str(tmp_path / "manifest.json")):
            rows = backup_service.list_backups()
        assert rows[0]["created_at"] == "2026-01-01T03:00:00+00:00"


class TestRestoreEndpoint:
    def _call(self, filename, body, db=None, user=None):
        request = MagicMock()
        request.headers = {}
        request.client = MagicMock(host="127.0.0.1")
        return backup_endpoint.restore_backup(
            filename, body, request,
            db=db or MagicMock(),
            current_user=user or MagicMock(id="user-1", school_id="school-1"),
        )

    def test_restore_without_confirm_does_nothing(self):
        with patch.object(backup_endpoint.backup_service, "create_backup") as create:
            with pytest.raises(HTTPException) as excinfo:
                self._call("zenova_backup_20260101_030000.sql", RestoreRequest(confirm=False))
        assert excinfo.value.status_code == 400
        assert "confirm" in excinfo.value.detail.lower()
        create.assert_not_called()

    def test_restore_is_cancelled_when_the_safety_backup_fails(self):
        with patch.object(backup_endpoint.backup_service, "create_backup",
                          side_effect=RuntimeError("pg_dump not found")), \
                patch.object(backup_endpoint.backup_service, "restore_backup") as restore:
            with pytest.raises(HTTPException) as excinfo:
                self._call("zenova_backup_20260101_030000.sql", RestoreRequest(confirm=True))
        assert excinfo.value.status_code == 500
        assert "safety backup" in excinfo.value.detail
        restore.assert_not_called()

    def test_a_traversal_filename_is_rejected(self):
        with patch.object(backup_endpoint.backup_service, "create_backup") as create:
            with pytest.raises(HTTPException) as excinfo:
                self._call("../../etc/passwd", RestoreRequest(confirm=True))
        assert excinfo.value.status_code in (400, 404)
        create.assert_not_called()
