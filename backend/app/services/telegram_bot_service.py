import hashlib
import hmac
import json
import logging
import secrets

import httpx
from sqlalchemy.orm import Session
from app.core.redis_client import get_redis
from app.models.parent import Parent
from app.config import settings
from app.core.exceptions import BadRequestException, NotFoundException
from app.models.notification_preference import NotificationPreference
from app.models.telegram_bot import SchoolTelegramBot
from app.utils.circuit_breaker import CircuitBreaker

logger = logging.getLogger(__name__)


TELEGRAM_API = "https://api.telegram.org/bot"
_telegram_breaker = CircuitBreaker("telegram", failure_threshold=5, recovery_timeout=60)

# One-click parent linking: a single-use token bound to a parent account.
LINK_TOKEN_TTL_SECONDS = 15 * 60
LINK_KEY_PREFIX = "tg_link:"


def webhook_secret(school_id: str, bot_token: str) -> str:
    """Telegram `secret_token` for a school's webhook.

    Derived from the server secret, so nothing extra is stored. Telegram echoes
    it back in the X-Telegram-Bot-Api-Secret-Token header on every update.
    Hex output satisfies Telegram's allowed characters (A-Z a-z 0-9 _ -).
    """
    msg = f"tg-webhook:{school_id}:{bot_token}".encode()
    return hmac.new(settings.secret_key.encode(), msg, hashlib.sha256).hexdigest()


async def _telegram_api(method: str, token: str, payload: dict | None = None) -> dict:
    url = f"{TELEGRAM_API}{token}/{method}"

    async def _do_call():
        async with httpx.AsyncClient() as client:
            r = await client.post(url, json=payload or {}, timeout=10)
        if r.status_code != 200:
            raise BadRequestException(f"Telegram API error: {r.text}")
        data = r.json()
        if not data.get("ok"):
            raise BadRequestException(f"Telegram API error: {data.get('description', 'unknown')}")
        return data["result"]

    return await _telegram_breaker.call_async(_do_call)


async def connect_bot(db: Session, school_id: str, bot_token: str) -> SchoolTelegramBot:
    # school_id is unique, so a disconnected (inactive) row is reused, not duplicated.
    existing = db.query(SchoolTelegramBot).filter(SchoolTelegramBot.school_id == school_id).first()
    if existing and existing.is_active:
        raise BadRequestException("School already has a Telegram bot configured. Disconnect first.")

    bot_info = await _telegram_api("getMe", bot_token)
    bot_username = bot_info.get("username")
    bot_name = bot_info.get("first_name", "")

    base = settings.telegram_webhook_base_url or "http://localhost:8000"
    secret_token = webhook_secret(school_id, bot_token)
    webhook_url = f"{base}/api/v1/telegram/webhook/{school_id}"

    await _telegram_api("setWebhook", bot_token, {
        "url": webhook_url,
        "secret_token": secret_token,
        "allowed_updates": ["message"],
    })

    if existing:
        existing.bot_token = bot_token
        existing.bot_username = bot_username
        existing.bot_name = bot_name
        existing.webhook_url = webhook_url
        existing.is_active = True
        bot = existing
    else:
        bot = SchoolTelegramBot(
            school_id=school_id,
            bot_token=bot_token,
            bot_username=bot_username,
            bot_name=bot_name,
            webhook_url=webhook_url,
        )
        db.add(bot)
    db.commit()
    db.refresh(bot)
    return bot


async def disconnect_bot(db: Session, school_id: str):
    bot = db.query(SchoolTelegramBot).filter(
        SchoolTelegramBot.school_id == school_id,
        SchoolTelegramBot.is_active == True,
    ).first()
    if not bot:
        raise NotFoundException("No active Telegram bot found")
    try:
        await _telegram_api("deleteWebhook", bot.bot_token)
    except Exception:
        logger.warning("Failed to delete Telegram webhook for school", exc_info=True)
    bot.is_active = False
    db.commit()
    return {"message": "Bot disconnected"}


async def get_bot_status(db: Session, school_id: str) -> SchoolTelegramBot | None:
    return db.query(SchoolTelegramBot).filter(
        SchoolTelegramBot.school_id == school_id,
        SchoolTelegramBot.is_active == True,
    ).first()


def create_link_url(db: Session, user) -> str:
    """Return a one-time https://t.me/<bot>?start=<token> URL for this parent.

    The parent must be logged in (the caller passes the authenticated user), must
    have a Parent record in the same school, and the school must have an active bot.
    """
    bot = db.query(SchoolTelegramBot).filter(
        SchoolTelegramBot.school_id == user.school_id,
        SchoolTelegramBot.is_active == True,
    ).first()
    if not bot or not bot.bot_username:
        raise BadRequestException("Your school has not connected a Telegram bot yet.")

    parent = db.query(Parent).filter(
        Parent.user_id == user.id,
        Parent.school_id == user.school_id,
        Parent.deleted_at.is_(None),
    ).first()
    if not parent:
        raise NotFoundException("No parent account is linked to this user.")

    r = get_redis()
    if r is None:
        raise BadRequestException("Telegram linking is temporarily unavailable. Please try again later.")

    token = secrets.token_urlsafe(24)  # 32 chars, within Telegram's deep-link limits
    r.setex(
        LINK_KEY_PREFIX + token,
        LINK_TOKEN_TTL_SECONDS,
        json.dumps({"user_id": user.id, "school_id": user.school_id}),
    )
    return f"https://t.me/{bot.bot_username}?start={token}"


def _redeem_link_token(db: Session, school_id: str, token: str, chat_id: str) -> str | None:
    """Consume a link token and store the chat. Returns an error message, or None on success.

    Token is deleted on first read (atomic MULTI), so it is one-time even if the
    school check below fails.
    """
    r = get_redis()
    if r is None:
        return "Telegram linking is temporarily unavailable. Please try again later."

    pipe = r.pipeline()
    pipe.get(LINK_KEY_PREFIX + token)
    pipe.delete(LINK_KEY_PREFIX + token)
    raw, _ = pipe.execute()
    if not raw:
        return "This link has expired or was already used. Open Connect Telegram in the parent portal again."

    data = json.loads(raw)
    if data.get("school_id") != school_id:
        return "This link does not belong to this school's bot."

    parent = db.query(Parent).filter(
        Parent.user_id == data.get("user_id"),
        Parent.school_id == school_id,
        Parent.deleted_at.is_(None),
    ).first()
    if not parent:
        return "This account is not a parent account for this school."

    pref = db.query(NotificationPreference).filter(
        NotificationPreference.user_id == parent.user_id
    ).first()
    if not pref:
        pref = NotificationPreference(user_id=parent.user_id, school_id=school_id,
                                      telegram_on=True, telegram_chat_id=chat_id)
        db.add(pref)
    else:
        pref.school_id = school_id
        pref.telegram_on = True
        pref.telegram_chat_id = chat_id
    db.commit()
    return None


async def handle_webhook(db: Session, school_id: str, payload: dict):
    msg = payload.get("message", {})
    if not msg:
        return

    chat_id = str(msg.get("chat", {}).get("id"))
    text = (msg.get("text") or "").strip()

    bot = db.query(SchoolTelegramBot).filter(
        SchoolTelegramBot.school_id == school_id,
        SchoolTelegramBot.is_active == True,
    ).first()
    if not bot:
        return

    async def reply(body: str):
        # The link is already saved before we reply, so a failed reply must not
        # turn the webhook into an error (Telegram would retry the same update).
        try:
            await _telegram_api("sendMessage", bot.bot_token, {"chat_id": chat_id, "text": body})
        except Exception:
            logger.warning("Telegram reply failed", exc_info=True)

    if text.startswith("/start"):
        parts = text.split(maxsplit=1)
        token = parts[1].strip() if len(parts) > 1 else ""
        if not token:
            await reply(
                "Welcome! To receive attendance alerts, open the Connect Telegram button "
                "in your school's parent portal. It links this chat for you automatically."
            )
            return
        error = _redeem_link_token(db, school_id, token, chat_id)
        if error:
            await reply(f"❌ {error}")
        else:
            await reply("✅ Connected! You will now receive attendance alerts for your children here.")
    elif text.startswith("/link"):
        # Passwords are never accepted in chat.
        await reply(
            "For your security, never send passwords in this chat. "
            "Open the Connect Telegram button in your school's parent portal instead."
        )
    else:
        await reply("Open the Connect Telegram button in your school's parent portal to link your account.")


async def send_telegram_message(bot_token: str, chat_id: str, text: str):
    await _telegram_api("sendMessage", bot_token, {
        "chat_id": chat_id,
        "text": text,
    })
