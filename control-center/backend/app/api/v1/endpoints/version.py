"""Public build identity endpoint: `GET /api/v1/version`.

No authentication (a version number and a short commit SHA are not secrets),
no database access. The browser polls it to show the build stamp and the
"A newer version is available — reload" banner.
"""

from __future__ import annotations

from fastapi import APIRouter

from app.version import version_info

router = APIRouter(tags=["version"])


@router.get("/version")
def get_version() -> dict:
    return version_info()
