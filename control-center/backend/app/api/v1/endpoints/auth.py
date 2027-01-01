import hmac
import threading
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.staff import StaffUser
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    MfaConfirmRequest,
    MfaVerifyRequest,
    TokenResponse,
)
from app.services import admin_auth
from app.services.audit import record_audit
from app.services.totp import verify_totp

router = APIRouter()
pwd_context = admin_auth.pwd_context
bearer_scheme = HTTPBearer(auto_error=False)

# ─── Login rate limiting (per-IP, in-memory; single-process CC) ──────────
# The Control Center is a small single-admin FastAPI app without Redis, so an
# in-memory window is sufficient and keeps deployment zero-config.
_LOGIN_MAX_ATTEMPTS = 10
_LOGIN_WINDOW_SECONDS = 300
_login_failures: dict[str, list[float]] = {}
_login_lock = threading.Lock()

TOKEN_SCOPE_FULL = "full"
TOKEN_SCOPE_PASSWORD_CHANGE = "password_change"
TOKEN_SCOPE_MFA_SETUP = "mfa_setup"
TOKEN_SCOPE_MFA_VERIFY = "mfa_verify"


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _check_rate_limit(ip: str) -> None:
    now = time.monotonic()
    with _login_lock:
        attempts = [t for t in _login_failures.get(ip, []) if now - t < _LOGIN_WINDOW_SECONDS]
        _login_failures[ip] = attempts
        if len(attempts) >= _LOGIN_MAX_ATTEMPTS:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed login attempts. Try again later.",
            )


def _record_login_failure(ip: str) -> None:
    now = time.monotonic()
    with _login_lock:
        attempts = [t for t in _login_failures.get(ip, []) if now - t < _LOGIN_WINDOW_SECONDS]
        attempts.append(now)
        _login_failures[ip] = attempts


def _clear_login_failures(ip: str) -> None:
    with _login_lock:
        _login_failures.pop(ip, None)


def _verify_env_credentials(email: str, password: str) -> bool:
    """Constant-time verification of the legacy environment admin credentials."""
    email_ok = hmac.compare_digest(email.encode(), (settings.super_admin_email or "").encode())

    password_hash = getattr(settings, "super_admin_password_hash", "") or ""
    if password_hash:
        try:
            password_ok = pwd_context.verify(password, password_hash)
        except Exception:
            # Malformed stored hash must never authenticate.
            password_ok = False
    else:
        password_ok = hmac.compare_digest(
            password.encode(), (settings.super_admin_password or "").encode()
        )
    return email_ok and password_ok


def create_access_token(data: dict, scope: str = TOKEN_SCOPE_FULL) -> str:
    to_encode = data.copy()
    to_encode["scope"] = scope
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.secret_key, algorithm=settings.jwt_algorithm)


def _decode_bearer(credentials: HTTPAuthorizationCredentials | None) -> dict:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Missing bearer token")
    try:
        payload = jwt.decode(credentials.credentials, settings.secret_key, algorithms=[settings.jwt_algorithm])
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    if payload.get("sub") != "admin":
        raise HTTPException(status_code=401, detail="Invalid token")
    return payload


def verify_token(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)) -> dict:
    """Admin-only auth dependency. Requires a full-scope `Authorization: Bearer <token>`."""
    payload = _decode_bearer(credentials)
    if payload.get("scope") != TOKEN_SCOPE_FULL:
        raise HTTPException(status_code=401, detail="This token cannot be used for that action")
    return payload


def require_owner(payload: dict = Depends(verify_token), db: Session = Depends(get_db)) -> dict:
    """Owner/admin team only: the main console API is closed to team portals.

    A team employee (finance, printing, ...) holds a valid session token but may
    only call its own `/api/v1/team/*` endpoints. The legacy environment admin
    (no StaffUser row) is the owner, so existing deployments keep working.
    """
    from app.core import team_permissions as _tp

    user = _staff_user(db, payload)
    if user is not None and not _tp.is_owner(user.team):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not allowed for your team — use your team portal",
        )
    return payload


def verify_setup_token(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)) -> dict:
    """Accepts full or setup-scope tokens (first-login flow endpoints)."""
    payload = _decode_bearer(credentials)
    if payload.get("scope") not in (
        TOKEN_SCOPE_FULL, TOKEN_SCOPE_PASSWORD_CHANGE, TOKEN_SCOPE_MFA_SETUP
    ):
        raise HTTPException(status_code=401, detail="This token cannot be used for that action")
    return payload


def verify_mfa_setup_token(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)) -> dict:
    payload = _decode_bearer(credentials)
    if payload.get("scope") not in (TOKEN_SCOPE_FULL, TOKEN_SCOPE_MFA_SETUP):
        raise HTTPException(status_code=401, detail="Complete the previous step first")
    return payload


def verify_mfa_verify_token(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)) -> dict:
    payload = _decode_bearer(credentials)
    if payload.get("scope") not in (TOKEN_SCOPE_FULL, TOKEN_SCOPE_MFA_VERIFY):
        raise HTTPException(status_code=401, detail="This token cannot be used for that action")
    return payload


def _staff_user(db: Session, payload: dict) -> StaffUser | None:
    user = None
    uid = payload.get("uid")
    if uid is not None:
        user = db.get(StaffUser, uid)
    if user is None:
        user = admin_auth.find_user(db, payload.get("email") or "")
    return user


def _full_token(user: StaffUser) -> str:
    return create_access_token({"sub": "admin", "email": user.email, "uid": user.id}, TOKEN_SCOPE_FULL)


def _full_response(user: StaffUser, **extra) -> TokenResponse:
    """Final session token response with the account's team and owner flag."""
    from app.core import team_permissions as _tp

    team = _tp.normalise_team(user.team)
    return TokenResponse(
        access_token=_full_token(user),
        team=team or "owner",
        is_owner=_tp.is_owner(team),
        **extra,
    )


def _setup_token(user: StaffUser, scope: str) -> str:
    return create_access_token({"sub": "admin", "email": user.email, "uid": user.id}, scope)


def _lock_if_needed(db: Session, user: StaffUser, ip: str) -> bool:
    just_locked = admin_auth.register_failed_attempt(
        user, settings.admin_lockout_attempts, settings.admin_lockout_minutes
    )
    if just_locked:
        record_audit(
            db, "auth.account_locked", "staff_user", user.id,
            detail=f"{user.email} locked after {user.failed_attempts} failed attempts",
            actor="system", ip=ip,
        )
    db.commit()
    return just_locked


def _check_account_lock(user: StaffUser) -> None:
    if admin_auth.is_locked(user):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Account locked after repeated failed attempts. Try again later or reset it from the server.",
        )
    if user.locked_until is not None:
        # Lock expired — clear the counter for a fresh start.
        admin_auth.clear_failures(user)


def _verify_second_factor(user: StaffUser, totp_code: str | None, recovery_code: str | None) -> bool:
    if recovery_code:
        return admin_auth.consume_recovery_code(user, recovery_code)
    if not totp_code:
        return False
    secret = admin_auth.decrypt_secret(user.totp_secret)
    if not secret:
        return False
    return verify_totp(secret, totp_code)


@router.post("/login", response_model=TokenResponse)
def login(req: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ip = _client_ip(request)
    _check_rate_limit(ip)

    # A DB super admin (created with the create-admin CLI) takes precedence and
    # enables the per-user flow: forced password change at first login, TOTP
    # enrollment, recovery codes and account lockout. With no DB admin the
    # legacy environment admin path stays active (rollout compatibility).
    db_admin = admin_auth.get_super_admin(db)
    if db_admin is None:
        if not _verify_env_credentials(req.email, req.password):
            _record_login_failure(ip)
            raise HTTPException(status_code=401, detail="Invalid credentials")
        totp_secret = settings.super_admin_totp_secret or ""
        if totp_secret and not verify_totp(totp_secret, req.totp_code or ""):
            _record_login_failure(ip)
            raise HTTPException(status_code=401, detail="Invalid authenticator code")
        _clear_login_failures(ip)
        token = create_access_token({"sub": "admin", "email": req.email})
        return TokenResponse(access_token=token)

    user = admin_auth.find_user(db, req.email)
    if user is None or not user.is_active or user.role != "super_admin":
        # Run a dummy bcrypt check so an unknown account costs the same as a
        # wrong password (small timing-attack reduction).
        admin_auth.verify_password(req.password, user.password_hash if user is not None else
                                   "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7Z0e5o5F1Wn6X8o4hJk2l9J3I4q5Q6e")
        _record_login_failure(ip)
        raise HTTPException(status_code=401, detail="Invalid credentials")

    _check_account_lock(user)
    if user.locked_until is not None:
        db.commit()

    if not admin_auth.verify_password(req.password, user.password_hash):
        _lock_if_needed(db, user, ip)
        _record_login_failure(ip)
        raise HTTPException(status_code=401, detail="Invalid credentials")

    # Team portal gate: an account may only sign in through its own team page.
    # The answer is identical to a wrong password so the page cannot be used to
    # discover which accounts exist.
    if req.team:
        from app.core import team_permissions as _tp
        if not _tp.is_owner(user.team) and _tp.normalise_team(user.team) != _tp.normalise_team(req.team):
            _lock_if_needed(db, user, ip)
            _record_login_failure(ip)
            raise HTTPException(status_code=401, detail="Invalid credentials")

    if user.must_change_password:
        admin_auth.clear_failures(user)
        db.commit()
        _clear_login_failures(ip)
        return TokenResponse(
            access_token=_setup_token(user, TOKEN_SCOPE_PASSWORD_CHANGE),
            must_change_password=True,
            next_step="change_password",
        )

    if not user.totp_enabled:
        admin_auth.clear_failures(user)
        db.commit()
        _clear_login_failures(ip)
        return TokenResponse(
            access_token=_setup_token(user, TOKEN_SCOPE_MFA_SETUP),
            mfa_setup_required=True,
            next_step="mfa_setup",
        )

    # MFA is enabled: password alone must never issue a token.
    if not req.totp_code and not req.recovery_code:
        _record_login_failure(ip)
        raise HTTPException(status_code=401, detail="Authenticator code required")

    if not _verify_second_factor(user, req.totp_code, req.recovery_code):
        _lock_if_needed(db, user, ip)
        _record_login_failure(ip)
        detail = "Invalid recovery code" if req.recovery_code else "Invalid authenticator code"
        raise HTTPException(status_code=401, detail=detail)

    admin_auth.clear_failures(user)
    user.last_login_at = admin_auth.utcnow()
    record_audit(
        db, "auth.login", "staff_user", user.id,
        detail="recovery code" if req.recovery_code else "authenticator code",
        actor=user.email, ip=ip,
    )
    db.commit()
    _clear_login_failures(ip)
    return _full_response(user)


@router.post("/change-password", response_model=TokenResponse)
def change_password(
    req: ChangePasswordRequest,
    request: Request,
    payload: dict = Depends(verify_setup_token),
    db: Session = Depends(get_db),
):
    user = _staff_user(db, payload)
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="Invalid token")
    ip = _client_ip(request)
    if not admin_auth.verify_password(req.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    problem = admin_auth.validate_new_password(req.new_password, user.email, req.current_password)
    if problem:
        raise HTTPException(status_code=400, detail=problem)

    user.password_hash = admin_auth.hash_password(req.new_password)
    user.must_change_password = False
    admin_auth.clear_failures(user)
    record_audit(db, "auth.password_changed", "staff_user", user.id,
                 detail=f"email={user.email}", actor=user.email, ip=ip)
    db.commit()

    if user.totp_enabled:
        return TokenResponse(
            access_token=_setup_token(user, TOKEN_SCOPE_MFA_VERIFY),
            next_step="mfa_verify",
        )
    return TokenResponse(
        access_token=_setup_token(user, TOKEN_SCOPE_MFA_SETUP),
        mfa_setup_required=True,
        next_step="mfa_setup",
    )


@router.post("/mfa/setup")
def mfa_setup(
    request: Request,
    payload: dict = Depends(verify_mfa_setup_token),
    db: Session = Depends(get_db),
):
    user = _staff_user(db, payload)
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="Invalid token")
    if user.totp_enabled:
        raise HTTPException(status_code=409, detail="MFA is already enabled for this account.")
    secret = admin_auth.get_or_create_pending_totp_secret(user)
    db.commit()
    uri = admin_auth.otpauth_uri(user.email, secret)
    record_audit(db, "auth.mfa_setup_started", "staff_user", user.id,
                 detail=f"email={user.email}", actor=user.email, ip=_client_ip(request))
    db.commit()
    return {
        "secret": secret,
        "otpauth_uri": uri,
        "qr_svg": admin_auth.totp_qr_svg(uri),
        "manual_entry": True,
        "digits": 6,
        "period": 30,
    }


@router.post("/mfa/confirm", response_model=TokenResponse)
def mfa_confirm(
    req: MfaConfirmRequest,
    request: Request,
    payload: dict = Depends(verify_mfa_setup_token),
    db: Session = Depends(get_db),
):
    user = _staff_user(db, payload)
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="Invalid token")
    if user.totp_enabled:
        raise HTTPException(status_code=409, detail="MFA is already enabled for this account.")
    ip = _client_ip(request)
    _check_account_lock(user)
    secret = admin_auth.decrypt_secret(user.totp_secret)
    if not secret:
        raise HTTPException(status_code=400, detail="Start MFA setup first.")
    if not verify_totp(secret, req.code or ""):
        _lock_if_needed(db, user, ip)
        raise HTTPException(status_code=400, detail="Invalid authenticator code. Check that your phone clock is correct.")

    codes = [admin_auth.generate_recovery_code() for _ in range(admin_auth.RECOVERY_CODE_COUNT)]
    user.totp_enabled = True
    user.recovery_codes = admin_auth.hash_recovery_codes(codes)
    admin_auth.clear_failures(user)
    user.last_login_at = admin_auth.utcnow()
    record_audit(db, "auth.mfa_enrolled", "staff_user", user.id,
                 detail=f"email={user.email}, recovery_codes={len(codes)}", actor=user.email, ip=ip)
    db.commit()
    return _full_response(user, recovery_codes=codes, next_step="done")


@router.post("/mfa/verify", response_model=TokenResponse)
def mfa_verify(
    req: MfaVerifyRequest,
    request: Request,
    payload: dict = Depends(verify_mfa_verify_token),
    db: Session = Depends(get_db),
):
    """Second factor step after a forced password change on an MFA-enabled account."""
    user = _staff_user(db, payload)
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="Invalid token")
    if not user.totp_enabled:
        raise HTTPException(status_code=400, detail="MFA is not enabled for this account.")
    ip = _client_ip(request)
    _check_account_lock(user)
    if not _verify_second_factor(user, req.totp_code, req.recovery_code):
        _lock_if_needed(db, user, ip)
        _record_login_failure(ip)
        detail = "Invalid recovery code" if req.recovery_code else "Invalid authenticator code"
        raise HTTPException(status_code=401, detail=detail)
    admin_auth.clear_failures(user)
    user.last_login_at = admin_auth.utcnow()
    record_audit(db, "auth.login", "staff_user", user.id,
                 detail="recovery code" if req.recovery_code else "authenticator code",
                 actor=user.email, ip=ip)
    db.commit()
    _clear_login_failures(ip)
    return _full_response(user)


@router.get("/me")
def me(payload: dict = Depends(verify_setup_token), db: Session = Depends(get_db)):
    user = _staff_user(db, payload)
    if user is None:
        return {
            "email": payload.get("email"),
            "mfa_enabled": bool(settings.super_admin_totp_secret),
            "must_change_password": False,
            "legacy_env_admin": True,
        }
    return {
        "email": user.email,
        "role": user.role,
        "mfa_enabled": user.totp_enabled,
        "must_change_password": user.must_change_password,
        "recovery_codes_remaining": len(admin_auth.load_recovery_hashes(user)),
        "legacy_env_admin": False,
    }


@router.post("/verify")
def verify(token_data: dict = Depends(verify_token)):
    return {"valid": True, "email": token_data.get("email")}
