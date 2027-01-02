import hmac
import os
import threading

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

from app.api.v1.endpoints.metrics import MetricsMiddleware
from app.api.v1.router import router as v1_router
from app.config import settings
from app.core.constants import CSRF_EXEMPT_PATHS, CSRF_EXEMPT_PREFIXES
from app.core.error_codes import ErrorCode
from app.core.exceptions import AppException
from app.core.logging_config import configure_logging
from app.core.rate_limit_middleware import RateLimitMiddleware
from app.core.request_id_middleware import RequestIDMiddleware, get_request_id
from app.core.request_logging_middleware import RequestLoggingMiddleware
from app.core.tenant import clear_tenant_context, set_tenant_context
from app.core.upload_limit_middleware import UploadLimitMiddleware
from app.database import SessionLocal

logger = configure_logging(settings.environment)

# SECURITY (A-15): API docs are served only when ENVIRONMENT is set explicitly to a
# development value. Unset used to mean "docs on".
_DOCS_ENABLED = settings.docs_enabled

app = FastAPI(
    title="ZENOVA ERP",
    version="1.0.0",
    docs_url="/docs" if _DOCS_ENABLED else None,
    redoc_url="/redoc" if _DOCS_ENABLED else None,
    # SECURITY (A-15): hiding /docs alone still left the full schema at /openapi.json.
    openapi_url="/openapi.json" if _DOCS_ENABLED else None,
)

ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
if os.getenv("ALLOWED_ORIGINS"):
    ALLOWED_ORIGINS.extend(os.getenv("ALLOWED_ORIGINS").split(","))
elif settings.allowed_origins:
    # Local/dev runs without a compose-provided env var: honor the .env-backed
    # Settings value so extra dev origins (e.g. http://localhost:51772) work.
    ALLOWED_ORIGINS.extend(
        o.strip() for o in settings.allowed_origins.split(",") if o.strip()
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    # Next.js dev server binds a random free port on every start (51772,
    # 52500, ...), so an explicit per-port allow-list keeps breaking. Allow any
    # localhost port in non-production; CSRF middleware still guards mutations.
    allow_origin_regex=(
        None if os.getenv("ENVIRONMENT") == "production"
        else r"^https?://(localhost|127\.0\.0\.1):\d+$"
    ),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    # X-Zenova-Client: the mobile app (incl. its web export) marks native requests so login
    # returns tokens in the body. X-Idempotency-Key: offline attendance batches replay with it.
    allow_headers=[
        "Authorization",
        "Content-Type",
        "X-Requested-With",
        "X-CSRF-Token",
        "X-Zenova-Build",
        "X-Zenova-Client",
        "X-Idempotency-Key",
    ],
    # Frontend reads X-Total-Count for real totals; without this it is invisible cross-origin.
    expose_headers=["X-Total-Count"],
)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        response: Response = await call_next(request)
        # SECURITY (A-16): headers on every response, not only /api/ and /docs. Every
        # response is set, including errors and redirects.
        path = request.url.path
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains; preload"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "accelerometer=(), camera=(), microphone=(), geolocation=()"
        # SECURITY (A-16): 'unsafe-eval' is allowed only on the docs pages, and only outside
        # production. JSON API responses never need it.
        docs_page = path.startswith("/docs") or path.startswith("/redoc")
        script_policy = "'self' 'unsafe-eval'" if (docs_page and not settings.is_production) else "'self'"
        origin = str(request.headers.get("origin", "")).rstrip("/")
        connect_src = "'self'"
        if origin and origin != "null":
            connect_src += f" {origin} http://localhost:8000"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            f"script-src {script_policy}; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: https:; "
            "font-src 'self' data:; "
            f"connect-src {connect_src}; "
            "frame-ancestors 'none';"
        )
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, private"
        response.headers["Pragma"] = "no-cache"
        return response


app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestIDMiddleware)
app.add_middleware(RateLimitMiddleware)
app.add_middleware(UploadLimitMiddleware)
app.add_middleware(MetricsMiddleware)
app.add_middleware(RequestLoggingMiddleware)


class CSRFMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return await call_next(request)
        if not request.url.path.startswith("/api/"):
            return await call_next(request)
        if request.url.path in CSRF_EXEMPT_PATHS:
            return await call_next(request)
        if any(request.url.path.startswith(p) for p in CSRF_EXEMPT_PREFIXES):
            return await call_next(request)
        csrf_cookie = request.cookies.get("csrf_token")
        csrf_header = request.headers.get("X-CSRF-Token")
        if not csrf_cookie or not csrf_header or not hmac.compare_digest(csrf_cookie, csrf_header):
            return JSONResponse(
                status_code=403,
                content={
                    "detail": "Invalid or missing CSRF token",
                    "code": ErrorCode.AUTH_CSRF_INVALID.value,
                    "request_id": get_request_id(),
                },
            )
        response = await call_next(request)
        return response


app.add_middleware(CSRFMiddleware)


class TenantMiddleware(BaseHTTPMiddleware):
    """Automatically set tenant context for authenticated requests.
    
    Extracts school_id from the authenticated user and sets it in the
    request-scoped context for downstream services to enforce row-level security.
    """
    async def dispatch(self, request: Request, call_next) -> Response:
        # Only set context for authenticated API requests
        if request.url.path.startswith("/api/") and not request.url.path.startswith("/api/v1/auth/"):
            try:
                token = request.cookies.get("access_token", "")
                if not token:
                    auth_header = request.headers.get("Authorization", "")
                    if auth_header.startswith("Bearer "):
                        token = auth_header[7:]

                if token:
                    from app.database import SessionLocal
                    from app.services.auth_service import decode_token, get_user_by_id

                    payload = decode_token(token)
                    if payload and payload.get("type") == "access":
                        user_id = payload.get("sub")
                        if user_id:
                            db = SessionLocal()
                            try:
                                user = get_user_by_id(db, user_id)
                                if user:
                                    set_tenant_context(
                                        school_id=getattr(user, 'school_id', None),
                                        user_id=user.id,
                                        superuser=user.is_superuser
                                    )
                            finally:
                                db.close()
            except Exception:
                # SECURITY (A-13): fail closed. With no tenant context, require_school_access
                # allows every school, so an authenticated request must not continue.
                logger.exception("Tenant context setup failed; refusing the request")
                return JSONResponse(
                    status_code=503,
                    content={
                        "detail": "Tenant context unavailable",
                        "code": ErrorCode.SERVICE_UNAVAILABLE.value,
                        "request_id": get_request_id(),
                    },
                )
        
        try:
            response = await call_next(request)
            return response
        finally:
            # Always clear context at end of request
            clear_tenant_context()


app.add_middleware(TenantMiddleware)

app.include_router(v1_router)


@app.exception_handler(AppException)
async def app_exception_handler(request: Request, exc: AppException):
    """Centralized handler for all application-level exceptions."""
    rid = get_request_id()
    logger.warning("AppException %s [%s]: %s", exc.status_code, exc.code, exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "detail": exc.detail,
            "code": exc.code.value if hasattr(exc.code, "value") else exc.code,
            "request_id": rid,
        },
    )


_HTTP_CODE_MAP: dict[int, ErrorCode] = {
    400: ErrorCode.REQ_BAD_REQUEST,
    401: ErrorCode.AUTH_INVALID_CREDENTIALS,
    403: ErrorCode.PERM_FORBIDDEN,
    404: ErrorCode.NOT_FOUND_GENERIC,
    409: ErrorCode.CONFLICT_GENERIC,
    422: ErrorCode.VALIDATION_GENERIC,
    429: ErrorCode.RATE_LIMIT_EXCEEDED,
    503: ErrorCode.SERVICE_UNAVAILABLE,
}


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    """Handler for plain HTTPException (not subclasses already caught above)."""
    rid = get_request_id()
    code = _HTTP_CODE_MAP.get(exc.status_code, ErrorCode.INTERNAL_SERVER_ERROR)
    logger.warning("HTTPException %s: %s", exc.status_code, exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail, "code": code.value, "request_id": rid},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Return a clean 422 response for request validation failures."""
    rid = get_request_id()
    errors = exc.errors()
    logger.warning("Validation error on %s %s: %s", request.method, request.url.path, errors)
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "detail": errors[0]["msg"] if errors else "Validation error",
            "code": ErrorCode.VALIDATION_GENERIC.value,
            "errors": errors,
            "request_id": rid,
        },
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Catch-all exception handler to prevent stack trace leaks.

    In non-development environments, returns a generic 500
    with a sanitized message and logs the full traceback server-side.
    """
    rid = get_request_id()

    # Always log the full exception
    logger.error("Unhandled exception: %s", exc, exc_info=True)

    # In dev/debug mode, allow the default behavior (shows stack trace)
    if settings.environment in ("development", "dev", "local"):
        raise exc

    # In all other environments, return a sanitized 500
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error", "code": ErrorCode.INTERNAL_SERVER_ERROR.value, "request_id": rid},
    )


@app.middleware("http")
async def watermark_middleware(request: Request, call_next):
    """Add forensic watermark to all API responses."""
    from app.services.watermark import encrypt_watermark, get_watermark

    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["X-Zenova-Instance"] = encrypt_watermark(get_watermark())
        response.headers["X-Zenova-Build"] = os.environ.get("BUILD_ID", "0")
        response.headers["Server"] = "ZENOVA-SECURE"
    return response


@app.on_event("startup")
def startup():
    try:
        db = SessionLocal()
        from app.services.currency_service import seed_currencies
        seed_currencies(db)
        db.commit()
    except Exception as exc:
        logger.warning("Currency seeding skipped: %s", exc)
    finally:
        db.close()
    for origin in ALLOWED_ORIGINS:
        if origin == "*":
            raise RuntimeError("ALLOWED_ORIGINS must not contain wildcard '*'")
    # ZEN-007: TRUSTED_NETWORKS now actually restricts writes. Behind a reverse
    # proxy every request arrives from the proxy's address, so without
    # TRUSTED_PROXIES the school would see all mutations refused. Say so loudly
    # at boot instead of letting them discover it in production.
    if settings.trusted_networks and not settings.trusted_proxies:
        logger.warning(
            "TRUSTED_NETWORKS=%s is set but TRUSTED_PROXIES is empty: behind a "
            "reverse proxy every write will be refused as off-network. Add the "
            "proxy address(es) to TRUSTED_PROXIES.",
            settings.trusted_networks,
        )
    try:
        from app.services.license_validator import validate_lic_file
        status = validate_lic_file()
        if not status.valid:
            logger.warning(".lic file validation: %s", status.message)
            logger.info("Falling back to DB license check...")
            try:
                from app.services.license_crypto import validate_license_at_startup
                db = SessionLocal()
                status2 = validate_license_at_startup(db)
                db.commit()
                logger.info("DB license check: %s", status2["message"])
            finally:
                db.close()
        else:
            logger.info("License validated via .lic file: %s", status.message)
    except Exception as e:
        logger.warning("License validation skipped (first run?): %s", e)

    # Capture the uvicorn event loop so sync endpoints (threadpool threads)
    # can schedule WebSocket pushes back onto the loop (health-flip alerts).
    try:
        import asyncio as _asyncio

        from app.services.health_alert_service import set_main_loop
        set_main_loop(_asyncio.get_running_loop())
    except Exception:
        logger.warning("Could not capture main event loop for WS pushes", exc_info=True)

    # Announce this server to the Control Center once at boot so the operator's
    # fleet view reflects the deployment without waiting for the first hourly
    # heartbeat. Best-effort: never blocks or fails startup.
    try:
        from app.services.control_center_service import report_to_control_center

        # report_to_control_center needs a DB session to read the school code and
        # school name; without one the report was skipped as "no school code".
        _hb_db = SessionLocal()
        try:
            if report_to_control_center(db=_hb_db, trigger="startup", force=True):
                logger.info("Reported startup heartbeat to the Control Center")
        finally:
            _hb_db.close()
    except Exception:
        logger.debug("Control Center startup report skipped", exc_info=True)

    _start_sync_worker()
    from app.core.scheduler import start_scheduler
    start_scheduler()


_sync_shutdown = threading.Event()
_sync_thread: threading.Thread | None = None


def _sync_worker_loop():
    if _sync_shutdown.wait(timeout=30):
        return
    while not _sync_shutdown.is_set():
        try:
            from app.database import SessionLocal
            from app.services.sync_service import process_queue
            db = SessionLocal()
            try:
                process_queue(db, limit=100)
                db.commit()
            except Exception:
                db.rollback()
            finally:
                db.close()
        except Exception:
            logger.warning("Sync worker error, will retry in 300s", exc_info=True)
        if _sync_shutdown.wait(timeout=300):
            break


def _start_sync_worker():
    global _sync_thread
    _sync_thread = threading.Thread(target=_sync_worker_loop, daemon=True, name="sync-worker")
    _sync_thread.start()


@app.on_event("shutdown")
def shutdown():
    logger.info("Shutdown signal received — draining sync queue...")
    _sync_shutdown.set()
    if _sync_thread and _sync_thread.is_alive():
        _sync_thread.join(timeout=60)
    from app.core.scheduler import stop_scheduler
    stop_scheduler()
    from app.core.redis_client import close_redis
    close_redis()
