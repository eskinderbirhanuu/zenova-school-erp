"""Feature Flag endpoint — single source of truth for enabled/disabled features."""
from fastapi import APIRouter

from app.config import settings

router = APIRouter(tags=["features"])


@router.get("/config/features")
def get_features():
    return {
        "chapa": settings.feature_chapa,
        "push": settings.feature_push,
        "telebirr": settings.feature_telebirr,
        "nfc": settings.feature_nfc,
        "qr": settings.feature_qr,
        "library": settings.feature_library,
        "cafeteria": settings.feature_cafeteria,
        "ai": settings.feature_ai,
        "sms": settings.feature_sms,
    }
