"""Staff account operations shared by the auth endpoints and the admin CLI."""
import json
import secrets
import string
from datetime import datetime, timedelta, timezone

from passlib.context import CryptContext
from sqlalchemy.orm import Session

from app.models.staff import StaffUser
from app.services.secret_box import decrypt_secret, encrypt_secret

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

RECOVERY_CODE_COUNT = 10
MIN_PASSWORD_LENGTH = 12
# Characters chosen to avoid look-alikes when a person copies the one-time
# password from a terminal or a file.
_PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%+="
_RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_WEAK_PASSWORDS = {
    "password", "password123", "password1234", "changeme", "changeme123",
    "admin1234567", "qwertyuiop12", "letmein12345", "zenova123456",
}


def utcnow() -> datetime:
    """Naive UTC timestamp, matching the DateTime columns in this database."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    if not password_hash:
        return False
    try:
        return pwd_context.verify(password, password_hash)
    except Exception:
        return False


def generate_password(length: int = 20) -> str:
    """Random password with at least one upper, lower, digit and symbol."""
    while True:
        candidate = "".join(secrets.choice(_PASSWORD_ALPHABET) for _ in range(length))
        if (any(c.isupper() for c in candidate)
                and any(c.islower() for c in candidate)
                and any(c.isdigit() for c in candidate)
                and any(c in "!@#%+=" for c in candidate)):
            return candidate


def validate_new_password(new_password: str, email: str, current_password: str = "") -> str | None:
    """Return an error message when the password is not acceptable, else None."""
    if not isinstance(new_password, str) or len(new_password) < MIN_PASSWORD_LENGTH:
        return f"Password must be at least {MIN_PASSWORD_LENGTH} characters long."
    if len(new_password) > 128:
        return "Password must be at most 128 characters long."
    if current_password and new_password == current_password:
        return "The new password must be different from the current password."
    if new_password.lower() in _WEAK_PASSWORDS:
        return "That password is too common. Choose a different one."
    local = (email or "").split("@")[0].lower()
    if local and len(local) >= 4 and local in new_password.lower():
        return "The password must not contain the account name."
    classes = sum([
        any(c.islower() for c in new_password),
        any(c.isupper() for c in new_password),
        any(c.isdigit() for c in new_password),
        any(not c.isalnum() for c in new_password),
    ])
    if classes < 3:
        return "Use at least three of: lowercase letters, uppercase letters, digits, symbols."
    return None


def generate_recovery_code() -> str:
    raw = "".join(secrets.choice(_RECOVERY_ALPHABET) for _ in range(10))
    return f"{raw[:5]}-{raw[5:]}"


def hash_recovery_codes(codes: list[str]) -> str:
    return json.dumps([pwd_context.hash(c) for c in codes])


def load_recovery_hashes(user: StaffUser) -> list[str]:
    try:
        data = json.loads(user.recovery_codes or "[]")
        return [h for h in data if isinstance(h, str)]
    except (ValueError, TypeError):
        return []


def normalize_recovery_code(code: str) -> str:
    return (code or "").strip().upper().replace(" ", "")


def consume_recovery_code(user: StaffUser, code: str) -> bool:
    """Check a one-time recovery code and remove it on success."""
    candidate = normalize_recovery_code(code)
    if not candidate:
        return False
    hashes = load_recovery_hashes(user)
    for idx, hashed in enumerate(hashes):
        try:
            if pwd_context.verify(candidate, hashed):
                del hashes[idx]
                user.recovery_codes = json.dumps(hashes)
                return True
        except Exception:
            continue
    return False


def get_super_admin(db: Session) -> StaffUser | None:
    return (
        db.query(StaffUser)
        .filter(StaffUser.role == "super_admin")
        .order_by(StaffUser.id.asc())
        .first()
    )


def find_user(db: Session, email: str) -> StaffUser | None:
    if not email:
        return None
    from sqlalchemy import func

    return db.query(StaffUser).filter(func.lower(StaffUser.email) == email.strip().lower()).first()


def get_or_create_pending_totp_secret(user: StaffUser) -> str:
    """Decrypted pending/enabled TOTP secret; generate one when none exists."""
    existing = decrypt_secret(user.totp_secret)
    if existing:
        return existing
    import base64

    secret = base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")
    user.totp_secret = encrypt_secret(secret)
    return secret


def otpauth_uri(email: str, secret: str, issuer: str = "ZENOVA Control Center") -> str:
    from urllib.parse import quote, urlencode

    label = quote(f"{issuer}:{email}", safe="@:")
    query = urlencode({"secret": secret, "issuer": issuer, "algorithm": "SHA1", "digits": 6, "period": 30})
    return f"otpauth://totp/{label}?{query}"


def totp_qr_svg(uri: str) -> str:
    """Standalone SVG QR code for an otpauth URI ("" when the optional lib is absent).

    The browser shows it from an image/svg+xml data URL, which needs the SVG
    namespace on the root element; segno's svg_inline() may omit it, so add it
    when missing.
    """
    try:
        import segno

        svg = segno.make(uri, error="m").svg_inline(scale=6, border=3, dark="#0f172a", light="#ffffff")
        if "xmlns=" not in svg:
            svg = svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ', 1)
        return svg
    except Exception:
        return ""


def is_locked(user: StaffUser) -> bool:
    return bool(user.locked_until and user.locked_until > utcnow())


def register_failed_attempt(user: StaffUser, max_attempts: int, lock_minutes: int) -> bool:
    """Increment the failure counter. Returns True when the account just locked."""
    user.failed_attempts = (user.failed_attempts or 0) + 1
    if user.failed_attempts >= max_attempts:
        user.locked_until = utcnow() + timedelta(minutes=lock_minutes)
        return True
    return False


def clear_failures(user: StaffUser) -> None:
    user.failed_attempts = 0
    user.locked_until = None



PROFILE_TEXT_LIMIT = 120


def clean_profile_text(value: str | None, label: str) -> str:
    """Trim an employee profile field and refuse an over-long value."""
    text = (value or "").strip()
    if len(text) > PROFILE_TEXT_LIMIT:
        raise ValueError(f"{label} must be at most {PROFILE_TEXT_LIMIT} characters.")
    return text


def create_team_user(
    db: Session, email: str, team: str, full_name: str = "", title: str = ""
) -> tuple[StaffUser, str]:
    """Create a staff account for one team with a one-time password.

    Unlike bootstrap_admin this does not require an empty staff table: it is the
    owner screen's "add a team member" action. The account still must change the
    password at first login and enrol MFA like every other staff account.
    """
    from app.core import team_permissions as tp

    email = (email or "").strip().lower()
    if "@" not in email or len(email) < 5:
        raise ValueError("A valid email address is required.")
    normalised = tp.normalise_team(team)
    if normalised is not None and normalised not in tp.TEAMS:
        raise ValueError(f"Unknown team: {team}")
    clean_name = clean_profile_text(full_name, "Full name")
    clean_title = clean_profile_text(title, "Job title")
    if find_user(db, email) is not None:
        raise ValueError("A staff user with that email already exists.")

    password = generate_password()
    user = StaffUser(
        email=email,
        role="super_admin",
        team=normalised,
        full_name=clean_name,
        title=clean_title,
        password_hash=hash_password(password),
        must_change_password=True,
        totp_secret="",
        totp_enabled=False,
        recovery_codes="[]",
        failed_attempts=0,
        locked_until=None,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user, password

def bootstrap_admin(db: Session, email: str) -> tuple[StaffUser, str]:
    """Create the first super admin. Refuses when one already exists."""
    existing = get_super_admin(db)
    if existing is not None:
        raise ValueError(
            f"A super admin already exists ({existing.email}). "
            "Refusing to create a second one. Use reset-admin-password instead."
        )
    email = (email or "").strip().lower()
    if "@" not in email or len(email) < 5:
        raise ValueError("A valid admin email address is required.")
    if find_user(db, email) is not None:
        raise ValueError("A staff user with that email already exists.")
    password = generate_password()
    user = StaffUser(
        email=email,
        role="super_admin",
        password_hash=hash_password(password),
        must_change_password=True,
        totp_secret="",
        totp_enabled=False,
        recovery_codes="[]",
        failed_attempts=0,
        locked_until=None,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user, password


def reset_admin_password(db: Session, email: str) -> tuple[StaffUser, str]:
    user = find_user(db, email)
    if user is None:
        raise ValueError(f"No staff user found for {email!r}.")
    password = generate_password()
    user.password_hash = hash_password(password)
    user.must_change_password = True
    clear_failures(user)
    db.commit()
    db.refresh(user)
    return user, password


def reset_admin_mfa(db: Session, email: str) -> StaffUser:
    user = find_user(db, email)
    if user is None:
        raise ValueError(f"No staff user found for {email!r}.")
    user.totp_secret = ""
    user.totp_enabled = False
    user.recovery_codes = "[]"
    clear_failures(user)
    db.commit()
    db.refresh(user)
    return user
