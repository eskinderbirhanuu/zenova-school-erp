from datetime import UTC, datetime
from unittest.mock import MagicMock, patch

import pytest

from app.core.exceptions import NotFoundException
from app.services.communication_service import mark_notification_read, send_notification


def test_mark_notification_read_records_read_state_for_owned_notification():
    db = MagicMock()
    notification = MagicMock(is_read=False, read_at=None)
    db.query.return_value.filter.return_value.first.return_value = notification

    result = mark_notification_read(db, "notification-1", "user-1")

    assert result is notification
    assert notification.is_read is True
    assert isinstance(notification.read_at, datetime)
    assert notification.read_at.tzinfo == UTC
    db.commit.assert_called_once()


def test_mark_notification_read_rejects_another_users_notification():
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = None

    with pytest.raises(NotFoundException):
        mark_notification_read(db, "notification-1", "other-user")

    db.commit.assert_not_called()


def test_notification_websocket_payload_keeps_record_and_tenant_references():
    db = MagicMock()
    notification = MagicMock(
        id="notification-1",
        user_id="director-1",
        school_id="school-1",
        title="New Student",
        message="Abebe enrolled",
        notification_type="student_enrolled",
        reference_type="student",
        reference_id="student-uuid-1",
        is_read=False,
        created_at=datetime(2026, 11, 14, tzinfo=UTC),
    )

    class CapturingLoop:
        def create_task(self, coroutine):
            coroutine.close()

    with patch("app.services.communication_service.Notification", return_value=notification), \
         patch("asyncio.get_running_loop", return_value=CapturingLoop()), \
         patch("app.services.notification_manager.notification_manager.push") as push:
        send_notification(
            db, "director-1", "New Student", "Abebe enrolled",
            notification_type="student_enrolled",
            reference_type="student",
            reference_id="student-uuid-1",
            school_id="school-1",
        )

    payload = push.call_args.args[1]
    assert payload["user_id"] == "director-1"
    assert payload["school_id"] == "school-1"
    assert payload["reference_type"] == "student"
    assert payload["reference_id"] == "student-uuid-1"
