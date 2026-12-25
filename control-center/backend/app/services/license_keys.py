"""Display helpers for licence keys.

The raw key is returned only once, when the licence is issued. Every read path
(licence list, licence detail, school detail, dashboard) shows the masked form,
so an operator screen or API client cannot leak a usable key.
"""


def mask_license_key(key: str | None) -> str:
    if not key:
        return ""
    if "…" in key or "..." in key:
        return key
    if len(key) <= 10:
        return "…"
    return f"{key[:4]}…{key[-4:]}"
