"""Feature-flag gate for optional modules (ZEN-021).

Per the project architecture contract (AGENTS.md):
  * Every optional integration is controlled by a ``feature_<name>`` boolean.
  * When a feature is disabled its API calls are rejected — the code stays
    present but dormant; nothing is deleted.
  * A disabled feature must never affect other features or core routes.

Usage:
    from app.core.feature_flags import require_feature

    router = APIRouter(dependencies=[Depends(require_feature("library"))])

or per-endpoint:
    _: None = Depends(require_feature("nfc"))
"""
import logging

from fastapi import Depends

from app.config import settings
from app.core.exceptions import ServiceUnavailableException

logger = logging.getLogger(__name__)

# Eligible feature names must map to Settings.feature_<name> booleans to keep
# the flag set explicit (no opt-in string that silently matches nothing).
_KNOWN_FEATURES = frozenset({
    "chapa", "push", "telebirr", "nfc", "qr",
    "library", "cafeteria", "ai", "sms",
})


def require_feature(name: str):
    """Create a dependency that rejects requests when a module is disabled.

    The check is read-only (settings attribute) so it can never fail at
    runtime except through misuse — an unknown feature name is a programming
    error and raises at route-registration time (via the factory call), not
    per-request.
    """
    attr = f"feature_{name}"
    if name not in _KNOWN_FEATURES or not hasattr(settings, attr):
        raise RuntimeError(f"Unknown feature flag: {attr}")

    def _check():
        if not getattr(settings, attr):
            logger.info("Feature '%s' rejected: module disabled by FEATURE_%s", name, name.upper())
            raise ServiceUnavailableException(
                f"{name.capitalize()} module is disabled on this server."
            )
        return name

    return _check


def is_feature_enabled(name: str) -> bool:
    """Programmatic check for services that branch on a module's availability."""
    attr = f"feature_{name}"
    if name not in _KNOWN_FEATURES or not hasattr(settings, attr):
        return False
    return bool(getattr(settings, attr))


def feature_dependency(name: str):  # pragma: no cover - thin alias
    return Depends(require_feature(name))
