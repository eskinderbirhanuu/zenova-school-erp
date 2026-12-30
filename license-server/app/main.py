"""ZENOVA License Server — Cloud License Management API

Manages school registration, license keys, subscriptions.
"""
import hashlib
import hmac
import json
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from starlette.middleware.base import BaseHTTPMiddleware
from fastapi import FastAPI, Depends, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1.endpoints import schools, licenses, auth, admin, monitoring
from app.core.config import settings
from app.database import engine, Base, get_db

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def _ensure_schema() -> None:
    """Idempotent SQLite migrations — `create_all` cannot ALTER existing tables.

    Covers upgrades of databases created before the ``school_code`` binding
    column existed on ``school_licenses``.
    """
    import sqlite3
    try:
        db_path = settings.database_url.replace("sqlite:///", "")
        if not db_path or db_path == ":memory:":
            return
        conn = sqlite3.connect(db_path)
        try:
            cols = {row[1] for row in conn.execute("PRAGMA table_info(school_licenses)")}
            if "school_code" not in cols:
                conn.execute("ALTER TABLE school_licenses ADD COLUMN school_code VARCHAR(255)")
                conn.commit()
                logger.info("Migrated school_licenses: added school_code column")
            if "school_name" not in cols:
                conn.execute("ALTER TABLE school_licenses ADD COLUMN school_name VARCHAR(255)")
                conn.commit()
                logger.info("Migrated school_licenses: added school_name column")
            if "plan" not in cols:
                conn.execute("ALTER TABLE school_licenses ADD COLUMN plan VARCHAR(50)")
                conn.commit()
                logger.info("Migrated school_licenses: added plan column")
            if "features" not in cols:
                conn.execute("ALTER TABLE school_licenses ADD COLUMN features TEXT")
                conn.commit()
                logger.info("Migrated school_licenses: added features column")
        finally:
            conn.close()
    except Exception as exc:  # pragma: no cover - defensive
        logger.warning("school_licenses schema check skipped: %s", exc)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        response.headers["Cache-Control"] = "no-store"
        return response


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Schema bootstrap at application lifespan startup (ZEN-031).

    Replaces the deprecated ``@app.on_event("startup")`` hook so the service
    keeps working under modern ASGI runtimes and gives uvicorn a real
    lifespan signal.
    """
    _ensure_schema()
    Base.metadata.create_all(bind=engine)
    yield
    # No shutdown work today (no background tasks, no pooled webhook workers).


_IS_PRODUCTION = os.getenv("ENVIRONMENT", "development").lower() in ("production", "prod")

app = FastAPI(
    title="ZENOVA License Server",
    version="1.0.0",
    description="Cloud license management for ZENOVA School ERP",
    lifespan=lifespan,
    docs_url=None if _IS_PRODUCTION else "/docs",
    redoc_url=None if _IS_PRODUCTION else "/redoc",
    openapi_url=None if _IS_PRODUCTION else "/openapi.json",
)

origins = settings.cors_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=("*" not in origins),
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SecurityHeadersMiddleware)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
    )


app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(licenses.router, prefix="/api/v1/license", tags=["license"])
app.include_router(schools.router, prefix="/api/v1/schools", tags=["schools"])
app.include_router(admin.router, prefix="/api/v1/admin", tags=["admin"])
app.include_router(monitoring.router, prefix="/api/v1/monitoring", tags=["monitoring"])


@app.get("/")
def root():
    return {
        "service": "ZENOVA License Server",
        "version": "1.0.0",
        "status": "operational",
    }


@app.get("/api/v1/license/ping")
def ping():
    """Used by local school servers to check connectivity."""
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}


HEARTBEAT_MAX_CLOCK_SKEW = timedelta(minutes=5)
HEARTBEAT_REPLAY_WINDOW = timedelta(minutes=10)
# A nonce must be remembered at least until its timestamp leaves the clock-skew window.
HEARTBEAT_V3_NONCE_TTL = HEARTBEAT_MAX_CLOCK_SKEW + HEARTBEAT_REPLAY_WINDOW
_NONCE_MIN_LENGTH = 8
_NONCE_MAX_LENGTH = 128
_V3_NONCE_MAX_ENTRIES = 4096
_v3_nonces: dict[str, datetime] = {}


def _v3_nonce_ok(nonce: str) -> bool:
    return _NONCE_MIN_LENGTH <= len(nonce) <= _NONCE_MAX_LENGTH and all(
        c.isascii() and (c.isalnum() or c in "-_") for c in nonce
    )


def _verify_heartbeat_v3(
    data: dict, request: Request, raw_body: bytes, signature: str
) -> tuple[bool, str]:
    """A-12 scheme sent by current school servers (v3).

    Headers: X-Heartbeat-Timestamp (unix seconds), X-Heartbeat-Nonce,
    X-HMAC-Signature = HMAC-SHA256(HEARTBEAT_SECRET,
    ``school_code.server_id.license_key.timestamp.nonce.sha256(raw_body)``).
    Rejects stale timestamps and replayed nonces inside the replay window.
    """
    ts_raw = request.headers.get("X-Heartbeat-Timestamp", "")
    nonce = request.headers.get("X-Heartbeat-Nonce", "")
    if not (ts_raw and nonce) or not _v3_nonce_ok(nonce):
        return False, "v3"
    try:
        ts_epoch = int(ts_raw)
    except ValueError:
        return False, "v3"
    now = datetime.now(timezone.utc)
    if abs(now.timestamp() - ts_epoch) > HEARTBEAT_MAX_CLOCK_SKEW.total_seconds():
        return False, "v3"
    school_code = str(data.get("school_code") or "")
    server_id = str(data.get("server_id") or "")
    license_key = str(data.get("license_key") or "")
    body_hash = hashlib.sha256(raw_body).hexdigest()
    message = f"{school_code}.{server_id}.{license_key}.{ts_raw}.{nonce}.{body_hash}"
    expected = hmac.new(
        settings.heartbeat_secret.encode(), message.encode(), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(expected, signature):
        return False, "v3"

    # Replay table: entries expire after HEARTBEAT_V3_NONCE_TTL and are pruned on
    # each verified request. Only a holder of HEARTBEAT_SECRET can add entries;
    # the hard cap keeps memory bounded even then (evict the entry nearest expiry).
    for key in [k for k, exp in _v3_nonces.items() if exp <= now]:
        _v3_nonces.pop(key, None)
    scope = f"{school_code}:{server_id}:{nonce}"
    if scope in _v3_nonces:
        logger.warning("Heartbeat refused: replayed nonce from %s", server_id)
        return False, "v3-replay"
    if len(_v3_nonces) >= _V3_NONCE_MAX_ENTRIES:
        oldest = min(_v3_nonces, key=_v3_nonces.get)
        _v3_nonces.pop(oldest, None)
        logger.warning("Heartbeat nonce table full; evicted one expired-first entry")
    _v3_nonces[scope] = now + HEARTBEAT_V3_NONCE_TTL
    return True, "v3"


def _verify_heartbeat_hmac(data: dict, request: Request, raw_body: bytes = b"") -> tuple[bool, str]:
    """Validate heartbeat authenticity. Returns (ok, mode).

    Current schemes:
      - v3 (A-12): X-Heartbeat-Timestamp + X-Heartbeat-Nonce + X-HMAC-Signature
        over ``school_code.server_id.license_key.ts.nonce.sha256(raw_body)``.
      - v2: X-Timestamp + X-HMAC-Signature over
        ``timestamp|server_id|canonical_json(body)`` with a replay window.
    Legacy fallback (deprecated): signature over ``school_code`` only.
    """
    provided = request.headers.get("X-HMAC-Signature", "")
    if not provided:
        return False, "missing"

    # v3 (A-12) when the sender supplies the nonce / unix timestamp headers.
    if request.headers.get("X-Heartbeat-Nonce") or request.headers.get("X-Heartbeat-Timestamp"):
        return _verify_heartbeat_v3(data, request, raw_body, provided)

    school_code = data.get("school_code", "")

    # Legacy scheme — deprecated, accepted for one release cycle.
    legacy_expected = hmac.new(
        settings.heartbeat_secret.encode(), school_code.encode(), hashlib.sha256
    ).hexdigest()
    if hmac.compare_digest(provided, legacy_expected):
        logger.warning(
            "Heartbeat uses LEGACY school_code-only HMAC (deprecated) — "
            "upgrade the school server to the timestamped scheme"
        )
        return True, "legacy"

    # Current scheme.
    server_id = str(data.get("server_id", ""))
    header_server_id = request.headers.get("X-Server-ID", "")
    ts_value = str(data.get("timestamp", ""))
    if not server_id or not ts_value:
        return False, "current"
    if header_server_id and header_server_id != server_id:
        return False, "current"
    try:
        ts = datetime.fromisoformat(ts_value)
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
    except (ValueError, TypeError):
        return False, "current"
    now = datetime.now(timezone.utc)
    if abs(now - ts) > HEARTBEAT_MAX_CLOCK_SKEW and (now - ts) > HEARTBEAT_REPLAY_WINDOW:
        return False, "current"
    body_json = json.dumps(data, sort_keys=True, separators=(",", ":"))
    message = f"{ts_value}|{server_id}|{body_json}".encode()
    expected = hmac.new(settings.heartbeat_secret.encode(), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(provided, expected), "current"


@app.post("/api/v1/heartbeat")
async def heartbeat(data: dict, request: Request, db=Depends(get_db)):
    """Receive heartbeat from school servers.

    Authenticated via X-HMAC-Signature: v3 (nonce + unix timestamp + body hash,
    current school servers), v2 (timestamp + server_id + canonical body) or the
    deprecated legacy school_code-only signature.
    """
    from app.models.models import HeartbeatEvent, School, SchoolLicense

    school_code = data.get("school_code", "")
    if not school_code:
        return JSONResponse(status_code=400, content={"detail": "school_code is required"})

    raw_body = await request.body()
    ok, mode = _verify_heartbeat_hmac(data, request, raw_body)
    if not ok:
        return JSONResponse(
            status_code=401,
            content={"detail": "Invalid HMAC signature"},
        )

    event = HeartbeatEvent(
        school_code=school_code,
        server_id=data.get("server_id", ""),
        version=data.get("version", ""),
        license_key=data.get("license_key", ""),
        reported_at=datetime.now(timezone.utc),
    )
    db.add(event)

    # Resolve the school: try direct School.id first, then via the license key.
    school = db.query(School).filter(School.id == school_code).first()
    if school is None:
        lic = (
            db.query(SchoolLicense)
            .filter(SchoolLicense.key == data.get("license_key", ""))
            .first()
        )
        if lic:
            school = db.query(School).filter(School.id == lic.school_id).first()
    if school is not None:
        school.last_sync_at = datetime.now(timezone.utc)

    db.commit()
    return {"status": "received", "timestamp": datetime.now(timezone.utc).isoformat()}
