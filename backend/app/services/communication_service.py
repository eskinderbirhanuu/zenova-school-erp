import logging
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.core.audit import log_audit
from app.core.exceptions import NotFoundException
from app.models.communication import Announcement, Message, Notification
from app.models.user import User

logger = logging.getLogger(__name__)


def create_announcement(db: Session, school_id: str, data, user_id: str):
    a = Announcement(title=data.title, message=data.message, target_roles=data.target_roles,
                     priority=data.priority, school_id=school_id, created_by=user_id)
    db.add(a)
    db.flush()
    log_audit(db, user_id, "ANNOUNCEMENT_CREATED", "announcement", a.id, f"'{data.title}'", school_id=school_id)
    db.commit()
    db.refresh(a)
    return a


def get_announcements(db: Session, school_id: str):
    return db.query(Announcement).filter(Announcement.school_id == school_id).order_by(Announcement.created_at.desc()).all()


def get_notifications(db: Session, user_id: str, unread_only: bool = False):
    q = db.query(Notification).filter(Notification.user_id == user_id)
    if unread_only:
        q = q.filter(Notification.is_read.is_(False))
    return q.order_by(Notification.created_at.desc()).limit(50).all()


def mark_notification_read(db: Session, notification_id: str, user_id: str):
    n = db.query(Notification).filter(Notification.id == notification_id, Notification.user_id == user_id).first()
    if not n:
        raise NotFoundException("Notification not found")
    n.is_read = True
    n.read_at = datetime.now(UTC)
    db.commit()
    return n


def mark_all_read(db: Session, user_id: str):
    db.query(Notification).filter(
        Notification.user_id == user_id, Notification.is_read.is_(False)
    ).update({"is_read": True, "read_at": datetime.now(UTC)})
    db.commit()


def send_notification(db: Session, user_id: str, title: str, message: str = None,
                      notification_type: str = None, reference_type: str = None, reference_id: str = None,
                      school_id: str = None):
    n = Notification(user_id=user_id, title=title, message=message,
                     notification_type=notification_type, reference_type=reference_type,
                     reference_id=reference_id, school_id=school_id)
    db.add(n)
    db.commit()
    db.refresh(n)
    try:
        import asyncio

        from app.services.notification_manager import notification_manager
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            try:
                loop = asyncio.get_event_loop()
            except RuntimeError:
                loop = None
        if loop is None:
            logger.debug("No event loop — skipping WS push for notification %s", n.id)
        else:
            loop.create_task(notification_manager.push(user_id, {
                "id": n.id, "title": n.title, "message": n.message,
                "notification_type": n.notification_type, "is_read": n.is_read,
                "user_id": n.user_id, "school_id": n.school_id,
                "reference_type": n.reference_type, "reference_id": n.reference_id,
                "created_at": str(n.created_at),
            }))
    except Exception:
        logger.warning("Real-time push failed for notification %s", n.id, exc_info=True)
    try:
        from app.services.fcm_relay import send_push
        send_push(db, n)
    except Exception:
        logger.warning("FCM relay failed for notification %s", n.id, exc_info=True)
    return n


def send_message(db: Session, sender_id: str, recipient_id: str, subject: str, message: str, school_id: str):
    m = Message(sender_id=sender_id, recipient_id=recipient_id, subject=subject,
                message=message, school_id=school_id)
    db.add(m)
    n = Notification(user_id=recipient_id, title=subject, message=message,
                     notification_type="message", reference_type="message", reference_id=m.id,
                     school_id=school_id)
    db.add(n)
    db.commit()
    db.refresh(m)
    return m


def get_messages(db: Session, user_id: str, include_sent: bool = False):
    q = db.query(Message).filter(
        (Message.recipient_id == user_id) | (Message.sender_id == user_id) if include_sent else (Message.recipient_id == user_id)
    )
    messages = q.order_by(Message.created_at.desc()).limit(50).all()
    sender_ids = {m.sender_id for m in messages}
    senders = {
        u.id: u.full_name for u in db.query(User).filter(User.id.in_(sender_ids)).all()
    } if sender_ids else {}
    return [
        {
            "id": m.id, "sender_id": m.sender_id, "recipient_id": m.recipient_id,
            "subject": m.subject, "message": m.message, "is_read": m.is_read,
            "read_at": m.read_at, "sender_name": senders.get(m.sender_id),
            "created_at": m.created_at,
        }
        for m in messages
    ]


def mark_message_read(db: Session, message_id: str, user_id: str):
    m = db.query(Message).filter(Message.id == message_id, Message.recipient_id == user_id).first()
    if not m:
        raise NotFoundException("Message not found")
    m.is_read = True
    from datetime import datetime
    m.read_at = datetime.now(UTC)
    db.commit()
    return m
