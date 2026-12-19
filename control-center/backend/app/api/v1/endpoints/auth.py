import hmac
import threading
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext

from app.config import settings
from app.schemas.auth import LoginRequest, TokenResponse
from app.services.totp import verify_totp

router = APIRouter()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)

# ─── Login rate limiting (per-IP, in-memory; single-process CC) ──────────
# The Control Center is a small single-admin FastAPI app without Redis, so an
# in-memory window is sufficient and keeps deployment zero-config.
_LOGIN_MAX_ATTEMPTS = 10
_LOGIN_WINDOW_SECONDS = 300
_login_failures: dict[str, list[float]] = {}
_login_lock = threading.Lock()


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


def _verify_credentials(email: str, password: str) -> bool:
    """Constant-time credential verification.

    Supports two password storage modes:
    - SUPER_ADMIN_PASSWORD_HASH (bcrypt) — recommended for production
    - SUPER_ADMIN_PASSWORD (plaintext) — legacy/dev, compared in constant time
    """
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


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.secret_key, algorithm=settings.jwt_algorithm)


def verify_token(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)) -> dict:
    """Admin-only auth dependency. Requires `Authorization: Bearer <token>`."""
    if credentials is None:
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = credentials.credentials
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])
        if payload.get("sub") != "admin":
            raise HTTPException(status_code=401, detail="Invalid token")
        return payload
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


@router.post("/login", response_model=TokenResponse)
def login(req: LoginRequest, request: Request):
    ip = _client_ip(request)
    _check_rate_limit(ip)
    if not _verify_credentials(req.email, req.password):
        _record_login_failure(ip)
        raise HTTPException(status_code=401, detail="Invalid credentials")
    # Second factor: when configured (always in production) the password alone
    # must never issue a token. A bad/missing code counts as a failed login.
    totp_secret = settings.super_admin_totp_secret or ""
    if totp_secret and not verify_totp(totp_secret, req.totp_code or ""):
        _record_login_failure(ip)
        raise HTTPException(status_code=401, detail="Invalid authenticator code")
    _clear_login_failures(ip)
    token = create_access_token({"sub": "admin", "email": req.email})
    return TokenResponse(access_token=token)


@router.post("/verify")
def verify(token_data: dict = Depends(verify_token)):
    return {"valid": True, "email": token_data.get("email")}
