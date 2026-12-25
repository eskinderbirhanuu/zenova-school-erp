"""Magic-byte checks for uploaded documents (U-2).

The extension and the client MIME type are both client-supplied. These checks confirm
the first bytes of the file match the claimed type, so a renamed file is rejected.
"""

_OLE2 = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"  # legacy Office (doc, xls)
_ZIP = b"PK\x03\x04"                         # OOXML (docx, xlsx)


def matches_signature(ext: str, head: bytes) -> bool:
    """True when the leading bytes are consistent with the claimed extension."""
    ext = (ext or "").lower()
    if ext == "pdf":
        return head.startswith(b"%PDF-")
    if ext in ("jpg", "jpeg"):
        return head.startswith(b"\xff\xd8\xff")
    if ext == "png":
        return head.startswith(b"\x89PNG\r\n\x1a\n")
    if ext == "gif":
        return head.startswith(b"GIF87a") or head.startswith(b"GIF89a")
    if ext == "webp":
        return len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WEBP"
    if ext in ("doc", "xls"):
        return head.startswith(_OLE2)
    if ext in ("docx", "xlsx"):
        return head.startswith(_ZIP)
    if ext in ("csv", "txt"):
        # Text formats have no signature. Reject binary content (NUL bytes) instead.
        return b"\x00" not in head
    return False
