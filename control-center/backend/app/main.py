import logging
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db
from app.api.v1.router import router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Hide the API schema in production, mirroring the school backend: /openapi.json
# describes every route and is a map for an attacker.
_IS_PRODUCTION = os.getenv("ENVIRONMENT", settings.environment).lower() in ("production", "prod")

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting ZENOVA Control Center")
    init_db()
    try:
        from app.database import SessionLocal
        from app.services import admin_auth

        db = SessionLocal()
        try:
            if admin_auth.get_super_admin(db) is None:
                logger.warning(
                    "No Control Center admin account exists yet. Create one with: "
                    "python -m app.cli create-admin --email admin@zenova.app"
                )
        finally:
            db.close()
    except Exception:  # pragma: no cover - startup hint must never block boot
        logger.exception("Could not check for a Control Center admin account")
    yield
    logger.info("Shutting down ZENOVA Control Center")

app = FastAPI(
    title="ZENOVA Control Center",
    version="1.0.0",
    description="Private admin panel for managing ZENOVA School ERP customers",
    lifespan=lifespan,
    docs_url=None if _IS_PRODUCTION else "/docs",
    redoc_url=None if _IS_PRODUCTION else "/redoc",
    openapi_url=None if _IS_PRODUCTION else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins.split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api/v1")

@app.get("/")
def root():
    return {"service": "ZENOVA Control Center", "version": "1.0.0", "status": "operational"}
