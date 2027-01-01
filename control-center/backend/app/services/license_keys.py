"""License key display/masking helpers for the Control Center.

A raw license key is a credential: whoever holds it can activate a school.
Read endpoints and audit trails therefore show only a masked form; the raw key
is returned once, by the endpoints that issue it (create / generate-key /
school-with-license), for the operator to hand to the school.
"""
import re

# Full keys in either Control Center or license-server format (ZNV-...), long
# enough not to match a bare "ZNV-" prefix in prose.
_LICENSE_KEY_PATTERN = re.compile(r"ZNV-[A-Za-z0-9-]{12,}")


def mask_license_key(key) -> str:
    """Return a display form of a license key: short prefix + last 4 chars."""
    if not key:
        return ""
    text = str(key)
    if len(text) <= 14:
        return "*" * len(text)
    return f"{text[:6]}...{text[-4:]}"


def mask_license_keys(text) -> str:
    """Mask every license-shaped token inside free text (audit details)."""
    if not text:
        return "" if text is None else str(text)
    return _LICENSE_KEY_PATTERN.sub(
        lambda match: mask_license_key(match.group(0)), str(text)
    )
