import json

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.permissions import Permission, require_permission
from app.database import get_db
from app.models.user import User
from app.schemas.notification import TelegramBotConnectRequest, TelegramBotResponse
from app.services import telegram_bot_service

router = APIRouter(tags=["telegram"])
ADMIN = [require_permission(Permission.SETTINGS_MANAGE, Permission.AUDIT_VIEW)]


@router.post("/telegram/bot/connect", response_model=TelegramBotResponse)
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


@router.delete("/telegram/bot/disconnect")
async def disconnect_telegram_bot(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.SETTINGS_MANAGE),
):
    return await telegram_bot_service.disconnect_bot(db, current_user.school_id)


@router.post("/telegram/webhook/{school_id}")
async def telegram_webhook(
    school_id: str,
    request: Request,
    x_telegram_bot_api_signature: str = Header("", alias="X-Telegram-Bot-Api-Signature"),
    db: Session = Depends(get_db),
):
    # Verify Telegram webhook signature using secret token (Telegram standard format)
    from app.services.telegram_bot_service import verify_telegram_webhook_signature
    bot = await telegram_bot_service.get_bot_status(db, school_id)
    if not bot or not bot.bot_token:
        raise HTTPException(404, detail="Bot not configured")
    if not bot.webhook_secret:
        raise HTTPException(500, detail="Webhook secret not configured")

    # Get raw body for signature verification
    payload_bytes = await request.body()
    if not verify_telegram_webhook_signature(payload_bytes, x_telegram_bot_api_signature, bot.webhook_secret):
        raise HTTPException(401, detail="Invalid webhook signature")

    # Parse JSON after verification
    payload = json.loads(payload_bytes.decode())

    await telegram_bot_service.handle_webhook(db, school_id, payload)
    return {"ok": True}
