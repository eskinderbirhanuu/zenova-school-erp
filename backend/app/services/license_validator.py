"""
License file validator — runs at application startup.

Validates:
  1. .lic file exists at the standard OS path
  2. RSA signature matches (integrity check)
  3. License has not expired
  4. Hardware fingerprint matches (or is "*" for first activation)

On first activation (* fingerprint), binds the license to current hardware.
"""
import logging
import platform
from datetime import UTC, datetime

from app.core.audit import log_audit
from app.database import SessionLocal
from app.licensing.coreval_wrapper import has_c_extension
from app.licensing.coreval_wrapper import verify_lic_file as c_verify_lic
from app.models.license import License
from app.services.license_authority_client import verify_license_remote_detailed
from app.services.license_crypto import (
    encode_hardware_components,
    get_active_environment,
    get_environment_fingerprint,
    get_fingerprint_components,
    get_lic_file_path,
    get_machine_fingerprint,
    match_fingerprint_components,
    match_hostname,
    read_lic_file,
    verify_license_file,
)
from app.utils.circuit_breaker import CircuitBreaker

logger = logging.getLogger(__name__)


class LicenseValidationResult:
    def __init__(
        self,
        valid: bool,
        restrict: bool = True,
        message: str = "",
        payload: dict | None = None,
    ):
        self.valid = valid
        self.restrict_nfc = restrict
        self.restrict_qr = restrict
        self.restrict_import = restrict
        self.restrict_id_card = restrict
        self.message = message
        self.payload = payload or {}

    def to_dict(self) -> dict:
        return {
            "valid": self.valid,
            "restrict_nfc": self.restrict_nfc,
            "restrict_qr": self.restrict_qr,
            "restrict_import": self.restrict_import,
            "restrict_id_card": self.restrict_id_card,
            "message": self.message,
        }


_license_breaker_validator = CircuitBreaker("license_validator", failure_threshold=3, recovery_timeout=60)


def _check_cloud_license(key: str, fingerprint: str) -> dict:
    """Verify a `.lic` key against the configured license authority.

    Uses the shared client so this path and the runtime validator speak the same
    contract; previously this called the admin-only `/license/verify` route,
    which a school server has no credentials for.
    """

    def _verify():
        result = verify_license_remote_detailed(
            license_key=key,
            machine_fingerprint=fingerprint,
        )
        if result.get("transport_error"):
            raise ConnectionError(result.get("message") or "License authority unreachable")
        return result

    try:
        return _license_breaker_validator.call(_verify)
    except Exception as e:
        return {"valid": False, "message": f"Cannot reach license server: {e}"}


def validate_lic_file() -> LicenseValidationResult:
    """Validate the .lic file on disk. Returns result with restrictions."""
    lic_path = get_lic_file_path()
    lic_content = read_lic_file()
    if lic_content is None:
        logger.warning("No .lic file found at %s", lic_path)
        return LicenseValidationResult(
            valid=False,
            message=f"No license file found at {lic_path}",
        )

    # Try C extension first (anti-monkey-patch)
    if has_c_extension():
        c_result = c_verify_lic(lic_path)
        if c_result != 0:
            logger.warning("C extension verification failed (bad signature)")
            return LicenseValidationResult(
                valid=False,
                message="License file signature verification failed (coreval)",
            )
        logger.info("C extension verification passed")

    # Python-level verification (parses payload for expiry/hostname checks)
    payload = verify_license_file(lic_content)
    if payload is None:
        logger.warning("License file verification failed (bad signature)")
        return LicenseValidationResult(
            valid=False,
            message="License file signature verification failed",
        )

    # Check expiry
    valid_until_str = payload.get("valid_until")
    if valid_until_str:
        try:
            valid_until = datetime.fromisoformat(valid_until_str)
            if valid_until.tzinfo is None:
                valid_until = valid_until.replace(tzinfo=UTC)
            if datetime.now(UTC) > valid_until:
                logger.warning("License expired: %s", valid_until_str)
                return LicenseValidationResult(
                    valid=False,
                    message=f"License expired on {valid_until_str}",
                )
        except (ValueError, TypeError):
            logger.warning("Invalid valid_until format: %s", valid_until_str)
            return LicenseValidationResult(
                valid=False,
                message="Invalid license expiry format",
            )

    # Check hardware / hostname binding
    lic_fingerprint = payload.get("machine_fingerprint", "")
    if lic_fingerprint == "*":
        logger.info("First activation — binding to current hardware")
        _bind_license(payload)
    elif _is_hostname_pattern(lic_fingerprint):
        if not match_hostname(lic_fingerprint):
            logger.warning("Hostname mismatch: pattern=%s current=%s",
                           lic_fingerprint, platform.node())
            return LicenseValidationResult(
                valid=False,
                message=f"Hostname mismatch — license bound to '{lic_fingerprint}'",
            )
        logger.info("Hostname match: %s", lic_fingerprint)
    else:
        db = SessionLocal()
        try:
            record = db.query(License).filter(
                License.school_id == payload.get("school_id"),
            ).first()
            if record and record.hardware_id:
                is_match, match_count, total = match_fingerprint_components(record.hardware_id)
                if not is_match:
                    logger.warning("Hardware fingerprint mismatch: %d/%d components", match_count, total)
                    log_audit(
                        db, "system", "HW_MISMATCH", "licenses",
                        record.id,
                        old_data={"hardware_id": record.hardware_id},
                        new_data={"match_count": match_count, "total": total, "threshold": 0.75},
                        school_id=payload.get("school_id"),
                    )
                    db.commit()
                    return LicenseValidationResult(
                        valid=False,
                        message=f"Hardware fingerprint mismatch — only {match_count}/{total} components matched",
                    )
            else:
                current = get_machine_fingerprint()
                if lic_fingerprint != current:
                    logger.warning("Hardware fingerprint mismatch (exact hash)")
                    return LicenseValidationResult(
                        valid=False,
                        message="Hardware fingerprint mismatch — license bound to different machine",
                    )
        except Exception:
            logger.warning("Exception during license hardware validation")
        finally:
            db.close()

    return LicenseValidationResult(
        valid=True,
        restrict=False,
        message="License is valid",
        payload=payload,
    )


def _bind_license(payload: dict):
    """On first activation, record the hardware fingerprint in DB."""
    db = SessionLocal()
    try:
        record = db.query(License).filter(
            License.school_id == payload.get("school_id"),
        ).first()
        if record and not record.machine_fingerprint:
            env = get_active_environment()
            record.machine_fingerprint = get_environment_fingerprint(env)
            record.hardware_id = encode_hardware_components(get_fingerprint_components())
            record.runtime_environment = env
            log_audit(
                db, "system", "HW_BIND", "licenses",
                record.id,
                new_data={
                    "machine_fingerprint": record.machine_fingerprint,
                    "runtime_environment": env,
                },
                school_id=payload.get("school_id"),
            )
            db.commit()
            logger.info("License bound to hardware (%s): %s", env, record.id)
    except Exception as e:
        logger.error("Failed to bind license: %s", e)
    finally:
        db.close()


def _is_hostname_pattern(fingerprint: str) -> bool:
    """Detect if fingerprint is a hostname pattern rather than a hardware hash."""
    if not fingerprint or fingerprint == "*":
        return False
    if fingerprint.startswith("*.") or fingerprint.endswith("*"):
        return True
    if fingerprint == platform.node():
        return True
    if "*" in fingerprint:
        return True
    return False
