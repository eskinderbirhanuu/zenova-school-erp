import asyncio
import logging

from sqlalchemy.orm import Session

from app.models.notification_preference import NotificationPreference
from app.models.parent import Parent
from app.models.parent_student_link import ParentStudentLink
from app.models.student import Student
from app.models.telegram_bot import SchoolTelegramBot
from app.models.user import User
from app.services.communication_service import send_notification as send_inapp
from app.services.email_service import send_absence_notification_email
from app.services.telegram_bot_service import send_telegram_message

logger = logging.getLogger(__name__)


def _deliver_telegram(bot_token: str, chat_id: str, text: str) -> None:
    """Send a Telegram message from sync attendance code, never raising.

    Attendance endpoints are sync and run in a worker thread with no asyncio
    loop, so the old create_task-only path silently dropped every message.
    With a running loop we schedule the send; without one we run it to
    completion. A Telegram outage is logged and must not fail attendance.
    """
    try:
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            loop = None
        if loop is not None:
            loop.create_task(send_telegram_message(bot_token, chat_id, text))
        else:
            asyncio.run(send_telegram_message(bot_token, chat_id, text))
    except Exception:
        logger.warning("Telegram absence notification failed", exc_info=True)


def notify_parents_of_absence(
    db: Session,
    student_id: str,
    date: str,
    school_id: str,
    school_name: str,
):
    student = db.query(Student).filter(
        Student.id == student_id,
        Student.school_id == school_id
    ).first()
    if not student:
        return

    class_name = ""
    if student.grade_id:
        from app.models.class_ import ClassGrade
        cls = db.query(ClassGrade).filter(
            ClassGrade.id == student.grade_id,
            ClassGrade.school_id == school_id
        ).first()
        if cls:
            class_name = cls.name

    links = db.query(ParentStudentLink).filter(
        ParentStudentLink.student_id == student_id,
        ParentStudentLink.school_id == school_id
    ).all()
    if not links:
        return

    bot = db.query(SchoolTelegramBot).filter(
        SchoolTelegramBot.school_id == school_id,
        SchoolTelegramBot.is_active == True,
    ).first()

    parent_ids = [link.parent_id for link in links]
    parents = {
        p.id: p for p in db.query(Parent).filter(
            Parent.id.in_(parent_ids), Parent.school_id == school_id
        ).all() if p.user_id
    }
    user_ids = [p.user_id for p in parents.values()]
    users = {
        u.id: u for u in db.query(User).filter(
            User.id.in_(user_ids), User.school_id == school_id
        ).all()
    }
    prefs = {
        p.user_id: p for p in db.query(NotificationPreference).filter(
            NotificationPreference.user_id.in_(user_ids),
            NotificationPreference.school_id == school_id
        ).all()
    }

    for link in links:
        parent = parents.get(link.parent_id)
        if not parent:
            continue
        user = users.get(parent.user_id)
        if not user:
            continue
        pref = prefs.get(user.id)

        send_inapp(
            db, user.id,
            title="Absence Notification",
            message=f"{student.first_name} {student.last_name} ({class_name}) was absent on {date}.",
            notification_type="attendance",
            reference_type="attendance",
            reference_id=student_id,
            school_id=school_id,
        )

        if pref and pref.email_on and user.email:
            send_absence_notification_email(
                to_email=user.email,
                student_name=f"{student.first_name} {student.last_name}",
                class_name=class_name,
                date=date,
                school_name=school_name,
            )

        if pref and pref.telegram_on and pref.telegram_chat_id and bot:
            _deliver_telegram(
                bot.bot_token,
                pref.telegram_chat_id,
                f"Absence Notification\n\n"
                f"{student.first_name} {student.last_name} ({class_name})\n"
                f"was marked absent on {date}.\n\n"
                f"Please contact the school if you have any questions.",
            )
