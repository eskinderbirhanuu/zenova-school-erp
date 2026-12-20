"""Feature Flag endpoint — single source of truth for enabled/disabled features."""
from fastapi import APIRouter

from app.config import settings

router = APIRouter(tags=["features"])


@router.get("/config/features")
def get_features():
    """Deployment flags combined with the licence's feature entitlements.

    A feature switched on globally is still reported off when the school's
    licence does not include it (e.g. base + QR plan without NFC or ID card),
    so the UI hides/disabled those entries instead of letting the user hit a
    403 from the API.
    """
    nfc = settings.feature_nfc
    qr = settings.feature_qr
    try:
        from app.services.license_crypto import get_cached_license_status

        status = get_cached_license_status()
        nfc = nfc and not status.get("restrict_nfc", False)
        qr = qr and not status.get("restrict_qr", False)
    except Exception:
        # Fail closed for licence-gated features if status cannot be read.
        pass
    return {
        "chapa": settings.feature_chapa,
        "push": settings.feature_push,
        "telebirr": settings.feature_telebirr,
        "nfc": nfc,
        "qr": qr,
        "library": settings.feature_library,
        "cafeteria": settings.feature_cafeteria,
        "ai": settings.feature_ai,
        "sms": settings.feature_sms,
    }
