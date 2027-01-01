"""Control Center management CLI — run inside the backend container.

Commands:
  create-admin --email EMAIL        Create the first super admin (refuses a second).
  reset-admin-password --email E    Generate a new one-time password for an admin.
  reset-mfa --email EMAIL           Break-glass: clear MFA + recovery codes.
  list-admins                       Show staff accounts (no secrets).
  status                            Show whether a DB super admin exists.

Passwords are generated randomly, written to an owner-only file (mode 600,
default path from --output or FIRST_LOGIN_FILE, else /run/zenova/FIRST_LOGIN.txt)
and printed once to the terminal. Use --quiet to write the file only (for
scripts and remote sessions; read the password from the file yourself).
"""
import argparse
import os
import sys
from datetime import datetime, timezone

DEFAULT_OUTPUT = "/run/zenova/FIRST_LOGIN.txt"


def _apply_owner(path: str, owner: str) -> None:
    """chown the password file when run as root in a container (e.g. 1000:1000)."""
    owner = (owner or os.environ.get("FIRST_LOGIN_OWNER", "")).strip()
    if not owner or not hasattr(os, "chown") or os.geteuid() != 0:
        return
    try:
        uid_s, _, gid_s = owner.partition(":")
        uid = int(uid_s)
        gid = int(gid_s) if gid_s else uid
        os.chown(path, uid, gid)
        os.chmod(path, 0o600)
    except (ValueError, OSError) as exc:
        print(f"WARNING: could not change owner of {path} to {owner}: {exc}", file=sys.stderr)


def _write_private_file(path: str, content: str, owner: str = "") -> None:
    directory = os.path.dirname(os.path.abspath(path))
    os.makedirs(directory, exist_ok=True)
    try:
        os.chmod(directory, 0o700)
    except OSError:
        pass
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, content.encode("utf-8"))
    finally:
        os.close(fd)
    os.chmod(path, 0o600)
    _apply_owner(path, owner)


def _first_login_text(email: str, password: str, action: str) -> str:
    url = os.environ.get("CC_PUBLIC_URL", "").strip()
    lines = [
        "ZENOVA Control Center — one-time login",
        "======================================",
        f"Action:   {action}",
    ]
    if url:
        lines.append(f"URL:      {url}")
    lines += [
        f"Username: {email}",
        f"Password: {password}",
        f"Written:  {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}",
        "",
        "What to do:",
        "1. Open the Control Center URL in a browser.",
        "2. Log in with the username and password above.",
        "3. Set a new password when asked (this one works once and must be changed).",
        "4. Scan the QR code with an authenticator app and enter the 6-digit code.",
        "5. Save the 10 recovery codes in a safe place. They are shown once.",
        "6. Delete this file after you log in:  rm -f <this file>",
        "",
        "Lost your phone or password? On the server run the CLI:",
        "  python -m app.cli reset-admin-password --email <username>",
        "  python -m app.cli reset-mfa --email <username>",
    ]
    return "\n".join(lines) + "\n"


def _output_path(args) -> str:
    return args.output or os.environ.get("FIRST_LOGIN_FILE") or DEFAULT_OUTPUT


def _session():
    # Import models so create_all registers every table, then init_db().
    import app.models  # noqa: F401
    from app.database import SessionLocal, init_db

    init_db()
    return SessionLocal()


def cmd_create_admin(args) -> int:
    from app.services import admin_auth

    db = _session()
    try:
        user, password = admin_auth.bootstrap_admin(db, args.email)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    path = _output_path(args)
    _write_private_file(path, _first_login_text(user.email, password, "super admin created"), args.owner)
    print(f"Created super admin: {user.email}")
    print(f"One-time password file: {path} (mode 600)")
    if args.quiet:
        print("Password not shown here (--quiet). Read it from the file.")
    else:
        print(f"One-time password: {password}")
        print("This password is shown once and must be changed at first login.")
    print("Next: open the Control Center, log in, change the password, enroll MFA.")
    return 0


def cmd_reset_password(args) -> int:
    from app.services import admin_auth

    db = _session()
    try:
        user, password = admin_auth.reset_admin_password(db, args.email)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    path = _output_path(args)
    _write_private_file(path, _first_login_text(user.email, password, "password reset"), args.owner)
    print(f"Password reset for: {user.email}")
    print(f"One-time password file: {path} (mode 600)")
    if args.quiet:
        print("Password not shown here (--quiet). Read it from the file.")
    else:
        print(f"One-time password: {password}")
    print("The user must change this password at the next login.")
    return 0


def cmd_reset_mfa(args) -> int:
    from app.services import admin_auth

    db = _session()
    try:
        user = admin_auth.reset_admin_mfa(db, args.email)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(f"MFA reset for: {user.email}")
    print("The old authenticator codes and recovery codes no longer work.")
    print("At the next login the user sets up an authenticator app again.")
    return 0


def cmd_list_admins(_args) -> int:
    from app.models.staff import StaffUser

    db = _session()
    try:
        users = db.query(StaffUser).order_by(StaffUser.id.asc()).all()
        if not users:
            print("No staff accounts in the database (environment admin path active).")
            return 0
        for u in users:
            state = "active" if u.is_active else "disabled"
            mfa = "mfa" if u.totp_enabled else "no-mfa"
            must = "must-change-password" if u.must_change_password else "password-set"
            locked = f" LOCKED-UNTIL {u.locked_until.isoformat()}Z" if u.locked_until else ""
            print(f"{u.id}\t{u.email}\t{u.role}\t{state}\t{mfa}\t{must}{locked}")
        return 0
    finally:
        db.close()


def cmd_status(_args) -> int:
    from app.services import admin_auth

    db = _session()
    try:
        admin = admin_auth.get_super_admin(db)
        if admin is None:
            print("No DB super admin. Bootstrap with: python -m app.cli create-admin --email <email>")
            return 2
        print(
            f"DB super admin: {admin.email} "
            f"(mfa={'on' if admin.totp_enabled else 'off'}, "
            f"must_change_password={admin.must_change_password})"
        )
        return 0
    finally:
        db.close()


def cmd_create_team_user(args) -> int:
    from app.services import admin_auth

    db = _session()
    try:
        user, password = admin_auth.create_team_user(
            db, args.email, args.team,
            full_name=getattr(args, "name", "") or "",
            title=getattr(args, "title", "") or "",
        )
    except ValueError as exc:
        db.close()
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    path = _output_path(args)
    _write_private_file(path, _first_login_text(user.email, password, f"team account created ({args.team})"), args.owner)
    print(f"Created {args.team} account: {user.email}")
    print(f"One-time password file: {path} (mode 600)")
    if args.quiet:
        print("Password not shown here (--quiet). Read it from the file.")
    else:
        print(f"One-time password: {password}")
    print("This password is shown once and must be changed at first login.")
    db.close()
    return 0


def cmd_set_team(args) -> int:
    from app.core import team_permissions as tp
    from app.services import admin_auth

    db = _session()
    try:
        user = admin_auth.find_user(db, args.email)
        if user is None:
            print(f"ERROR: no staff account with email {args.email}", file=sys.stderr)
            return 1
        team = tp.normalise_team(args.team)
        if team is not None and team not in tp.TEAMS:
            print(f"ERROR: unknown team {args.team} (valid: owner, {', '.join(sorted(tp.TEAMS))})", file=sys.stderr)
            return 1
        user.team = team
        db.commit()
    finally:
        db.close()
    print(f"{args.email} now belongs to team: {team or 'owner'}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli", description="ZENOVA Control Center admin CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("create-admin", help="Create the first super admin (one-time password)")
    p.add_argument("--email", required=True)
    p.add_argument("--output", default="")
    p.add_argument("--owner", default="", help="Make the password file owned by UID[:GID] (when run as root)")
    p.add_argument("--quiet", action="store_true", help="Do not print the password to the terminal")
    p.set_defaults(func=cmd_create_admin)

    p = sub.add_parser("reset-admin-password", help="Reset an admin password (one-time password)")
    p.add_argument("--email", required=True)
    p.add_argument("--output", default="")
    p.add_argument("--owner", default="", help="Make the password file owned by UID[:GID] (when run as root)")
    p.add_argument("--quiet", action="store_true", help="Do not print the password to the terminal")
    p.set_defaults(func=cmd_reset_password)

    p = sub.add_parser("reset-mfa", help="Break-glass: clear MFA and recovery codes for an admin")
    p.add_argument("--email", required=True)
    p.set_defaults(func=cmd_reset_mfa)

    p = sub.add_parser("create-team-user", help="Create a team account (one-time password)")
    p.add_argument("--email", required=True)
    p.add_argument("--team", required=True, help="finance|printing|support|operations|sales|developer|owner")
    p.add_argument("--name", default="", help="Employee full name (shown on the team dashboard)")
    p.add_argument("--title", default="", help="Employee job title")
    p.add_argument("--output", default="")
    p.add_argument("--owner", default="", help="Make the password file owned by UID[:GID] (when run as root)")
    p.add_argument("--quiet", action="store_true", help="Do not print the password to the terminal")
    p.set_defaults(func=cmd_create_team_user)

    p = sub.add_parser("set-team", help="Move a staff account into a team (owner = full access)")
    p.add_argument("--email", required=True)
    p.add_argument("--team", required=True, help="finance|printing|support|operations|sales|developer|owner")
    p.set_defaults(func=cmd_set_team)

    p = sub.add_parser("list-admins", help="List staff accounts")
    p.set_defaults(func=cmd_list_admins)

    p = sub.add_parser("status", help="Show bootstrap state")
    p.set_defaults(func=cmd_status)
    return parser


def main(argv=None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
