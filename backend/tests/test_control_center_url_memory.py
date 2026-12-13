"""A school installed from the Control Center must be able to report back.

Found during the real licence journey: a school activated with a Control Center
key had an empty `CONTROL_CENTER_URL`, so `report_to_control_center` returned None
and the fleet view stayed empty. The operator could suspend the licence and the
school would never hear about it. The installer now records the authority that
issued the key; these tests pin the precedence and the fallback.
"""
import json
from pathlib import Path
from unittest.mock import patch

from app.services import control_center_service as ccs


def test_environment_wins_over_the_remembered_url(tmp_path, monkeypatch):
    monkeypatch.setenv("SERVER_ID_FILE", str(tmp_path / "server_id.json"))
    ccs.remember_control_center("https://remembered.example.org")
    with patch.object(ccs.settings, "control_center_url", "https://env.example.org/"):
        assert ccs.control_center_url() == "https://env.example.org"


def test_remembered_url_is_used_when_the_environment_is_empty(tmp_path, monkeypatch):
    monkeypatch.setenv("SERVER_ID_FILE", str(tmp_path / "server_id.json"))
    with patch.object(ccs.settings, "control_center_url", ""):
        assert ccs.control_center_url() == ""
        ccs.remember_control_center("https://cc.example.org/")
        assert ccs.control_center_url() == "https://cc.example.org"
        assert ccs.configured() is True


def test_the_file_lives_beside_the_server_identity(tmp_path, monkeypatch):
    identity = tmp_path / "server_id.json"
    monkeypatch.setenv("SERVER_ID_FILE", str(identity))
    ccs.remember_control_center("https://cc.example.org")
    stored = tmp_path / "control_center.json"
    assert stored.exists()
    assert json.loads(stored.read_text())["url"] == "https://cc.example.org"


def test_an_empty_url_is_not_recorded(tmp_path, monkeypatch):
    monkeypatch.setenv("SERVER_ID_FILE", str(tmp_path / "server_id.json"))
    ccs.remember_control_center("")
    assert not (tmp_path / "control_center.json").exists()


def test_a_corrupt_file_is_ignored(tmp_path, monkeypatch):
    monkeypatch.setenv("SERVER_ID_FILE", str(tmp_path / "server_id.json"))
    (tmp_path / "control_center.json").write_text("{not json")
    with patch.object(ccs.settings, "control_center_url", ""):
        assert ccs.control_center_url() == ""
