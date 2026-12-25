"""One-click Telegram parent linking (deep link) + webhook secret + admin gate.

Covers docs/TELEGRAM_DEEP_LINK_LINKING.md. Telegram HTTP calls are mocked
(api.telegram.org is not reachable from CI); Redis is fakeredis.
"""
import asyncio
import os
from datetime import date
from unittest.mock import AsyncMock, patch

os.environ.setdefault("SECRET_KEY", "x" * 48)

import fakeredis
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.v1.endpoints import telegram as tg_endpoints
from app.core.exceptions import BadRequestException, ForbiddenException, NotFoundException
from app.core.permissions import require_permission, Permission
from app.database import Base
from app.models.notification_preference import NotificationPreference
from app.models.parent import Parent
from app.models.school import School
from app.models.telegram_bot import SchoolTelegramBot
from app.models.user import User
from app.services import telegram_bot_service as svc


BOT_TOKEN = "123456:TESTTOKEN"


@pytest.fixture
def db(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'tg.db'}")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()
    engine.dispose()


@pytest.fixture
def redis_fake():
    r = fakeredis.FakeRedis(decode_responses=True)
    with patch.object(svc, "get_redis", return_value=r):
        yield r


def _school(db, code):
    s = School(name=f"School {code}", code=code)
    db.add(s)
    db.flush()
    return s


def _parent_user(db, school, email="p@test.local"):
    u = User(email=email, full_name="Parent", hashed_password="x", school_id=school.id)
    db.add(u)
    db.flush()
    db.add(Parent(user_id=u.id, school_id=school.id, full_name="Parent", phone_1="0911000000"))
    db.commit()
    return u


def _bot(db, school, active=True):
    b = SchoolTelegramBot(school_id=school.id, bot_token=BOT_TOKEN, bot_username="omega_bot",
                          bot_name="Omega", is_active=active)
    db.add(b)
    db.commit()
    return b


def _update(chat_id, text):
    return {"message": {"chat": {"id": chat_id}, "text": text}}


def _sent_texts(send_mock):
    return [c.args[2]["text"] if len(c.args) > 2 else c.kwargs["payload"]["text"]
            for c in send_mock.await_args_list]


# ---------- webhook secret ----------

def test_webhook_secret_is_deterministic_and_scoped():
    a = svc.webhook_secret("school-a", BOT_TOKEN)
    assert a == svc.webhook_secret("school-a", BOT_TOKEN)
    assert a != svc.webhook_secret("school-b", BOT_TOKEN)
    assert a != svc.webhook_secret("school-a", "999:OTHER")
    assert len(a) == 64 and all(c in "0123456789abcdef" for c in a)


def test_webhook_rejects_missing_or_wrong_secret(db):
    school = _school(db, "S1")
    _bot(db, school)
    send = AsyncMock(return_value={})
    with patch.object(svc, "_telegram_api", send):
        with pytest.raises(Exception) as missing:
            asyncio.run(tg_endpoints.telegram_webhook(school.id, _update("1", "/start"), "", db))
        assert getattr(missing.value, "status_code", None) == 401
        with pytest.raises(Exception) as wrong:
            asyncio.run(tg_endpoints.telegram_webhook(school.id, _update("1", "/start"), "nope", db))
        assert getattr(wrong.value, "status_code", None) == 401
    assert send.await_count == 0


def test_webhook_accepts_correct_secret(db):
    school = _school(db, "S2")
    _bot(db, school)
    secret = svc.webhook_secret(school.id, BOT_TOKEN)
    send = AsyncMock(return_value={})
    with patch.object(svc, "_telegram_api", send):
        out = asyncio.run(tg_endpoints.telegram_webhook(school.id, _update("42", "/start"), secret, db))
    assert out == {"ok": True}
    assert send.await_count == 1  # welcome message


# ---------- link token creation ----------

def test_link_url_contains_one_time_token_bound_to_parent(db, redis_fake):
    school = _school(db, "S3")
    _bot(db, school)
    parent_user = _parent_user(db, school)
    url = svc.create_link_url(db, parent_user)
    assert url.startswith("https://t.me/omega_bot?start=")
    token = url.split("start=", 1)[1]
    assert len(token) >= 20
    stored = redis_fake.get(svc.LINK_KEY_PREFIX + token)
    assert stored and parent_user.id in stored and school.id in stored
    ttl = redis_fake.ttl(svc.LINK_KEY_PREFIX + token)
    assert 0 < ttl <= svc.LINK_TOKEN_TTL_SECONDS


def test_link_url_requires_active_bot(db, redis_fake):
    school = _school(db, "S4")
    parent_user = _parent_user(db, school)
    with pytest.raises(BadRequestException):
        svc.create_link_url(db, parent_user)
    _bot(db, school, active=False)
    with pytest.raises(BadRequestException):
        svc.create_link_url(db, parent_user)


def test_link_url_requires_parent_account(db, redis_fake):
    school = _school(db, "S5")
    _bot(db, school)
    staff = User(email="s@test.local", full_name="Staff", hashed_password="x", school_id=school.id)
    db.add(staff)
    db.commit()
    with pytest.raises(NotFoundException):
        svc.create_link_url(db, staff)


# ---------- full flow ----------

def test_start_with_token_links_chat_and_token_is_one_time(db, redis_fake):
    school = _school(db, "S6")
    _bot(db, school)
    parent_user = _parent_user(db, school)
    token = svc.create_link_url(db, parent_user).split("start=", 1)[1]

    send = AsyncMock(return_value={})
    with patch.object(svc, "_telegram_api", send):
        asyncio.run(svc.handle_webhook(db, school.id, _update("777", f"/start {token}")))
        pref = db.query(NotificationPreference).filter_by(user_id=parent_user.id).first()
        assert pref.telegram_on is True and pref.telegram_chat_id == "777"
        assert "Connected" in _sent_texts(send)[-1]

        # second use of the same token is rejected
        asyncio.run(svc.handle_webhook(db, school.id, _update("888", f"/start {token}")))
        assert "expired or was already used" in _sent_texts(send)[-1]
        db.refresh(pref)
        assert pref.telegram_chat_id == "777"  # unchanged


def test_unknown_token_rejected(db, redis_fake):
    school = _school(db, "S7")
    _bot(db, school)
    send = AsyncMock(return_value={})
    with patch.object(svc, "_telegram_api", send):
        asyncio.run(svc.handle_webhook(db, school.id, _update("5", "/start not-a-real-token")))
    assert "expired or was already used" in _sent_texts(send)[-1]
    assert db.query(NotificationPreference).count() == 0


def test_token_from_other_school_rejected_and_consumed(db, redis_fake):
    school_a = _school(db, "SA")
    school_b = _school(db, "SB")
    _bot(db, school_a)
    _bot(db, school_b)
    parent_user = _parent_user(db, school_a)
    token = svc.create_link_url(db, parent_user).split("start=", 1)[1]

    send = AsyncMock(return_value={})
    with patch.object(svc, "_telegram_api", send):
        asyncio.run(svc.handle_webhook(db, school_b.id, _update("9", f"/start {token}")))
    assert "does not belong to this school" in _sent_texts(send)[-1]
    assert db.query(NotificationPreference).count() == 0
    assert redis_fake.get(svc.LINK_KEY_PREFIX + token) is None  # still one-time


def test_password_in_chat_is_never_accepted(db, redis_fake):
    school = _school(db, "S8")
    _bot(db, school)
    parent_user = _parent_user(db, school)
    send = AsyncMock(return_value={})
    with patch.object(svc, "_telegram_api", send):
        asyncio.run(svc.handle_webhook(db, school.id, _update("11", "/link STU-1 mypassword")))
    assert "never send passwords" in _sent_texts(send)[-1]
    assert db.query(NotificationPreference).filter_by(user_id=parent_user.id).first() is None


# ---------- admin gate ----------

class _FakeUser:
    def __init__(self, *, is_superuser=False, roles=None):
        self.is_superuser = is_superuser
        self.is_view_only = False
        self._roles = roles or []

    def get_role_names(self):
        return ["SUPER_ADMIN"] if self.is_superuser else self._roles


def test_connect_and_disconnect_are_admin_only():
    gate = require_permission(Permission.SETTINGS_MANAGE)
    check = gate.dependency
    assert check(current_user=_FakeUser(roles=["ADMIN"])) is not None
    with pytest.raises(ForbiddenException):
        check(current_user=_FakeUser(roles=["PARENT"]))
    with pytest.raises(ForbiddenException):
        check(current_user=_FakeUser(roles=["ZENOVA_SUPPORT"]))
    # both admin-only routes actually carry the gate
    for route in tg_endpoints.router.routes:
        if getattr(route, "path", "") in ("/telegram/bot/connect", "/telegram/bot/disconnect"):
            assert route.dependencies, route.path


# ---------- connect / reconnect ----------

def test_reconnect_after_disconnect_reuses_row(db):
    school = _school(db, "SR")
    send = AsyncMock(return_value={"username": "omega_bot", "first_name": "Omega"})
    with patch.object(svc, "_telegram_api", send):
        asyncio.run(svc.connect_bot(db, school.id, BOT_TOKEN))
        asyncio.run(svc.disconnect_bot(db, school.id))
        bot = asyncio.run(svc.connect_bot(db, school.id, "555:NEWTOKEN"))
    assert db.query(SchoolTelegramBot).filter_by(school_id=school.id).count() == 1
    assert bot.is_active is True and bot.bot_token == "555:NEWTOKEN"


def test_connect_when_already_active_is_rejected(db):
    school = _school(db, "SX")
    _bot(db, school)
    with patch.object(svc, "_telegram_api", AsyncMock(return_value={"username": "x"})):
        with pytest.raises(BadRequestException):
            asyncio.run(svc.connect_bot(db, school.id, "777:OTHER"))


def test_connect_sends_secret_token_to_telegram(db):
    school = _school(db, "SS")
    send = AsyncMock(return_value={"username": "omega_bot", "first_name": "Omega"})
    with patch.object(svc, "_telegram_api", send):
        asyncio.run(svc.connect_bot(db, school.id, BOT_TOKEN))
    set_call = [c for c in send.await_args_list if c.args[0] == "setWebhook"][0]
    payload = set_call.args[2]
    assert payload["secret_token"] == svc.webhook_secret(school.id, BOT_TOKEN)
    assert payload["url"].endswith(f"/api/v1/telegram/webhook/{school.id}")


# ---------- transport ----------

def test_webhook_path_is_csrf_exempt_but_not_others():
    from app.core.constants import CSRF_EXEMPT_PREFIXES
    path = "/api/v1/telegram/webhook/some-school"
    assert any(path.startswith(p) for p in CSRF_EXEMPT_PREFIXES)
    # the parent/admin telegram endpoints still require CSRF
    for other in ("/api/v1/telegram/link-token", "/api/v1/telegram/bot/connect"):
        assert not any(other.startswith(p) for p in CSRF_EXEMPT_PREFIXES)


def test_failed_reply_does_not_fail_linking(db, redis_fake):
    school = _school(db, "SF")
    _bot(db, school)
    parent_user = _parent_user(db, school)
    token = svc.create_link_url(db, parent_user).split("start=", 1)[1]
    send = AsyncMock(side_effect=RuntimeError("telegram unreachable"))
    with patch.object(svc, "_telegram_api", send):
        asyncio.run(svc.handle_webhook(db, school.id, _update("31", f"/start {token}")))  # must not raise
    pref = db.query(NotificationPreference).filter_by(user_id=parent_user.id).first()
    assert pref is not None and pref.telegram_chat_id == "31" and pref.telegram_on is True
