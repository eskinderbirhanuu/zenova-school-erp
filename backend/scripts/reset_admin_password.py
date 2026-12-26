"""Break-glass school admin password reset — run on the server, over SSH.

There is no web path to this on purpose: it needs a shell on the school server.
It resets the credentials of an existing admin (or creates one when the school
has none), forces a password change at the next login, clears MFA so the owner
can enrol a new authenticator, writes an audit row and stores the one-time
password in an owner-only file (mode 600).

Usage (inside the backend container):

    python scripts/reset_admin_password.py --email admin@zenova.app
    python scripts/reset_admin_password.py --email admin@zenova.app --quiet \
        --output /data/OWNER_HANDOVER.txt
"""
from __future__ import annotations

import argparse
import os
import secrets
import sys
import uuid
from datetime import UTC, datetime

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.audit import log_audit  # noqa: E402
from app.core.security import get_password_hash  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models.role import Role  # noqa: E402
from app.models.school import School  # noqa: E402
from app.models.user import PasswordHistory, User  # noqa: E402

DEFAULT_OUTPUT = "/data/OWNER_HANDOVER.txt"


def _write_private(path: str, content: str) -> None:
    directory = os.path.dirname(os.path.abspath(path))
    os.makedirs(directory, exist_ok=True)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, content.encode("utf-8"))
    finally:
        os.close(fd)
    os.chmod(path, 0o600)


def _handover_text(email: str, password: str, action: str, url: str) -> str:
    lines = [
        "ZENOVA School ERP — one-time admin login",
        "========================================",
        f"Action:   {action}",
        f"URL:      {url}",
        f"Username: {email}",
        f"Password: {password}",
        f"Written:  {datetime.now(UTC).strftime('%Y-%m-%d %H:%M:%S UTC')}",
        "",
        "What to do:",
        "1. Open the URL in a browser.",
        "2. Log in with the username and password above.",
        "3. Set a new password when asked (this one works once).",
        "4. Enrol an authenticator app when asked.",
        "5. Delete this file afterwards:  rm -f <this file>",
        "",
        "Lost it again? On the server run the same command:",
        "  python scripts/reset_admin_password.py --email <username>",
    ]
    return "\n".join(lines) + "\n"


def reset_admin(email: str, role_name: str, password: str | None = None,
                create: bool = True) -> tuple[str, str, str]:
    """Reset (or create) an admin account. Returns (email, password, action)."""
    db = SessionLocal()
    try:
        email = email.strip().lower()
        user = db.query(User).filter(User.email == email).first()
        action = "reset"
        if user is None:
            if not create:
                raise SystemExit(f"No account with email {email}")
            school = db.query(School).filter(School.deleted_at.is_(None)).order_by(School.created_at.asc()).first()
            role = db.query(Role).filter(Role.name == role_name).first()
            if role is None:
                raise SystemExit(f"Role {role_name} not found — run the installer first")
            user = User(
                id=str(uuid.uuid4()),
                email=email,
                full_name=f"{role_name.replace('_', ' ').title()} Administrator",
                hashed_password=get_password_hash(password or secrets.token_urlsafe(12)),
                is_active=True,
                is_superuser=(role_name == "SUPER_ADMIN"),
                role_id=role.id,
                school_id=school.id if school else None,
            )
            db.add(user)
            action = "created"

        password = password or secrets.token_urlsafe(12)
        previous_hash = user.hashed_password
        user.hashed_password = get_password_hash(password)
        user.must_change_password = True
        user.mfa_enabled = False
        user.mfa_secret = None
        user.mfa_backup_codes = None
        user.is_active = True
        # A reset must also revoke the old password from the reuse history so the
        # new one cannot be "the old one again".
        db.add(PasswordHistory(user_id=user.id, hashed_password=previous_hash))
        log_audit(
            db,
            user_id="system",
            action="ADMIN_PASSWORD_RESET",
            table_name="users",
            record_id=user.id,
            description=f"Break-glass admin reset via server CLI ({action})",
            school_id=user.school_id,
        )
        db.commit()
        return user.email, password, action
    finally:
        db.close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Reset a school admin login from the server CLI")
    parser.add_argument("--email", required=True)
    parser.add_argument("--role", default="ADMIN", help="Role used when the account must be created")
    parser.add_argument("--url", default="https://localhost", help="URL to print on the handover file")
    parser.add_argument("--output", default=DEFAULT_OUTPUT)
    parser.add_argument("--quiet", action="store_true", help="Do not print the password to the terminal")
    parser.add_argument("--no-create", action="store_true", help="Fail instead of creating a missing account")
    args = parser.parse_args(argv)

    email, password, action = reset_admin(args.email, args.role, create=not args.no_create)
    _write_private(args.output, _handover_text(email, password, action, args.url))
    print(f"Admin {action}: {email}")
    print(f"One-time password file: {args.output} (mode 600)")
    if not args.quiet:
        print(f"Password: {password}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
