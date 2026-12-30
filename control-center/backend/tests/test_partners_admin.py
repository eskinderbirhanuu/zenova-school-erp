"""Partner feed: public read rules + team-managed CRUD (owner/admin + sales).

The public endpoint feeds the mobile partner strip, so it must only ever send
active, in-schedule partners, ordered by `sort_order`, without internal fields.
Writing is limited to the owner/admin team and the sales team, validates input
(https-only links, lengths, dates, max count) and is audited.
"""
import json
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.models.audit_log import AuditLog
from app.models.staff import StaffUser
from app.services import admin_auth


def _iso(delta_hours: int = 0) -> str:
    return (datetime.now(timezone.utc) + timedelta(hours=delta_hours)).isoformat().replace("+00:00", "Z")


def _make_user(db, email, team):
    user = StaffUser(
        email=email,
        role="super_admin",
        team=team,
        password_hash=admin_auth.hash_password("Partners-Passw0rd!2026"),
        must_change_password=False,
        totp_enabled=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture
def env(tmp_path, monkeypatch, db_session):
    from app.api.v1.endpoints import partners as partners_module
    from app.main import app

    partners_file = tmp_path / "partners.json"
    partners_file.write_text(
        json.dumps(
            {
                "partners": [
                    {"name": "Later", "tagline": "Starts tomorrow", "active": True, "start_at": _iso(24), "sort_order": 1},
                    {"name": "Chapa", "tagline": "Payment Gateway", "active": True, "sort_order": 5, "internal_notes": "secret"},
                    {"name": "Paused", "tagline": "Hidden", "active": False, "sort_order": 0},
                    {"name": "Ended", "tagline": "Finished", "active": True, "end_at": _iso(-24), "sort_order": 0},
                    {"name": "Telebirr", "tagline": "Mobile Money", "active": True, "sort_order": 2},
                ],
                "show_to_students": False,
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(partners_module, "_PARTNERS_FILE", partners_file)
    partners_module._partners_hits.clear()

    for email, team in (("owner@zenova.app", None), ("sales@zenova.app", "sales"), ("finance@zenova.app", "finance")):
        _make_user(db_session, email, team)

    holder = {"email": "owner@zenova.app"}
    saved = dict(app.dependency_overrides)
    app.dependency_overrides[partners_module.verify_token] = lambda: {"sub": "t", "email": holder["email"], "scope": "full"}
    client = TestClient(app)
    yield client, partners_file, holder, db_session
    c = client
    del c
    partners_module._partners_hits.clear()
    app.dependency_overrides.clear()
    app.dependency_overrides.update(saved)


def test_public_feed_only_sends_active_in_schedule_partners_in_order(env):
    client, _file, _holder, _db = env
    res = client.get("/api/v1/public/partners")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["show_to_students"] is False
    assert [p["name"] for p in body["partners"]] == ["Telebirr", "Chapa"]
    assert all("internal_notes" not in p and "active" not in p for p in body["partners"])
    assert body["partners"][0] == {"name": "Telebirr", "tagline": "Mobile Money", "sort_order": 2}


def test_legacy_bare_list_and_corrupt_file_still_serve_a_valid_shape(env):
    client, file, _holder, _db = env
    file.write_text(json.dumps([{"name": "Legacy Partner"}]), encoding="utf-8")
    body = client.get("/api/v1/public/partners").json()
    assert body["partners"] == [{"name": "Legacy Partner", "sort_order": 0}]
    assert body["show_to_students"] is False

    file.write_text("{not json", encoding="utf-8")
    body = client.get("/api/v1/public/partners").json()
    assert body == {"partners": [], "show_to_students": False}


def test_public_feed_is_rate_limited(env, monkeypatch):
    from app.api.v1.endpoints import partners as partners_module

    client, _file, _holder, _db = env
    monkeypatch.setattr(partners_module, "_PARTNERS_MAX_PER_WINDOW", 2)
    partners_module._partners_hits.clear()
    assert client.get("/api/v1/public/partners").status_code == 200
    assert client.get("/api/v1/public/partners").status_code == 200
    assert client.get("/api/v1/public/partners").status_code == 429


def test_admin_endpoints_require_authentication(env):
    from app.api.v1.endpoints import partners as partners_module
    from app.main import app

    client, _file, _holder, _db = env
    app.dependency_overrides.pop(partners_module.verify_token)
    assert client.get("/api/v1/partners").status_code == 401
    assert client.put("/api/v1/partners", json={"partners": []}).status_code == 401


def test_only_owner_admin_and_sales_can_manage_partners(env):
    client, _file, holder, _db = env
    holder["email"] = "finance@zenova.app"
    assert client.get("/api/v1/partners").status_code == 403
    assert client.post("/api/v1/partners", json={"name": "X"}).status_code == 403

    holder["email"] = "sales@zenova.app"
    assert client.get("/api/v1/partners").status_code == 200

    holder["email"] = "owner@zenova.app"
    assert client.get("/api/v1/partners").status_code == 200


def test_admin_list_includes_inactive_entries_and_flags(env):
    client, _file, _holder, _db = env
    body = client.get("/api/v1/partners").json()
    assert sorted(p["name"] for p in body["partners"]) == ["Chapa", "Ended", "Later", "Paused", "Telebirr"]
    paused = next(p for p in body["partners"] if p["name"] == "Paused")
    assert paused["active"] is False
    assert body["show_to_students"] is False


def test_create_update_delete_and_replace_are_written_and_audited(env):
    client, file, _holder, db = env

    created = client.post(
        "/api/v1/partners",
        json={"name": "New Bank", "tagline": "Banking", "url": "https://bank.example", "sort_order": 0, "active": True},
    )
    assert created.status_code == 201, created.text
    assert [p["name"] for p in created.json()["partners"]][-1] == "New Bank"
    assert client.get("/api/v1/public/partners").json()["partners"][0]["name"] == "New Bank"

    index = next(i for i, p in enumerate(created.json()["partners"]) if p["name"] == "New Bank")
    patched = client.patch(f"/api/v1/partners/{index}", json={"tagline": "Banking Partner", "active": False})
    assert patched.status_code == 200, patched.text
    assert patched.json()["partner"]["tagline"] == "Banking Partner"
    assert "New Bank" not in [p["name"] for p in client.get("/api/v1/public/partners").json()["partners"]]

    deleted = client.delete(f"/api/v1/partners/{index}")
    assert deleted.status_code == 200
    assert "New Bank" not in [p["name"] for p in deleted.json()["partners"]]

    replaced = client.put(
        "/api/v1/partners",
        json={"partners": [{"name": "Solo", "url": "https://solo.example"}], "show_to_students": True},
    )
    assert replaced.status_code == 200, replaced.text
    public = client.get("/api/v1/public/partners").json()
    assert public == {
        "partners": [{"name": "Solo", "url": "https://solo.example", "sort_order": 0}],
        "show_to_students": True,
    }
    stored = json.loads(file.read_text(encoding="utf-8"))
    assert stored["show_to_students"] is True and len(stored["partners"]) == 1

    db.expire_all()
    actions = [row.action for row in db.query(AuditLog).order_by(AuditLog.id.asc()).all()]
    assert actions == ["partners.create", "partners.update_entry", "partners.delete", "partners.update"]
    actors = {row.actor for row in db.query(AuditLog).all()}
    assert actors == {"owner@zenova.app"}


@pytest.mark.parametrize(
    "payload",
    [
        {"name": "   "},
        {"name": "X", "url": "http://insecure.example"},
        {"name": "X", "logo": "javascript:alert(1)"},
        {"name": "X", "start_at": "not-a-date"},
        {"name": "X", "start_at": _iso(24), "end_at": _iso(1)},
        {"name": "A" * 81},
    ],
)
def test_invalid_partners_are_rejected_without_changing_the_file(env, payload):
    client, file, _holder, _db = env
    before = file.read_text(encoding="utf-8")
    res = client.post("/api/v1/partners", json=payload)
    assert res.status_code == 422, res.text
    assert file.read_text(encoding="utf-8") == before


def test_at_most_twenty_partners(env):
    client, _file, _holder, _db = env
    many = [{"name": f"P{i}"} for i in range(21)]
    assert client.put("/api/v1/partners", json={"partners": many}).status_code == 422
    assert client.put("/api/v1/partners", json={"partners": many[:20]}).status_code == 200


def test_missing_partner_index_is_404(env):
    client, _file, _holder, _db = env
    assert client.patch("/api/v1/partners/99", json={"tagline": "x"}).status_code == 404
    assert client.delete("/api/v1/partners/99").status_code == 404


def test_public_config_serves_a_sanitized_zenova_announcement(env, tmp_path, monkeypatch):
    """The ZENOVA announcement bar reads /public/config: one short line per
    language, trimmed and capped, unknown fields dropped, url-free."""
    from app.api.v1.endpoints import partners as partners_module

    client, _file, _holder, _db = env

    # Default file: the announcement is present and off.
    body = client.get("/api/v1/public/config").json()
    assert body["announcement"] == {"enabled": False, "text": {"en": "", "am": "", "om": "", "ti": ""}}

    cfg_file = tmp_path / "remote_config.json"
    cfg_file.write_text(
        json.dumps(
            {
                "announcement": {
                    "enabled": True,
                    "text": {
                        "en": "  Welcome to ZENOVA  ",
                        "am": "እንኳን ደህና መጡ",
                        "om": "Baga nagaan dhuftan",
                        "ti": "እንቋዕ ደሓን መጻእኩም",
                        "fr": "Bienvenue",
                        "de": 42,
                    },
                    "url": "http://insecure.example",
                    "html": "<script>alert(1)</script>",
                },
                "message": "",
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(partners_module, "_REMOTE_CONFIG_FILE", cfg_file)
    res = client.get("/api/v1/public/config")
    assert res.status_code == 200, res.text
    ann = res.json()["announcement"]
    assert ann == {
        "enabled": True,
        "text": {
            "en": "Welcome to ZENOVA",
            "am": "እንኳን ደህና መጡ",
            "om": "Baga nagaan dhuftan",
            "ti": "እንቋዕ ደሓን መጻእኩም",
        },
    }
    assert "url" not in ann and "html" not in ann

    long_text = "A" * 400
    cfg_file.write_text(
        json.dumps({"announcement": {"enabled": "yes", "text": {"en": long_text}}}),
        encoding="utf-8",
    )
    ann = client.get("/api/v1/public/config").json()["announcement"]
    assert ann["enabled"] is False  # only a real boolean true turns it on
    assert len(ann["text"]["en"]) == 280

    cfg_file.write_text("{not json", encoding="utf-8")
    ann = client.get("/api/v1/public/config").json()["announcement"]
    assert ann == {"enabled": False, "text": {"en": "", "am": "", "om": "", "ti": ""}}


def test_writing_partners_json_preserves_null_description_and_tagline(env):
    """Explicit null optional text fields stay `null` in partners.json while staying omitted on the public feed."""
    client, file, _holder, _db = env

    created = client.post(
        "/api/v1/partners",
        json={"name": "Null Desc Partner", "tagline": "Tag", "description": None, "sort_order": 0},
    )
    assert created.status_code == 201, created.text
    stored = json.loads(file.read_text(encoding="utf-8"))
    saved = next(p for p in stored["partners"] if p["name"] == "Null Desc Partner")
    assert "description" in saved and saved["description"] is None

    # PUT (e.g. toggling show_to_students) keeps description: null on existing entries.
    replaced = client.put(
        "/api/v1/partners",
        json={
            "partners": [
                {"name": "Null Desc Partner", "tagline": None, "description": None, "sort_order": 0},
            ],
            "show_to_students": True,
        },
    )
    assert replaced.status_code == 200, replaced.text
    stored = json.loads(file.read_text(encoding="utf-8"))
    assert len(stored["partners"]) == 1
    assert "description" in stored["partners"][0] and stored["partners"][0]["description"] is None
    assert "tagline" in stored["partners"][0] and stored["partners"][0]["tagline"] is None

    # PATCH setting description then clearing it to null preserves description: null.
    client.patch("/api/v1/partners/0", json={"description": "Temporary"})
    cleared = client.patch("/api/v1/partners/0", json={"description": None})
    assert cleared.status_code == 200, cleared.text
    stored = json.loads(file.read_text(encoding="utf-8"))
    assert "description" in stored["partners"][0] and stored["partners"][0]["description"] is None

    # Public feed still omits null optional fields.
    public = client.get("/api/v1/public/partners").json()
    assert public["partners"] == [{"name": "Null Desc Partner", "sort_order": 0}]
