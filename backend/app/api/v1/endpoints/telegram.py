import hmac
import json

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.permissions import Permission, require_permission
from app.database import get_db
from app.models.user import User
from app.schemas.notification import TelegramBotConnectRequest, TelegramBotResponse
from app.services import telegram_bot_service
from app.models.notification_preference import NotificationPreference

router = APIRouter(tags=["telegram"])
# Only school administrators connect or disconnect the school's bot.
ADMIN = [require_permission(Permission.SETTINGS_MANAGE)]


@router.post("/telegram/bot/connect", response_model=TelegramBotResponse, dependencies=ADMIN)
async def connect_telegram_bot(
    data: TelegramBotConnectRequest,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.SETTINGS_MANAGE),
):
    bot = await telegram_bot_service.connect_bot(db, current_user.school_id, data.bot_token)
    return bot


@router.get("/telegram/bot/status", response_model=TelegramBotResponse | None, dependencies=ADMIN)
async def get_telegram_bot_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return await telegram_bot_service.get_bot_status(db, current_user.school_id)


@router.delete("/telegram/bot/disconnect", dependencies=ADMIN)
async def disconnect_telegram_bot(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.SETTINGS_MANAGE),
):
    return await telegram_bot_service.disconnect_bot(db, current_user.school_id)


@router.post("/telegram/link-token")
def create_telegram_link_token(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Parent presses Connect Telegram: returns a one-time deep link to the school bot."""
    return {"url": telegram_bot_service.create_link_url(db, current_user)}


@router.get("/telegram/link-status")
async def get_telegram_link_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    pref = db.query(NotificationPreference).filter(
        NotificationPreference.user_id == current_user.id
    ).first()
    bot = await telegram_bot_service.get_bot_status(db, current_user.school_id) if current_user.school_id else None
    return {
        "linked": bool(pref and pref.telegram_chat_id),
        "telegram_on": bool(pref and pref.telegram_on),
        "bot_available": bot is not None,
        "bot_username": bot.bot_username if bot else None,
    }


@router.post("/telegram/webhook/{school_id}")
async def telegram_webhook(
    school_id: str,
    payload: dict,
    x_telegram_bot_api_secret_token: str = Header("", alias="X-Telegram-Bot-Api-Secret-Token"),
    db: Session = Depends(get_db),
):
    # Telegram proves each update came from it by echoing the secret_token we set
    # in setWebhook. Compare in constant time.
    bot = await telegram_bot_service.get_bot_status(db, school_id)
    if not bot or not bot.bot_token:
        raise HTTPException(404, detail="Bot not configured")

    expected = telegram_bot_service.webhook_secret(school_id, bot.bot_token)
    if not hmac.compare_digest(expected, x_telegram_bot_api_secret_token):
        raise HTTPException(401, detail="Invalid webhook secret")

    await telegram_bot_service.handle_webhook(db, school_id, payload)
    return {"ok": True}
