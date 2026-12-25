"""Support-desk OR-permission gates + fleet alert recipients.

- Support ticket endpoints accept LICENSE_MANAGE **or** the dedicated
  SUPPORT_TICKET_VIEW / SUPPORT_TICKET_MANAGE permissions (SUPER_ADMIN path
  unchanged). ZENOVA_SUPPORT carries the support permissions.
- Backup-health fleet alerts reach superusers + ZENOVA_CORPORATE_ADMIN and
  ZENOVA_SUPPORT staff (transition logic itself is covered in
  test_fleet_telemetry.py).
"""
import os

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest

from app.core.permissions import (
    Permission,
    ROLE_PERMISSIONS,
    has_permission,
    require_permission,
)
from app.core.exceptions import ForbiddenException


class _FakeUser:
    def __init__(self, *, is_superuser=False, roles=None, is_view_only=False):
        self.is_superuser = is_superuser
        self.is_view_only = is_view_only
        self._roles = roles or []

    def get_role_names(self):
        if self.is_superuser:
            return ["SUPER_ADMIN"]
        return self._roles


def _gate(*perms):
    """Return the raw checker behind require_permission(...)'s Depends."""
    dep = require_permission(*perms)
    return getattr(dep, "dependency", dep)


class TestSupportTicketGates:
    def test_support_view_passes_for_zenova_support(self):
        gate = _gate(Permission.LICENSE_MANAGE, Permission.SUPPORT_TICKET_VIEW)
        u = _FakeUser(roles=["ZENOVA_SUPPORT"])
        assert gate(current_user=u) is u

    def test_support_view_passes_for_superuser(self):
        gate = _gate(Permission.LICENSE_MANAGE, Permission.SUPPORT_TICKET_VIEW)
        u = _FakeUser(is_superuser=True)
        assert gate(current_user=u) is u

    def test_support_view_blocked_for_card_officer(self):
        gate = _gate(Permission.LICENSE_MANAGE, Permission.SUPPORT_TICKET_VIEW)
        u = _FakeUser(roles=["ZENOVA_CARD_OFFICER"])
        with pytest.raises(ForbiddenException):
            gate(current_user=u)

    def test_support_manage_passes_for_zenova_support(self):
        gate = _gate(Permission.LICENSE_MANAGE, Permission.SUPPORT_TICKET_MANAGE)
        u = _FakeUser(roles=["ZENOVA_SUPPORT"])
        assert gate(current_user=u) is u

    def test_support_manage_blocked_for_card_officer(self):
        gate = _gate(Permission.LICENSE_MANAGE, Permission.SUPPORT_TICKET_MANAGE)
        u = _FakeUser(roles=["ZENOVA_CARD_OFFICER"])
        with pytest.raises(ForbiddenException):
            gate(current_user=u)

    def test_view_only_user_gets_read_support_access(self):
        gate = _gate(Permission.LICENSE_MANAGE, Permission.SUPPORT_TICKET_VIEW)
        u = _FakeUser(roles=[], is_view_only=True)  # read-only: .view allowed
        assert gate(current_user=u) is u


class TestZenovaSupportPermissions:
    def test_role_grants_support_perms(self):
        perms = ROLE_PERMISSIONS["ZENOVA_SUPPORT"]
        assert Permission.SUPPORT_TICKET_VIEW in perms
        assert Permission.SUPPORT_TICKET_MANAGE in perms
        assert Permission.AUDIT_VIEW in perms

    def test_has_permission_zenova_support(self):
        u = _FakeUser(roles=["ZENOVA_SUPPORT"])
        assert has_permission(u, Permission.SUPPORT_TICKET_VIEW) is True
        assert has_permission(u, Permission.AUDIT_VIEW) is True
        assert has_permission(u, Permission.CARD_PRINT) is False

    def test_permission_strings(self):
        assert Permission.SUPPORT_TICKET_VIEW == "support.ticket.view"
        assert Permission.SUPPORT_TICKET_MANAGE == "support.ticket.manage"
