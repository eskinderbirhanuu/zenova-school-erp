import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db
from app.api.v1.router import router
from app.version import VERSION

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting ZENOVA Control Center")
    init_db()
    yield
    logger.info("Shutting down ZENOVA Control Center")

# SECURITY (A-15): same rule as the school backend. Docs and the raw schema are served
# only when ENVIRONMENT is set explicitly to a development value. Unset means off.
_DOCS_ENABLED = settings.docs_enabled

app = FastAPI(
    title="ZENOVA Control Center",
    version=VERSION,
    description="Private admin panel for managing ZENOVA School ERP customers",
    lifespan=lifespan,
    docs_url="/docs" if _DOCS_ENABLED else None,
    redoc_url="/redoc" if _DOCS_ENABLED else None,
    openapi_url="/openapi.json" if _DOCS_ENABLED else None,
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
    return {"service": "ZENOVA Control Center", "version": VERSION, "status": "operational"}
