"""Health flip alerts — notify super-admins (in-app + WebSocket) whenever
GET /platform/health flips to critical.

Flip semantics: a transition into ``critical`` from any other status (or from
no known prior status) fires once; the state is re-armed when health recovers
to ``ok``/``degraded``. Last-known status is kept in Redis (7-day TTL, survives
backend restarts) with an in-process fallback when Redis is unavailable.

WebSocket pushes are scheduled from sync endpoints (which run in threadpool
threads with no event loop) back onto the main uvicorn loop captured at app
startup — ``set_main_loop`` is called from ``main.startup``. Notifications are
ALSO persisted as ``Notification`` rows so they appear in the bell even when no
super-admin has a live WebSocket open.
"""
import asyncio
import logging

from app.models.communication import Notification

logger = logging.getLogger(__name__)

from app.services.notification_manager import notification_manager

_HEALTH_STATE_KEY = "platform:health:status"
_STATE_TTL_SECONDS = 7 * 24 * 3600
_inproc_last_status: str | None = None
_main_loop: asyncio.AbstractEventLoop | None = None


def set_main_loop(loop: asyncio.AbstractEventLoop | None) -> None:
    """Capture the main (uvicorn) event loop — called from app startup."""
    global _main_loop
    _main_loop = loop


def _get_last_status() -> str | None:
    global _inproc_last_status
    from app.core import redis_client

    r = redis_client.get_redis()
    if r is not None:
        try:
            val = r.get(_HEALTH_STATE_KEY)
            if val:
                return val
        except Exception:
            logger.warning("Redis health-state read failed; using in-process state", exc_info=True)
    return _inproc_last_status


def _set_last_status(status: str) -> None:
    global _inproc_last_status
    _inproc_last_status = status
    from app.core import redis_client

    r = redis_client.get_redis()
    if r is not None:
        try:
            r.set(_HEALTH_STATE_KEY, status, ex=_STATE_TTL_SECONDS)
        except Exception:
            logger.warning("Redis health-state write failed; state kept in-process", exc_info=True)


def reset_health_alert_state() -> None:
    """Clear last-known status (test helper)."""
    global _inproc_last_status
    _inproc_last_status = None
    from app.core import redis_client

    r = redis_client.get_redis()
    if r is not None:
        try:
            r.delete(_HEALTH_STATE_KEY)
        except Exception:
            pass


def _super_admin_ids(db) -> list[str]:
    """Resolve recipients: superusers + users holding the SUPER_ADMIN role.

    Defensive: any query failure returns [] (logged) — the health endpoint must
    never fail because of notification resolution.
    """
    try:
        from sqlalchemy import or_

        from app.models.role import Role
        from app.models.user import User
        from app.models.user_role import UserRole

        role_ids = [r for (r,) in db.query(Role.id).filter(Role.name == "SUPER_ADMIN").all()]
        conditions = [User.is_superuser == True]  # noqa: E712
        if role_ids:
            conditions.append(User.role_id.in_(role_ids))
            conditions.append(
                User.id.in_(
                    db.query(UserRole.user_id).filter(
                        UserRole.role_id.in_(role_ids),
                        UserRole.deleted_at.is_(None),
                        UserRole.revoked_at.is_(None),
                    )
                )
            )
        ids = {u for (u,) in db.query(User.id).filter(User.is_active == True, or_(*conditions)).all()}  # noqa: E712
        return sorted(ids)
    except Exception:
        logger.warning("Could not resolve super-admin recipients for health alert", exc_info=True)
        return []


def _schedule_ws_push(user_id: str, payload: dict) -> None:
    """Schedule a WS push onto the captured main loop (safe from any thread)."""
    loop = _main_loop
    if loop is None or loop.is_closed():
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            loop = None
    if loop is None or loop.is_closed():
        logger.debug("No event loop — WS push skipped for %s (notification persisted)", user_id)
        return
    try:
        asyncio.run_coroutine_threadsafe(notification_manager.push(user_id, payload), loop)
    except Exception:
        logger.warning("WS push scheduling failed for %s", user_id, exc_info=True)


def notify_health_flip(db, status: str, critical_alerts: list[dict] | None = None) -> bool:
    """Detect a flip into ``critical`` and notify all super-admins.

    Returns True when notifications were sent (state is updated before pushing
    so concurrent polls cannot double-fire).
    """
    if not status:
        return False
    critical_alerts = critical_alerts or []
    last = _get_last_status()
    _set_last_status(status)
    if status != "critical" or last == "critical":
        return False

    user_ids = _super_admin_ids(db)
    if not user_ids:
        logger.warning("Health flipped to critical but no super-admin recipients resolved")
        return False

    summary = "; ".join(a.get("message", "") for a in critical_alerts if a.get("message")) or "System health is critical"
    title = "System health is CRITICAL"
    message = f"Platform health flipped to critical: {summary}. Check the System Health panel on the super-admin dashboard."

    sent = 0
    for uid in user_ids:
        try:
            n = Notification(user_id=uid, title=title, message=message, notification_type="system")
            db.add(n)
            db.commit()
            db.refresh(n)
        except Exception:
            try:
                db.rollback()
            except Exception:
                pass
            logger.warning("Failed to persist health alert notification for %s", uid, exc_info=True)
            continue
        sent += 1
        _schedule_ws_push(uid, {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "notification_type": n.notification_type,
            "is_read": n.is_read,
            "created_at": str(n.created_at),
        })
    if sent:
        logger.info("Health flip to critical: notified %d super-admin(s)", sent)
    return sent > 0
