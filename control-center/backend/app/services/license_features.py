"""Plan -> feature entitlements, shared by the Control Center licence paths.

A licence carries a feature set, so a school can be sold base + QR without NFC
or ID card. Entitlements travel: Control Center -> licence server (authority)
-> school verify / heartbeat. A licence with no stored feature set is legacy:
every feature stays allowed.
"""
import json

FEATURE_KEYS = ("qr", "nfc", "id_card", "import")

# "standard" is the base plan: QR + import, no NFC, no ID card.
PLAN_FEATURES = {
    "standard": {"qr": True, "nfc": False, "id_card": False, "import": True},
    "premium": {"qr": True, "nfc": True, "id_card": True, "import": True},
    "enterprise": {"qr": True, "nfc": True, "id_card": True, "import": True},
}


def plan_features(plan: str | None) -> dict:
    """Feature set for a plan name (unknown plans fall back to the base plan)."""
    return dict(PLAN_FEATURES.get((plan or "").strip().lower(), PLAN_FEATURES["standard"]))


def normalise_features(value) -> dict | None:
    """Accept a dict or a JSON object string; return a bool dict or None."""
    if value is None:
        return None
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except ValueError:
            return None
    if not isinstance(value, dict):
        return None
    return {str(k): bool(v) for k, v in value.items()}


def parse_features(raw) -> dict:
    """Stored JSON text -> dict ({} when unset or unreadable)."""
    return normalise_features(raw) or {}


def dump_features(features: dict | None) -> str | None:
    """dict -> JSON text for the database column (None stays None = legacy)."""
    return json.dumps(features, sort_keys=True) if isinstance(features, dict) else None
