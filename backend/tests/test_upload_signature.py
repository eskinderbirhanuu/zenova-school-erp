"""U-1 / U-2: upload content must match its claimed type; size is capped while reading."""
import io
import os
import pytest

from app.utils.file_signature import matches_signature


@pytest.mark.parametrize("ext,head", [
    ("pdf", b"%PDF-1.7\n"),
    ("jpg", b"\xff\xd8\xff\xe0\x00\x10JFIF"),
    ("jpeg", b"\xff\xd8\xff\xe1"),
    ("png", b"\x89PNG\r\n\x1a\n\x00\x00"),
    ("gif", b"GIF89a\x01\x00"),
    ("webp", b"RIFF\x00\x00\x00\x00WEBPVP8 "),
    ("doc", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"),
    ("xls", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"),
    ("docx", b"PK\x03\x04\x14\x00"),
    ("xlsx", b"PK\x03\x04\x14\x00"),
    ("csv", b"name,amount\nAlice,10\n"),
    ("txt", "plain text ኢትዮጵያ".encode("utf-8")),
])
def test_genuine_content_accepted(ext, head):
    assert matches_signature(ext, head) is True


@pytest.mark.parametrize("ext,head", [
    ("pdf", b"<html><script>alert(1)</script>"),        # HTML named .pdf
    ("pdf", b"MZ\x90\x00"),                             # Windows executable named .pdf
    ("jpg", b"<svg xmlns='http://www.w3.org/2000/svg'>"),
    ("png", b"\x89PNG-but-not-really"),
    ("gif", b"GIF7a"),
    ("webp", b"RIFF\x00\x00\x00\x00WAVE"),              # RIFF but WAVE, not WEBP
    ("doc", b"%PDF-1.4"),
    ("docx", b"<?xml version"),                         # plain XML, not an OOXML zip
    ("csv", b"MZ\x00\x00binary"),                       # NUL byte: binary, not text
    ("txt", b"abc\x00def"),
    ("exe", b"MZ"),                                     # unknown extension always rejected
    ("", b"%PDF-"),
])
def test_mismatched_or_binary_content_rejected(ext, head):
    assert matches_signature(ext, head) is False


def test_extension_is_case_insensitive():
    assert matches_signature("PDF", b"%PDF-1.4") is True


def test_empty_content_rejected_for_binary_types():
    assert matches_signature("pdf", b"") is False
    assert matches_signature("png", b"") is False


class _Tracking(io.BytesIO):
    """BytesIO that records the largest read() request, to prove reads are capped."""
    max_request = 0

    def read(self, size=-1):
        self.max_request = max(self.max_request, size if size is not None and size >= 0 else 10**12)
        return super().read(size)


def _call_upload(tmp_path, monkeypatch, filename, body, content_type="application/pdf"):
    from unittest.mock import MagicMock
    from fastapi import UploadFile
    from starlette.datastructures import Headers
    from app.api.v1.endpoints import students as students_ep
    monkeypatch.chdir(tmp_path)
    fobj = _Tracking(body)
    upload = UploadFile(file=fobj, filename=filename, headers=Headers({"content-type": content_type}))
    db = MagicMock()
    db.query.return_value.filter.return_value.execution_options.return_value.first.return_value = MagicMock()
    user = MagicMock(id="u1", school_id="sch-1")
    return students_ep.upload_student_document("stu-1", upload, db, user), fobj, db


def test_endpoint_rejects_html_renamed_to_pdf_and_writes_nothing(tmp_path, monkeypatch):
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc:
        _call_upload(tmp_path, monkeypatch, "report.pdf", b"<html><script>x</script></html>")
    assert exc.value.status_code == 400
    assert not (tmp_path / "uploads").exists()


def test_endpoint_caps_read_size_before_loading_whole_file(tmp_path, monkeypatch):
    from fastapi import HTTPException
    big = b"%PDF-" + b"0" * (11 * 1024 * 1024)  # 11 MB, genuine PDF header
    from fastapi import UploadFile
    from starlette.datastructures import Headers
    from unittest.mock import MagicMock
    from app.api.v1.endpoints import students as students_ep
    monkeypatch.chdir(tmp_path)
    fobj = _Tracking(big)
    upload = UploadFile(file=fobj, filename="big.pdf", headers=Headers({"content-type": "application/pdf"}))
    db = MagicMock()
    db.query.return_value.filter.return_value.execution_options.return_value.first.return_value = MagicMock()
    with pytest.raises(HTTPException) as exc:
        students_ep.upload_student_document("stu-1", upload, db, MagicMock(id="u1", school_id="sch-1"))
    assert exc.value.status_code == 413
    # The handler asked for at most cap+1 bytes, never the whole 11 MB.
    assert fobj.max_request == 10 * 1024 * 1024 + 1
