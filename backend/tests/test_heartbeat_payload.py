"""The heartbeat payload must carry the school code the Control Center knows.

Found in the real licence journey: `server_id.json` stores the school UUID, the
Control Center indexes schools by their code, so the report was skipped with
"this server has no school code yet" and the school stayed invisible (and so
unsuspendable).
"""
from unittest.mock import MagicMock, patch

from app.services import control_center_service as ccs


def _fake_response(body: dict, status_code: int = 200):
    response = MagicMock()
    response.status_code = status_code
    response.json.return_value = body
    return response


def test_school_code_is_read_from_the_database_when_the_identity_lacks_it():
    identity = {"server_id": "SRV-1", "school_id": "uuid-1", "server_role": "MAIN_SCHOOL"}
    school = MagicMock(code="TSR-001")
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = school

    captured = {}

    def fake_post(url, json=None, **kwargs):
        captured["url"] = url
        captured["json"] = json
        return _fake_response({"found": True, "license_status": "active", "is_active": True})

    client = MagicMock()
    client.__enter__.return_value = client
    client.post.side_effect = fake_post

    with patch.object(ccs, "_identity", return_value=identity), \
            patch.object(ccs, "configured", return_value=True), \
            patch.object(ccs, "_dependency_status", return_value=("ok", "ok")), \
            patch.object(ccs.settings, "control_center_url", "https://cc.example.org"), \
            patch.object(ccs.httpx, "Client", return_value=client), \
            patch.object(ccs, "_last_report_at", None):
        result = ccs.report_to_control_center(db, force=True)

    assert captured["json"]["school_code"] == "TSR-001"
    assert captured["json"]["domain"] == "TSR-001"
    assert result["found"] is True


def test_no_school_code_still_skips_the_report():
    identity = {"server_id": "SRV-1", "school_id": "uuid-1"}
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = None

    with patch.object(ccs, "_identity", return_value=identity), \
            patch.object(ccs, "configured", return_value=True), \
            patch.object(ccs, "_dependency_status", return_value=("ok", "ok")), \
            patch.object(ccs.settings, "school_id", ""), \
            patch.object(ccs, "_last_report_at", None):
        assert ccs.report_to_control_center(db, force=True) is None
