"""Regression tests for the licence hardware-binding column capacity.

Root cause (2026-12-25 audit): ``bind_license_to_hardware`` writes the full
base64-encoded JSON of the 8 fingerprint components into
``licenses.hardware_id``; on a Windows host that payload is ~340 characters,
the column was ``VARCHAR(255)``, so ``POST /api/v1/installer/initialize-main``
raised ``StringDataRightTruncation`` (HTTP 500) and a fresh school could never
be activated. The column is now TEXT (migration d8a3b1c5e7f2).
"""
import base64
import json

from sqlalchemy import Text

from app.models.license import License
from app.services.license_crypto import encode_hardware_components


FULL_COMPONENTS = {
    "mac": "168122013933642",
    "cpu_serial": "no-cpu-serial",
    "machine_id": "91836046-EFC3-11E5-AB2E-B26962034053",
    "disk_serial": "50026B7683F0A1B2",
    "os": "Windows-11-10.0.22000-SP0",
    "dmi_uuid": "91836046-EFC3-11E5-AB2E-B26962034053",
    "boot_id": "61e781ea92f9f9fc",
    "board_serial": "to be filled by o.e.m.",
}


def test_hardware_id_column_has_no_varchar_cap():
    column = License.__table__.c.hardware_id
    assert isinstance(column.type, Text)
    assert getattr(column.type, "length", None) is None


def test_full_fingerprint_payload_is_bigger_than_the_old_cap():
    """Documents the root cause: the payload legitimately exceeds 255 chars."""
    encoded = encode_hardware_components(FULL_COMPONENTS)
    assert len(encoded) > 255
    assert json.loads(base64.b64decode(encoded)) == FULL_COMPONENTS
