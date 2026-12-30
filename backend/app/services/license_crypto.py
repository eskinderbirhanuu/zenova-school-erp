import base64
import hashlib
import json
import logging
import os
import platform
import subprocess
import uuid
from datetime import UTC, datetime, timedelta
from functools import lru_cache

logger = logging.getLogger(__name__)

from cryptography.hazmat.backends import default_backend
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from sqlalchemy.orm import Session

from app.core.audit import log_audit
from app.core.constants import FINGERPRINT_MATCH_THRESHOLD, OFFLINE_GRACE_DAYS
from app.core.redis_client import get_redis
from app.database import SessionLocal
from app.models.license import License, LicenseStatus
from app.services.license_authority_client import ping_license_authority, verify_license_remote
from app.utils.circuit_breaker import CircuitBreaker

# ─── Machine Fingerprinting (8 components + 75% tolerance) ─

FINGERPRINT_COMPONENT_NAMES = [
    "mac",
    "cpu_serial",
    "machine_id",
    "disk_serial",
    "hostname",
    "os_version",
    "dmi_uuid",
    "boot_id",
]

# ─── VM / Container Detection ─────────────────────────────

KNOWN_HYPERVISOR_MAC_PREFIXES = [
    "00:05:69", "00:0c:29", "00:1c:14", "00:50:56",  # VMware
    "00:15:5d",                                         # Hyper-V
    "00:1e:0f", "00:21:f6",                             # VirtualBox
    "00:16:3e",                                         # Xen
    "02:42:ac",                                         # Docker
    "0a:00:27",                                         # VirtualBox (NAT)
    "00:03:ff",                                         # Microsoft Hyper-V
]

VM_DMI_PATTERNS = [
    "vmware", "virtualbox", "qemu", "kvm", "xen",
    "microsoft corporation", "bochs", "oracle corporation",
]


def detect_environment() -> str:
    """Detect if running in a VM, Docker container, or bare metal.

    Returns one of: 'docker', 'vm', 'bare_metal', 'unknown'.
    """
    system = platform.system()

    # Docker detection
    if system == "Linux":
        try:
            if os.path.exists("/proc/1/cgroup"):
                with open("/proc/1/cgroup") as f:
                    content = f.read()
                    if "docker" in content or "containerd" in content:
                        return "docker"
        except Exception:
            pass
        try:
            if os.path.exists("/.dockerenv"):
                return "docker"
        except Exception:
            pass

    # VM detection via DMI UUID
    try:
        if system == "Linux" and os.path.exists("/sys/class/dmi/id/product_uuid"):
            with open("/sys/class/dmi/id/product_uuid") as f:
                uuid_val = f.read().strip().lower()
                if any(vm in uuid_val for vm in VM_DMI_PATTERNS):
                    return "vm"
        elif system == "Windows":
            result = subprocess.run(
                ["wmic", "csproduct", "get", "UUID"],
                capture_output=True, text=True, timeout=5,
            )
            for line in result.stdout.split("\n"):
                line = line.strip().lower()
                if line and line != "uuid":
                    if any(vm in line for vm in VM_DMI_PATTERNS):
                        return "vm"
    except Exception:
        pass

    # VM detection via MAC prefix
    try:
        if system == "Linux":
            for iface_name in os.listdir("/sys/class/net"):
                path = f"/sys/class/net/{iface_name}/address"
                if os.path.exists(path):
                    with open(path) as f:
                        addr = f.read().strip().lower()
                        if any(addr.startswith(p) for p in KNOWN_HYPERVISOR_MAC_PREFIXES):
                            return "vm"
        else:
            mac = str(uuid.getnode())
            mac_hex = f"{mac:012x}"
            mac_str = f"{mac_hex[0:2]}:{mac_hex[2:4]}:{mac_hex[4:6]}"
            if any(mac_str.startswith(p.replace(":", "")) for p in KNOWN_HYPERVISOR_MAC_PREFIXES):
                return "vm"
    except Exception:
        pass

    # VM detection via CPU flags
    if system == "Linux" and os.path.exists("/proc/cpuinfo"):
        try:
            with open("/proc/cpuinfo") as f:
                for line in f:
                    if "hypervisor" in line.lower():
                        return "vm"
        except Exception:
            pass

    return "bare_metal"


ENVIRONMENT_GRACE_DAYS = {
    "bare_metal": OFFLINE_GRACE_DAYS,
    "vm": 30,
    "docker": 15,
    "unknown": 7,
}

ENVIRONMENT_BINDING_COMPONENTS = {
    "bare_metal": FINGERPRINT_COMPONENT_NAMES,
    "vm": ["machine_id", "disk_serial"],
    "docker": ["machine_id"],
    "unknown": ["hostname", "mac"],
}


def get_active_environment() -> str:
    """Get detected environment, cached per process."""
    if not hasattr(get_active_environment, "_cached"):
        get_active_environment._cached = detect_environment()
    return get_active_environment._cached


def get_environment_grace_days(env: str | None = None) -> int:
    if env is None:
        env = get_active_environment()
    return ENVIRONMENT_GRACE_DAYS.get(env, 7)


def get_effective_fingerprint_components(env: str | None = None) -> dict:
    """Collect only the components relevant for the current environment."""
    if env is None:
        env = get_active_environment()
    keys = ENVIRONMENT_BINDING_COMPONENTS.get(env, FINGERPRINT_COMPONENT_NAMES)
    all_comp = _collect_fingerprint_components()
    return {k: all_comp.get(k, f"no-{k}") for k in keys}


def get_environment_fingerprint(env: str | None = None) -> str:
    """SHA-256 of only the environment-relevant fingerprint components."""
    comp = get_effective_fingerprint_components(env)
    keys = list(comp.keys())
    raw = ":".join(str(comp.get(k, "")) for k in keys)
    return hashlib.sha256(raw.encode()).hexdigest()


@lru_cache(maxsize=256)
def _run_probe(cmd: tuple[str, ...], timeout: int = 5) -> str:
    """Run one OS probe and cache its output for the process lifetime.

    Fingerprinting shells out to ``wmic``/``udevadm``. Those calls are slow (up
    to 5 s each) and can time out when the machine is busy, so two calls in the
    SAME process returned different fingerprints. That broke real licensing:
    the fingerprint stored at activation no longer matched seconds later, and
    the TPM software fallback could not decrypt what it had just sealed. A
    hardware identity must be stable for the life of the process, so probe
    results are cached here. An empty string means "probe failed" and is cached
    too — a failure must not flip back and forth either.
    """
    try:
        result = subprocess.run(
            list(cmd), capture_output=True, text=True, timeout=timeout
        )
        return result.stdout or ""
    except Exception:
        return ""


def _windows_query(wmic_args: tuple[str, ...], powershell_expr: str) -> str:
    """Query Windows hardware via wmic, falling back to CIM in PowerShell.

    Windows 11 24H2 removed ``wmic``; older builds still ship it. Both paths go
    through the cached probe, so the answer is identical on every call.
    """
    out = _run_probe(("wmic",) + wmic_args)
    if out.strip():
        return out
    return _run_probe(
        ("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", powershell_expr),
        timeout=10,
    )


def _first_value_line(output: str, header: str) -> str:
    """First non-empty output line that is not the wmic column header."""
    for line in output.splitlines():
        line = line.strip()
        if line and line != header:
            return line
    return ""


def _collect_fingerprint_components() -> dict:
    """Collect 8 hardware/software fingerprint components."""
    comp = {}
    system = platform.system()

    # 1. MAC address
    try:
        if system == "Linux":
            for iface_name in os.listdir("/sys/class/net"):
                path = f"/sys/class/net/{iface_name}/address"
                if os.path.exists(path):
                    with open(path) as f:
                        addr = f.read().strip()
                        if addr and addr != "00:00:00:00:00:00" and addr != "ff:ff:ff:ff:ff:ff":
                            comp["mac"] = addr
                            break
        else:
            comp["mac"] = str(uuid.getnode())
    except Exception:
        comp["mac"] = "no-mac"

    # 2. CPU serial
    try:
        if system == "Linux" and os.path.exists("/proc/cpuinfo"):
            with open("/proc/cpuinfo") as f:
                for line in f:
                    if "Serial" in line:
                        comp["cpu_serial"] = line.split(":")[1].strip()
                        break
    except Exception:
        pass
    if "cpu_serial" not in comp:
        comp["cpu_serial"] = "no-cpu-serial"

    # 3. Machine ID
    try:
        if os.path.exists("/etc/machine-id"):
            with open("/etc/machine-id") as f:
                comp["machine_id"] = f.read().strip()
        elif os.path.exists("/var/lib/dbus/machine-id"):
            with open("/var/lib/dbus/machine-id") as f:
                comp["machine_id"] = f.read().strip()
        elif system == "Windows":
            value = _first_value_line(
                _windows_query(
                    ("csproduct", "get", "UUID"),
                    "(Get-CimInstance Win32_ComputerSystemProduct).UUID",
                ),
                "UUID",
            )
            if value:
                comp["machine_id"] = value
    except Exception:
        pass
    if "machine_id" not in comp:
        comp["machine_id"] = "no-machine-id"

    # 4. Disk serial
    try:
        if system == "Linux":
            result = subprocess.run(
                ["udevadm", "info", "--query=property", "--name=/dev/sda"],
                capture_output=True, text=True, timeout=5,
            )
            for line in result.stdout.split("\n"):
                if "ID_SERIAL_SHORT" in line:
                    comp["disk_serial"] = line.split("=", 1)[1]
                    break
        elif system == "Windows":
            value = _first_value_line(
                _windows_query(
                    ("diskdrive", "get", "SerialNumber"),
                    "(Get-CimInstance Win32_DiskDrive | Select-Object -First 1).SerialNumber",
                ),
                "SerialNumber",
            )
            if value:
                comp["disk_serial"] = value
    except Exception:
        pass
    if "disk_serial" not in comp:
        comp["disk_serial"] = "no-disk-serial"

    # 5. Hostname
    try:
        comp["hostname"] = platform.node()
    except Exception:
        comp["hostname"] = "no-hostname"

    # 6. OS version
    try:
        comp["os_version"] = platform.platform()
    except Exception:
        comp["os_version"] = "no-os-version"

    # 7. DMI UUID (BIOS)
    try:
        if system == "Linux":
            paths = [
                "/sys/class/dmi/id/product_uuid",
                "/sys/class/dmi/id/board_serial",
            ]
            for p in paths:
                if os.path.exists(p):
                    with open(p) as f:
                        val = f.read().strip()
                        if val and val != "0" * len(val):
                            comp["dmi_uuid"] = val
                            break
        elif system == "Windows":
            value = _first_value_line(
                _windows_query(
                    ("csproduct", "get", "UUID"),
                    "(Get-CimInstance Win32_ComputerSystemProduct).UUID",
                ),
                "UUID",
            )
            if value:
                comp["dmi_uuid"] = value
    except Exception:
        pass
    if "dmi_uuid" not in comp:
        comp["dmi_uuid"] = "no-dmi-uuid"

    # 8. Boot ID
    try:
        if system == "Linux" and os.path.exists("/proc/sys/kernel/random/boot_id"):
            with open("/proc/sys/kernel/random/boot_id") as f:
                comp["boot_id"] = f.read().strip()
        elif system == "Windows":
            value = _first_value_line(
                _windows_query(
                    ("os", "get", "LastBootUpTime"),
                    "(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToString('o')",
                ),
                "LastBootUpTime",
            )
            if value:
                comp["boot_id"] = hashlib.sha256(value.encode()).hexdigest()[:16]
    except Exception:
        pass
    if "boot_id" not in comp:
        comp["boot_id"] = "no-boot-id"

    return comp


def get_machine_fingerprint() -> str:
    """SHA-256 hash of all 8 fingerprint components."""
    comp = _collect_fingerprint_components()
    raw = ":".join(str(comp.get(k, "")) for k in FINGERPRINT_COMPONENT_NAMES)
    return hashlib.sha256(raw.encode()).hexdigest()


def get_fingerprint_components() -> dict:
    """Return raw components (for debugging / display)."""
    return _collect_fingerprint_components()


def get_short_fingerprint() -> str:
    return get_machine_fingerprint()[:8]


def encode_hardware_components(components: dict) -> str:
    """Base64-encode the 8 hardware components for DB storage in hardware_id column."""
    return base64.b64encode(json.dumps(components, separators=(",", ":")).encode()).decode()


def decode_hardware_components(encoded: str) -> dict:
    """Decode stored hardware components from hardware_id column."""
    return json.loads(base64.b64decode(encoded))


def match_fingerprint_components(stored_components_b64: str, threshold: float = FINGERPRINT_MATCH_THRESHOLD) -> tuple:
    """Compare stored hardware components with current hardware.

    Uses the keys present in stored data (supports environment-reduced sets
    like VM with only machine_id+disk_serial, or Docker with only machine_id).
    Returns (is_match: bool, match_count: int, total: int).
    """
    stored = decode_hardware_components(stored_components_b64)
    current = _collect_fingerprint_components()
    keys = list(stored.keys())
    total = len(keys)
    if total == 0:
        return False, 0, 0
    matches = sum(1 for k in keys if stored.get(k) == current.get(k))
    ratio = matches / total
    return ratio >= threshold, matches, total


def match_hostname(pattern: str) -> bool:
    """Check if current hostname matches a pattern in the license.
    
    Supports:
      - Exact match: 'server-01'
      - Suffix wildcard: '*.mycompany.com'
      - Prefix wildcard: 'DESKTOP-*'
      - '*': matches any hostname (first activation fallback)
    """
    current = platform.node()
    if pattern == "*":
        return True
    if pattern.startswith("*."):
        return current.endswith(pattern[1:]) or current == pattern[2:]
    if pattern.endswith("*"):
        return current.startswith(pattern[:-1])
    return current == pattern


def match_fingerprint(stored_hash: str, threshold: float = FINGERPRINT_MATCH_THRESHOLD) -> bool:
    """Compare stored fingerprint hash with current hardware.
    
    Uses 75% tolerance: at least 6 of 8 components must match.
    If stored_hash is a full SHA-256 hash (legacy mode), falls back to exact match.
    """
    # Legacy mode: if stored is standard SHA-256 length, do exact match
    if len(stored_hash) == 64:
        current = get_machine_fingerprint()
        return stored_hash == current

    # Component-level matching
    stored_components = stored_hash.split(":")
    current_components = _collect_fingerprint_components()
    current_list = [str(current_components.get(k, "")) for k in FINGERPRINT_COMPONENT_NAMES]

    if len(stored_components) != len(current_list):
        return False

    matches = sum(1 for a, b in zip(stored_components, current_list) if a == b)
    ratio = matches / len(stored_components) if stored_components else 0
    return ratio >= threshold


# ─── RSA Key Management ───────────────────────────────────

from app.licensing.private_key import get_license_private_key
from app.licensing.public_key import get_license_public_key

LIC_FILE_PATHS = {
    "Linux": "/etc/zenova/license.lic",
    "Windows": "C:\\ProgramData\\Zenova\\license.lic",
    "Darwin": "/Library/Application Support/Zenova/license.lic",
}


def get_lic_file_path() -> str:
    return LIC_FILE_PATHS.get(platform.system(), LIC_FILE_PATHS["Linux"])


def create_license_file(
    school_id: str,
    school_name: str,
    machine_fingerprint: str,
    valid_until: str,
    private_key_pem: bytes | None = None,
) -> str:
    if private_key_pem is None:
        private_key_pem = get_license_private_key().encode()
    payload = {
        "version": 2,
        "school_id": school_id,
        "school_name": school_name,
        "machine_fingerprint": machine_fingerprint,
        "valid_until": valid_until,
        "created_at": datetime.now(UTC).isoformat(),
    }
    payload_json = json.dumps(payload, separators=(",", ":"))

    private_key = serialization.load_pem_private_key(
        private_key_pem, password=None, backend=default_backend(),
    )
    signature = private_key.sign(
        payload_json.encode(),
        padding.PSS(mgf=padding.MGF1(hashes.SHA256()), salt_length=32),
        hashes.SHA256(),
    )

    license_data = {
        "payload": payload,
        "signature": base64.b64encode(signature).decode(),
    }
    return base64.b64encode(
        json.dumps(license_data, separators=(",", ":")).encode()
    ).decode()


def write_lic_file(license_b64: str, path: str | None = None) -> str:
    """Write .lic file to the standard OS path (or custom path)."""
    dest = path or get_lic_file_path()
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, "w") as f:
        f.write(license_b64)
    return dest


def read_lic_file(path: str | None = None) -> str | None:
    """Read .lic file from the standard OS path (or custom path)."""
    lic_path = path or get_lic_file_path()
    if not os.path.exists(lic_path):
        return None
    with open(lic_path) as f:
        return f.read().strip()


def verify_license_file(
    license_b64: str | None = None,
    public_key_pem: bytes | None = None,
) -> dict | None:
    if license_b64 is None:
        license_b64 = read_lic_file()
        if license_b64 is None:
            return None
    if public_key_pem is None:
        public_key = get_license_public_key()
    else:
        public_key = serialization.load_pem_public_key(
            public_key_pem, backend=default_backend(),
        )
    try:
        license_data = json.loads(base64.b64decode(license_b64))
        payload = license_data["payload"]
        signature = base64.b64decode(license_data["signature"])
        # Use payload_b64 if available (v3 format) — this is the EXACT bytes that were signed
        if "payload_b64" in license_data:
            payload_bytes = base64.b64decode(license_data["payload_b64"])
        else:
            # Fallback for legacy v1/v2 format
            payload_bytes = json.dumps(payload, separators=(",", ":")).encode()
        public_key.verify(
            signature,
            payload_bytes,
            padding.PSS(mgf=padding.MGF1(hashes.SHA256()), salt_length=32),
            hashes.SHA256(),
        )
        return payload
    except Exception:
        return None


# ─── License Validation ──────────────────────────────────

_license_server_breaker = CircuitBreaker("license_server", failure_threshold=3, recovery_timeout=60)

# A licence must not last longer because the machine clock was moved backwards.
# Real time corrections (NTP, a BIOS clock a few minutes off) stay well inside
# this window; "set the clock back a year" does not.
CLOCK_ROLLBACK_TOLERANCE = timedelta(hours=24)


def clock_rollback_detected(license_record, now: datetime | None = None) -> bool:
    """True when the clock is well behind the last time this licence was checked.

    `last_online_validation` is written whenever the authority confirms the
    licence, so it is a high-water mark of real time for this server. A clock
    that now reads earlier than that mark means someone tried to make an expired
    licence look valid again.
    """
    last_seen = getattr(license_record, "last_online_validation", None)
    if not isinstance(last_seen, datetime):
        return False
    if last_seen.tzinfo is None:
        last_seen = last_seen.replace(tzinfo=UTC)
    now = now or datetime.now(UTC)
    return now < last_seen - CLOCK_ROLLBACK_TOLERANCE


def _resolve_school_code(db: Session, license_record) -> str | None:
    """The school code to send with an authority verification.

    The Control Center's ``validate-public`` needs the school code (or id) to
    find the customer row; without it every runtime cloud check was rejected
    with "License does not belong to this school". The installer already passes
    the code; runtime checks did not, so a school installed from the Control
    Center silently fell back to offline grace. Prefer the server identity file,
    then the local School row (license_record.school_id is the school UUID).
    """
    try:
        from app.core import server_identity

        identity = server_identity.get_server_identity() or {}
        code = str(identity.get("school_code") or "").strip()
        if code:
            return code
    except Exception:  # pragma: no cover - identity file is optional
        logger.debug("Server identity unavailable while resolving school code")
    try:
        from app.models.school import School

        school_id = getattr(license_record, "school_id", None)
        if school_id and db is not None:
            row = db.query(School).filter(School.id == school_id).first()
            if row is not None and getattr(row, "code", None):
                return str(row.code).strip() or None
    except Exception:  # pragma: no cover - defensive
        logger.debug("Could not resolve the school code from the School row", exc_info=True)
    return None


def refresh_license_from_authority(db: Session, license_record) -> bool:
    """Adopt the authority's expiry and seats after a local expiry.

    A school only stores the licence facts it was given at install time. A
    renewal recorded in the Control Center therefore never reached it: the local
    row kept the old `valid_until`, marked itself EXPIRED and stayed view-only
    for good. When the local copy looks expired, ask the authority once and take
    its answer. Returns True when the licence is valid again locally.
    """
    key = getattr(license_record, "key", None)
    if not isinstance(key, str) or not key:
        return False

    try:
        school_code = _resolve_school_code(db, license_record)
        remote = verify_license_remote(
            license_key=key,
            environment=getattr(license_record, "runtime_environment", None) or get_active_environment(),
            school_code=school_code,
            school_id=school_code,
        )
    except Exception:
        logger.warning("Licence refresh from the authority failed", exc_info=True)
        return False
    if not remote or not remote.get("valid"):
        return False

    from app.core.timeutils import as_utc

    changed: dict = {}
    new_until = remote.get("valid_until")
    if isinstance(new_until, str) and new_until:
        try:
            parsed = datetime.fromisoformat(new_until.replace("Z", "+00:00"))
        except ValueError:
            logger.warning("Authority returned an unparseable valid_until: %r", new_until)
            parsed = None
        if parsed is not None:
            stored = getattr(license_record, "valid_until", None)
            if not isinstance(stored, datetime) or as_utc(parsed) > as_utc(stored):
                license_record.valid_until = parsed
                changed["valid_until"] = new_until

    new_seats = remote.get("max_users")
    if isinstance(new_seats, int) and new_seats != getattr(license_record, "max_users", None):
        license_record.max_users = new_seats
        changed["max_users"] = new_seats

    if getattr(license_record, "status", None) != LicenseStatus.ACTIVE:
        license_record.status = LicenseStatus.ACTIVE
        changed["status"] = LicenseStatus.ACTIVE.value

    license_record.last_online_validation = datetime.now(UTC)
    license_record.offline_grace_start = None
    db.commit()

    if changed:
        log_audit(
            db, "system", "LICENSE_REFRESHED", "licenses",
            getattr(license_record, "id", None),
            new_data=changed,
            school_id=getattr(license_record, "school_id", None),
        )
        db.commit()
        logger.info("Licence refreshed from the authority: %s", changed)
        invalidate_license_cache()
    return True


def _can_reach_license_server() -> bool:
    """Check if the configured license authority is reachable.

    Delegates to the shared client: both authority implementations (a standalone
    license server and an org-mode ZENOVA server) answer
    `/api/v1/license/ping`.
    """

    def _ping():
        if not ping_license_authority(timeout=5):
            raise ConnectionError("License authority ping failed")
        return True

    try:
        return _license_server_breaker.call(_ping)
    except Exception:
        return False


LICENSED_FEATURES = ("nfc", "qr", "import", "id_card")


def restrict_flags_for_features(features) -> dict:
    """Turn the authority's feature entitlements into `restrict_*` flags.

    A licence issued with a feature set (e.g. base + QR, no NFC, no ID card)
    must keep the missing features OFF even though the licence itself is valid.
    Missing or empty entitlements are legacy licences: every feature allowed.
    An unknown feature key is allowed; a key present as false is restricted.
    """
    if not isinstance(features, dict) or not features:
        return {f"restrict_{name}": False for name in LICENSED_FEATURES}
    return {
        f"restrict_{name}": not bool(features.get(name, True))
        for name in LICENSED_FEATURES
    }


def _verify_cloud_license(key: str, fingerprint: str, tpm_sealed: str | None = None,
                           environment: str | None = None,
                           school_code: str | None = None) -> dict:
    """Verify license against cloud license server.

    Distinguishes transport failures from policy rejections: when the server
    responds 200 with valid=False, that's an authoritative decision and the
    result carries ``policy_rejected=True`` (H1) so the caller never applies
    offline grace to suspended/revoked/expired licenses."""

    env = environment or get_active_environment()

    def _verify_with(fp: str) -> dict:
        # One client resolves the authority contracts (canonical school-verify
        # first), so a deployment pointed at the wrong component reports a
        # missing contract instead of silently running on offline grace.
        result = verify_license_remote(
            license_key=key,
            machine_fingerprint=fp,
            tpm_sealed=tpm_sealed,
            environment=env,
            school_code=school_code,
            school_id=school_code,
        )
        if result is None:
            raise ConnectionError("No license authority contract reachable")
        return result

    try:
        result = _license_server_breaker.call(lambda: _verify_with(fingerprint))
        if isinstance(result, dict) and result.get("valid") is False:
            # An authority that pinned the old 8-component fingerprint (which
            # changed on every reboot) still holds that value. Retry once with it
            # so an upgrade does not lock a working school out; the stable
            # environment fingerprint is pinned from the next success onward.
            if "fingerprint" in str(result.get("message") or "").lower():
                legacy = _verify_with(get_machine_fingerprint())
                if legacy.get("valid"):
                    logger.warning(
                        "Licence verified with the legacy full fingerprint; "
                        "the authority will bind the stable fingerprint next",
                    )
                    return legacy
            # H1: a 200 response with valid=false is an AUTHORITATIVE policy
            # decision (suspended/revoked/expired/unknown key), not a transport
            # failure — mark it so the caller never applies offline grace.
            result["policy_rejected"] = True
        return result
    except Exception as e:
        return {"valid": False, "message": str(e)}


def validate_license_at_startup(db: Session) -> dict:
    license_record = db.query(License).filter(
        License.status == LicenseStatus.ACTIVE,
    ).first()

    if not license_record:
        # A row that already marked itself EXPIRED still has to be able to come
        # back: renewing at the authority is the only way out of an expiry, and
        # the previous query skipped such a row entirely, so a renewal never
        # reached the school ("No active license found" forever). Suspended and
        # revoked rows are left alone — those are remote-control decisions.
        expired_record = db.query(License).filter(
            License.status == LicenseStatus.EXPIRED,
        ).order_by(License.created_at.desc()).first()
        if expired_record is not None and refresh_license_from_authority(db, expired_record):
            license_record = expired_record

    if not license_record:
        return {
            "valid": False,
            "restrict_nfc": True,
            "restrict_qr": True,
            "restrict_import": True,
            "restrict_id_card": True,
            "message": "No active license found",
        }

    # Check expiry (DB may store naive UTC datetimes — normalize before comparing)
    from app.core.timeutils import is_past

    # H1: durable org-issued suspend directive (heartbeat control) — checked
    # before ANY validity path so a suspended license stays suspended past the
    # Redis TTL. Released on the next successful heartbeat that no longer carries
    # a suspend directive (see heartbeat_service.clear_remote_suspend).
    try:
        from app.models.server import ServerIdentity
        identity = db.query(ServerIdentity).first()
        # isinstance guard: test doubles return MagicMock identities whose
        # truthy attributes would otherwise fail-closed spuriously.
        if isinstance(identity, ServerIdentity) and identity.remote_suspend:
            return {
                "valid": False,
                "policy_rejected": True,
                "restrict_nfc": True,
                "restrict_qr": True,
                "restrict_import": True,
                "restrict_id_card": True,
                "message": identity.remote_suspend_message or "License suspended by ZENOVA",
            }
    except Exception:
        logger.warning("remote_suspend check skipped (server_identities unavailable)", exc_info=True)

    # Clock guard: a rolled-back clock must not bring an expired licence back.
    if clock_rollback_detected(license_record):
        log_audit(
            db, "system", "CLOCK_ROLLBACK", "licenses", license_record.id,
            description="System clock is behind the last successful licence check",
            school_id=license_record.school_id,
        )
        return {
            "valid": False,
            "policy_rejected": True,
            "restrict_nfc": True,
            "restrict_qr": True,
            "restrict_import": True,
            "restrict_id_card": True,
            "message": (
                "System clock is behind the last licence check. "
                "Set the correct date and time, then restart the server."
            ),
        }

    if is_past(license_record.valid_until):
        # The authority is the source of truth: a renewal recorded there must
        # reach this server even though the local row still holds the old date.
        if refresh_license_from_authority(db, license_record):
            return {
                "valid": True,
                "restrict_nfc": False,
                "restrict_qr": False,
                "restrict_import": False,
                "restrict_id_card": False,
                "message": "License renewed by the licence authority",
            }
        license_record.status = LicenseStatus.EXPIRED
        db.commit()
        return {
            "valid": False,
            "restrict_nfc": True,
            "restrict_qr": True,
            "restrict_import": True,
            "restrict_id_card": True,
            "message": "License has expired",
        }

    # TPM-enhanced verification — if TPM sealed data exists, unseal and verify
    if license_record.tpm_sealed_data:
        try:
            from app.services.tpm_service import is_tpm_available, unseal_license_data
            if is_tpm_available():
                unsealed = unseal_license_data(license_record.tpm_sealed_data)
                if not unsealed:
                    logger.warning("TPM unseal failed — hardware may have changed at TPM level")
                    log_audit(
                        db, "system", "HW_MISMATCH", "licenses",
                        license_record.id,
                        description="TPM unseal failed — machine may have changed",
                        school_id=license_record.school_id,
                    )
        except Exception:
            logger.warning("TPM unseal raised unexpected exception")

    # Check hardware binding — use 75% component-level matching when available
    if license_record.machine_fingerprint:
        if license_record.hardware_id:
            is_match, match_count, total = match_fingerprint_components(license_record.hardware_id)
            if is_match:
                if match_count < total:
                    log_audit(
                        db, "system", "HW_MINOR_CHANGE", "licenses",
                        license_record.id,
                        description=f"Hardware change detected — {match_count}/{total} components matched (auto-approved)",
                        school_id=license_record.school_id,
                    )
            else:
                logger.warning(
                    "Hardware fingerprint mismatch: %d/%d components matched",
                    match_count, total,
                )
                # Route through device review workflow
                from app.services.device_review_service import create_device_change_request
                change_req = create_device_change_request(
                    db, license_record, license_record.hardware_id,
                    match_count, total,
                )
                # M9: fail-closed for BOTH review flavors — license-gated
                    # features stay locked until a Super Admin explicitly approves
                    # the rebind. (The old "open during review + 24h auto-approve"
                    # flow let an attacker unlock NFC/QR/import by just waiting.)
                if license_record.status == LicenseStatus.DEVICE_LOCKED:
                    return {
                        "valid": False,
                        "restrict_nfc": True,
                        "restrict_qr": True,
                        "restrict_import": True,
                        "restrict_id_card": True,
                        "device_change_request_id": change_req.id,
                        "message": f"Hardware changed substantially — {match_count}/{total} components matched. License locked. Contact Super Admin.",
                    }
                return {
                    "valid": False,
                    # M9: fail-closed during review — license-gated features stay
                    # locked until a Super Admin explicitly approves the rebind.
                    # (Old flow: open during review + 24h auto-approve = attacker
                    # unlocks NFC/QR/import by just waiting out the clock.)
                    "restrict_nfc": True,
                    "restrict_qr": True,
                    "restrict_import": True,
                    "restrict_id_card": True,
                    "device_change_request_id": change_req.id,
                    "message": f"Hardware changed — {match_count}/{total} components matched. License under review; license-gated features locked pending Super Admin approval.",
                }
        else:
            current = get_machine_fingerprint()
            if license_record.machine_fingerprint != current:
                logger.warning("Hardware fingerprint mismatch (legacy exact hash)")
                log_audit(
                    db, "system", "HW_MISMATCH", "licenses",
                    license_record.id,
                    old_data={"machine_fingerprint": license_record.machine_fingerprint},
                    school_id=license_record.school_id,
                )
                return {
                    "valid": False,
                    "restrict_nfc": True,
                    "restrict_qr": True,
                    "restrict_import": True,
                    "restrict_id_card": True,
                    "message": "Hardware fingerprint mismatch",
                }

    # Check online — verify against cloud license server
    cloud_ok = _can_reach_license_server()
    if cloud_ok:
        # Send the SAME fingerprint that binding stores. The old code sent the
        # 8-component hash (hostname, boot id, OS build), which changes on every
        # reboot, so the authority refused a correctly licensed school with
        # "Hardware fingerprint mismatch" after a restart.
        current_fingerprint = get_environment_fingerprint(
            license_record.runtime_environment or get_active_environment()
        )
        cloud_result = _verify_cloud_license(
            license_record.key, current_fingerprint,
            tpm_sealed=license_record.tpm_sealed_data,
            environment=license_record.runtime_environment,
            school_code=_resolve_school_code(db, license_record),
        )
        if cloud_result.get("valid"):
            # Reset offline grace period on successful cloud check
            license_record.offline_grace_start = None
            license_record.last_online_validation = datetime.now(UTC)
            db.commit()
            features = cloud_result.get("features")
            return {
                "valid": True,
                **restrict_flags_for_features(features),
                "features": features if isinstance(features, dict) else {},
                # Which authority answered and when — the school's licence page
                # shows this so an operator can see "online via <url>".
                "authority_url": str(cloud_result.get("authority_url") or ""),
                "checked_at": datetime.now(UTC).isoformat(),
                "message": "License is valid (cloud verified)",
            }
        # H1: a POLICY rejection (suspended/revoked/expired/not found) must never
        # enter the offline-grace path — only TRANSPORT failures may. The cloud
        # server sets `policy_rejected=True` in SchoolVerifyResponse responses.
        if cloud_result.get("policy_rejected"):
            return {
                "valid": False,
                "restrict_nfc": True,
                "restrict_qr": True,
                "restrict_import": True,
                "restrict_id_card": True,
                "message": f"License rejected by license server: {cloud_result.get('message', 'unknown error')}",
            }
        # Transport failure — check if we're in offline grace (environment-aware)
        if license_record.last_online_validation:
            env = license_record.runtime_environment or get_active_environment()
            max_grace = get_environment_grace_days(env)
            now = datetime.now(UTC)
            if license_record.offline_grace_start is None:
                license_record.offline_grace_start = now
                db.commit()
            grace_start = license_record.offline_grace_start
            from app.core.timeutils import as_utc
            grace_start = as_utc(grace_start)
            grace_days = (now - grace_start).days
            if grace_days <= max_grace:
                return {
                    "valid": True,
                    "restrict_nfc": False,
                    "restrict_qr": False,
                    "restrict_import": False,
                    "restrict_id_card": False,
                    "message": f"License in offline grace ({max_grace - grace_days} days remaining, {env})",
                }
        return {
            "valid": False,
            "restrict_nfc": True,
            "restrict_qr": True,
            "restrict_import": True,
            "restrict_id_card": True,
            "message": f"Cloud verification failed: {cloud_result.get('message', 'unknown error')}",
        }

    # Offline mode — check grace period (environment-aware)
    env = license_record.runtime_environment or get_active_environment()
    max_grace = get_environment_grace_days(env)
    now = datetime.now(UTC)
    if license_record.offline_grace_start is None:
        license_record.offline_grace_start = now
        db.commit()

    grace_start = license_record.offline_grace_start
    from app.core.timeutils import as_utc
    grace_start = as_utc(grace_start)
    grace_days = (now - grace_start).days
    if grace_days > max_grace:
        return {
            "valid": False,
            "restrict_nfc": True,
            "restrict_qr": True,
            "restrict_import": True,
            "restrict_id_card": True,
            "message": f"Offline grace period expired ({grace_days} days, max {max_grace} for {env})",
        }

    return {
        "valid": True,
        "restrict_nfc": True,
        "restrict_qr": True,
        "restrict_import": True,
        "restrict_id_card": True,
        "message": f"License valid offline ({max_grace - grace_days} days remaining, {env})",
    }


def get_cached_license_status() -> dict:
    """Get license status from Redis cache (refreshed every 30 min)."""
    try:
        r = get_redis()
        cached = r.get("license:status")
        if cached:
            return json.loads(cached)
    except Exception:
        logger.warning("Failed to read license status from Redis cache")

    db = SessionLocal()
    try:
        status = validate_license_at_startup(db)
        db.commit()
        try:
            r = get_redis()
            r.setex("license:status", 1800, json.dumps(status))
        except Exception:
            logger.warning("Failed to write license status to Redis cache")
        return status
    finally:
        db.close()


def invalidate_license_cache():
    try:
        r = get_redis()
        r.delete("license:status")
    except Exception:
        logger.warning("Failed to invalidate license cache in Redis")


def bind_license_to_hardware(db: Session, license_id: str):
    """Bind license to current machine hardware on first activation.
    
    Stores both the SHA-256 fingerprint hash and raw 8-component JSON
    (base64-encoded) for 75% tolerance matching on subsequent starts.
    Also records the detected runtime environment (bare_metal/vm/docker).
    Optionally TPM-seals the fingerprint for enhanced binding.
    """
    env = get_active_environment()
    fingerprint = get_environment_fingerprint(env)
    components = get_effective_fingerprint_components(env)
    encoded = encode_hardware_components(components)
    lic = db.query(License).filter(License.id == license_id).first()
    if lic and not lic.machine_fingerprint:
        lic.machine_fingerprint = fingerprint
        lic.hardware_id = encoded
        lic.runtime_environment = env
        try:
            from app.services.tpm_service import seal_license_data
            lic.tpm_sealed_data = seal_license_data(fingerprint)
        except Exception:
            logger.debug("TPM seal unavailable during hardware binding (non-critical)")
        db.commit()
        invalidate_license_cache()
