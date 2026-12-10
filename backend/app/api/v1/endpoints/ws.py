from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.core.auth_deps import _is_token_blacklisted
from app.core.permissions import Permission, has_permission
from app.core.security import decode_access_token
from app.database import SessionLocal
from app.services.auth_service import get_user_by_id
from app.services.notification_manager import notification_manager
from app.services.scan_event_manager import scan_event_manager

router = APIRouter()


@router.websocket("/ws/notifications")
async def ws_notifications(websocket: WebSocket, token: str | None = Query(default=None)):
    # Keep the session open for the whole handshake: permission checks and
    # connection bookkeeping read lazy attributes (user.id / user.role) of the
    # returned ORM instance. Closing early detaches it (DetachedInstanceError).
    db = SessionLocal()
    try:
        payload, user = _resolve_active_user(websocket, token, db)
        if payload is None or user is None:
            await websocket.close(code=4001)
            return
        await notification_manager.connect(user.id, websocket)
        try:
            while True:
                await websocket.receive_text()
        except WebSocketDisconnect:
            notification_manager.disconnect(user.id, websocket)
        except Exception:
            notification_manager.disconnect(user.id, websocket)
    finally:
        db.close()


@router.websocket("/ws/nfc-scans")
async def ws_nfc_scans(websocket: WebSocket, token: str | None = Query(default=None)):
    db = SessionLocal()
    try:
        payload, user = _resolve_active_user(websocket, token, db)
        # NFC scan events reveal student/staff check-in activity in real time —
        # only staff who mark attendance or manage students (or superuser), or
        # corporate platform admins (own NAV exposes the Scan Monitor), may
        # subscribe. 4403 is a forbidden close code (4000-4999 are application codes).
        if payload is None or user is None or (
            not has_permission(user, Permission.ATTENDANCE_MARK)
            and not has_permission(user, Permission.STUDENT_CREATE)
            and not has_permission(user, Permission.CORPORATE_EMPLOYEE_VIEW)
        ):
            await websocket.close(code=4403)
            return
        await scan_event_manager.connect("nfc-scans", websocket)
        try:
            while True:
                await websocket.receive_text()
        except WebSocketDisconnect:
            scan_event_manager.disconnect("nfc-scans", websocket)
        except Exception:
            scan_event_manager.disconnect("nfc-scans", websocket)
    finally:
        db.close()


def _resolve_ws_user(websocket: WebSocket, token: str | None):
    raw = token or websocket.cookies.get("access_token")
    if not raw:
        return None
    return decode_access_token(raw)


def _resolve_active_user(websocket: WebSocket, token: str | None, db):
    """Resolve a valid, non-revoked token whose user still exists and is active.

    Returns ``(payload, user)`` — either may be ``None``. ``user`` is attached
    to the caller-provided ``db`` session, which must stay open until the
    caller is done with lazy attributes; the handlers above close it in a
    ``finally``. In addition to the signature check performed by
    ``decode_access_token``, this verifies the jti is not blacklisted and the
    account has not been disabled since the token was issued, so logged-out /
    disabled users cannot keep a live WebSocket open.
    """
    payload = _resolve_ws_user(websocket, token)
    if payload is None or payload.get("type") != "access" or not payload.get("sub"):
        return None, None
    if _is_token_blacklisted(payload.get("jti", "")):
        return None, None
    user = get_user_by_id(db, payload.get("sub"))
    if user is None or not user.is_active:
        return None, None
    return payload, user
