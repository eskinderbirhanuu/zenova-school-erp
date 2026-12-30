import uuid
import secrets
import logging
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas.installer import (
    InstallerStatusResponse, WhoAmIResponse,
    InitializeSuperAdminRequest, InitializeSuperAdminResponse,
    InitializeMainRequest, InitializeMainResponse,
    InitializeBranchRequest, InitializeBranchResponse,
)
from app.services import license_service
from app.services.license_crypto import bind_license_to_hardware, invalidate_license_cache
from app.core import server_identity
from app.api.v1.deps import rate_limit as _rate_limit
from app.config import settings

logger = logging.getLogger(__name__)

INSTALLER_STATUS_LIMIT = _rate_limit("installer_status", limit=60, window_seconds=60)
INSTALLER_INIT_LIMIT = _rate_limit("installer_init", limit=3, window_seconds=3600)
CONNECT_VPS_LIMIT = _rate_limit("connect_vps", limit=10, window_seconds=300)
from app.core.security import get_password_hash
from app.services.watermark import watermark_seed_data, set_school_watermark
from app.models.server import ServerIdentity, ServerRole
from app.models.school import School
from app.models.branch import Branch
from app.models.license import License, LicenseType, LicenseStatus
from app.models.user import User
from app.models.role import Role
from app.core.security import get_password_hash
from app.services.watermark import watermark_seed_data, set_school_watermark

_roles_seeded = False

def _ensure_roles(db: Session):
    global _roles_seeded
    if not _roles_seeded:
        license_service.ensure_default_roles(db)
        _roles_seeded = True

router = APIRouter(tags=["installer"])


class ConnectVpsRequest(BaseModel):
    vps_url: str
    school_id: str
    main_license: str


class ConnectVpsResponse(BaseModel):
    success: bool
    message: str


def _validate_vps_url(url: str) -> bool:
    """Validate VPS URL to prevent SSRF attacks (including DNS rebinding).
    
    Resolves the hostname and checks every returned IP against private/loopback ranges.
    """
    from urllib.parse import urlparse
    
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https"):
            return False
        
        hostname = parsed.hostname
        if not hostname:
            return False
        
        if hostname.lower() in ("localhost", "127.0.0.1", "::1", "0.0.0.0"):
            return False
        
        ips = _resolve_non_private_ips(hostname)
        if ips is None:
            return False
        
        return True
    except Exception:
        logger.warning("Hostname reachability check failed", exc_info=True)
        return False


def _resolve_non_private_ips(hostname: str) -> list[str] | None:
    """Resolve a hostname to IPs. Returns list of public IPs, or None if any IP is private/reserved."""
    import socket
    from ipaddress import ip_address, AddressValueError
    
    try:
        addrs = socket.getaddrinfo(hostname, None)
        resolved = set()
        for family, _, _, _, sockaddr in addrs:
            ip = sockaddr[0]
            resolved.add(ip)
        
        for ip_str in resolved:
            addr = ip_address(ip_str)
            if addr.is_private or addr.is_loopback or addr.is_reserved or addr.is_multicast:
                return None
        
        return list(resolved)
    except (socket.gaierror, AddressValueError, ValueError, OSError):
        return None


def _generate_employee_id(db: Session, role_prefix: str) -> str:
    while True:
        eid = f"ZNV-{role_prefix}-{secrets.token_hex(3).upper()}"
        exists = db.query(User).filter(User.employee_id == eid).first()
        if not exists:
            return eid


@router.get("/installer/status", response_model=InstallerStatusResponse)
def installer_status(db: Session = Depends(get_db), _=Depends(INSTALLER_STATUS_LIMIT)):
    identity = server_identity.get_server_identity()
    school = db.query(School).filter(School.is_setup_complete == True).first()
    has_master = bool(settings.master_setup_key)
    return InstallerStatusResponse(
        server_identity_exists=identity is not None,
        server_role=identity["server_role"] if identity else None,
        setup_complete=school.is_setup_complete if school else False,
        school_name=school.name if school else None,
        has_master_key=has_master,
    )


class LicenseVerifyRequest(BaseModel):
    license_key: str
    school_id: str | None = None
    school_code: str | None = None


class LicenseVerifyResponse(BaseModel):
    valid: bool
    license_type: str | None = None
    status: str | None = None
    valid_until: str | None = None
    max_users: int | None = None
    message: str = ""
    school_name: str | None = None
    school_code: str | None = None


def _authority_base() -> str:
    """Configured license-authority base URL, or "" when none is configured.

    Loopback URLs are dev setups with no authority to ask, matching the
    behaviour the installer has always had.
    """
    url = (settings.license_server_url or "").strip().rstrip("/")
    if not url or "localhost" in url or "127.0.0.1" in url:
        return ""
    return url


def _normalise_remote(body: dict) -> dict:
    """Unify the authority response shapes into one dict.

    The canonical contract (org backend / standalone license-server) spells
    expiry ``valid_until`` and seats ``max_users``; the Control Center's
    validate-public contract spells them ``expires_at`` / ``seats`` (plan
    instead of license_type). Callers only care about the facts.
    """
    result = dict(body)
    if not result.get("license_type") and result.get("plan"):
        result["license_type"] = result["plan"]
    if not result.get("valid_until") and result.get("expires_at"):
        result["valid_until"] = result["expires_at"]
    if result.get("max_users") is None and result.get("seats") is not None:
        result["max_users"] = result["seats"]
    if not result.get("school_code") and result.get("code"):
        result["school_code"] = result["code"]
    return result


def _remote_verify_license(license_key: str, school_code: str = "") -> dict | None:
    """Ask the configured license authority whether ``license_key`` is valid.

    Tries the canonical contract first — ``POST /api/v1/license/school-verify``
    (org-mode ZENOVA backend or the standalone license-server, the same
    contract the runtime validator in ``license_crypto`` uses) — then the
    Control Center contract (``POST /api/v1/licenses/validate-public``).

    Returns a normalised dict when an authority answered (even with
    ``valid: False`` — that is an authoritative rejection), or ``None`` when
    no authority is configured or none could be reached. Callers must treat
    ``None`` as a transport failure, never as a validation decision.

    The canonical payload deliberately sends ``machine_fingerprint: None``:
    the standalone license-server binds the fingerprint on first verify, and
    the browser installer has no real fingerprint to offer yet.
    """
    base = _authority_base()
    if not base:
        return None

    attempts = (
        (
            f"{base}/api/v1/license/school-verify",
            {
                "key": license_key,
                "machine_fingerprint": None,
                "tpm_sealed": None,
                "environment": None,
            },
        ),
        (
            f"{base}/api/v1/licenses/validate-public",
            {
                "license_key": license_key,
                "school_id": school_code or "",
                "domain": school_code or "",
            },
        ),
    )

    last_status = ""
    for url, payload in attempts:
        try:
            with httpx.Client(timeout=10.0) as client:
                response = client.post(url, json=payload, timeout=10.0)
        except Exception as exc:
            # Transport failure: the next contract lives on the same host.
            logger.warning("License authority unreachable at %s (%s)", url, type(exc).__name__)
            return None

        if response.status_code == 200:
            try:
                body = response.json()
            except ValueError:
                last_status = f"{url}: invalid JSON"
                continue
            if isinstance(body, dict):
                return _normalise_remote(body)
            last_status = f"{url}: unexpected response shape"
            continue

        # 404 = this deployment does not serve that contract — try the next.
        last_status = f"{url}: HTTP {response.status_code}"
        logger.debug("License authority contract unavailable at %s: HTTP %s", url, response.status_code)

    logger.warning(
        "No license authority contract answered at %s (%s). LICENSE_SERVER_URL "
        "must point at an org-mode ZENOVA server or a license-server serving "
        "POST /api/v1/license/school-verify.",
        base,
        last_status or "no response",
    )
    return None


def _provision_from_authority(db: Session, school_code: str, license_key: str):
    """Create the school and license rows for a key issued by the authority.

    On a fresh install neither row exists in this database yet — the school
    was registered and licensed on the authority, and this server is given
    only its school code and licence key. Ask the authority for the license
    facts (type, expiry, seats, school name) and write the two rows before
    the normal install steps run.

    Returns ``(school, message, http_status)``; ``school`` is None when the
    installation must stop, and ``message``/``http_status`` say why. Rows are
    flushed, not committed — the caller writes the identity and admin account
    in the same transaction, so a later failure leaves no orphan rows.
    """
    remote = _remote_verify_license(license_key, school_code)
    if remote is None:
        return None, (
            "Licence authority unreachable. Check LICENSE_SERVER_URL on this server "
            "(it must serve POST /api/v1/license/school-verify) and its network access."
        ), status.HTTP_503_SERVICE_UNAVAILABLE
    if not remote.get("valid"):
        return None, remote.get("message") or "License validation failed", status.HTTP_400_BAD_REQUEST

    remote_type = (remote.get("license_type") or "").strip().lower()
    if remote_type and remote_type != LicenseType.MAIN.value:
        return None, "Not a MAIN license", status.HTTP_400_BAD_REQUEST

    remote_code = (remote.get("school_code") or "").strip()
    if remote_code and remote_code.lower() != school_code.strip().lower():
        return None, "License does not belong to this school", status.HTTP_400_BAD_REQUEST

    school = db.query(School).filter(
        (School.id == school_code) | (School.code == school_code),
        School.deleted_at.is_(None)
    ).first()
    if not school:
        school = School(
            id=str(uuid.uuid4()),
            name=((remote.get("school_name") or "").strip() or school_code.strip()),
            code=school_code.strip(),
            is_setup_complete=False,
        )
        db.add(school)
        db.flush()

    lic = db.query(License).filter(License.key == license_key).first()
    if lic and lic.status in (LicenseStatus.SUSPENDED, LicenseStatus.REVOKED, LicenseStatus.EXPIRED):
        return None, f"License has been {lic.status.value}", status.HTTP_400_BAD_REQUEST
    if not lic:
        parsed_until = None
        valid_until = remote.get("valid_until")
        if valid_until:
            try:
                parsed_until = datetime.fromisoformat(str(valid_until).replace("Z", "+00:00"))
            except ValueError:
                logger.warning("Authority returned an unparseable valid_until: %r", valid_until)
        max_users = remote.get("max_users")
        lic = License(
            key=license_key,
            license_type=LicenseType.MAIN,
            status=LicenseStatus.ACTIVE,
            school_id=school.id,
            valid_from=datetime.now(timezone.utc),
            valid_until=parsed_until,
            max_users=int(max_users) if isinstance(max_users, (int, float)) else None,
        )
        db.add(lic)
    elif not lic.school_id:
        lic.school_id = school.id
    db.flush()
    return school, "", status.HTTP_200_OK


@router.post("/installer/verify-license", response_model=LicenseVerifyResponse)
def installer_verify_license(data: LicenseVerifyRequest, db: Session = Depends(get_db)):
    """Verify a license key for school setup.

    Asks the configured license authority first (canonical
    ``license/school-verify`` contract, then the Control Center contract);
    when no authority is configured or none answers, validates against the
    local license table (pre-seeded installs). If an authority is configured
    but unreachable and the local table does not know the key either, the
    failure is reported as an authority problem instead of a misleading
    "key not found".
    """
    school_code = data.school_code or data.school_id or ""
    remote = _remote_verify_license(data.license_key, school_code)
    if remote is not None:
        if remote.get("valid") and remote.get("school_code") \
                and str(remote["school_code"]).lower() != school_code.lower():
            return LicenseVerifyResponse(
                valid=False,
                message="License does not belong to this school",
            )
        return LicenseVerifyResponse(
            valid=bool(remote.get("valid")),
            license_type=remote.get("license_type"),
            status=remote.get("status"),
            valid_until=remote.get("valid_until"),
            max_users=remote.get("max_users"),
            message=remote.get("message") or (
                "License is valid" if remote.get("valid") else "License validation failed"
            ),
            school_name=remote.get("school_name"),
            school_code=remote.get("school_code"),
        )

    # Fallback to local verification
    result = license_service.verify_license(db, data.license_key)
    if not result["valid"]:
        if _authority_base():
            return LicenseVerifyResponse(
                valid=False,
                message=(
                    "Licence authority unreachable. Check LICENSE_SERVER_URL on this server "
                    "(it must serve POST /api/v1/license/school-verify) and its network access."
                ),
            )
        return LicenseVerifyResponse(
            valid=False,
            message=result.get("message", "License validation failed"),
        )
    
    # Get license details
    lic = db.query(License).filter(License.key == data.license_key).first()
    school = None
    if lic and lic.school_id:
        school = db.query(School).filter(School.id == lic.school_id).first()
    
    return LicenseVerifyResponse(
        valid=True,
        license_type=result.get("license_type"),
        status="active",
        valid_until=lic.valid_until.isoformat() if lic and lic.valid_until else None,
        max_users=lic.max_users if lic else None,
        message="License is valid",
        school_name=school.name if school else None,
        school_code=school.code if school else None,
    )


@router.post("/installer/initialize-super-admin", response_model=InitializeSuperAdminResponse, status_code=status.HTTP_201_CREATED)
def installer_init_super_admin(data: InitializeSuperAdminRequest, db: Session = Depends(get_db), _=Depends(INSTALLER_INIT_LIMIT)):
    _ensure_roles(db)

    if server_identity.is_already_registered():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Server already registered")

    if not settings.master_setup_key:
        raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED,
                            detail="Master setup key not configured. Set MASTER_SETUP_KEY in .env")
    if data.master_setup_key != settings.master_setup_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid master setup key")

    result = license_service.verify_license(db, data.super_admin_license)
    if not result["valid"]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Super admin license validation failed")

    lic = db.query(License).filter(License.key == data.super_admin_license).first()
    if lic and lic.license_type != LicenseType.SUPER_ADMIN:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Not a SUPER_ADMIN license")
    if lic and lic.machine_fingerprint:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="License already bound to another server")

    role = db.query(Role).filter(Role.name == "SUPER_ADMIN").first()
    if not role:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="SUPER_ADMIN role not found")

    eid = _generate_employee_id(db, "SUP")
    admin = User(
        id=str(uuid.uuid4()),
        email=data.email,
        employee_id=eid,
        hashed_password=get_password_hash(data.password),
        full_name="IGA Super Admin",
        role_id=role.id,
        is_active=True,
        is_superuser=True,
    )
    db.add(admin)
    db.flush()

    sid = server_identity.generate_server_id()
    identity = ServerIdentity(
        server_id=sid,
        fingerprint_sha256=data.fingerprint,
        server_role=ServerRole.SUPER_ADMIN,
        is_trusted=True,
    )
    db.add(identity)

    if lic:
        lic.status = LicenseStatus.ACTIVE
        bind_license_to_hardware(db, lic.id)

    server_identity.save_server_identity(sid, "SUPER_ADMIN")
    invalidate_license_cache()
    db.commit()

    return InitializeSuperAdminResponse(
        success=True, server_id=sid, email=data.email,
        message="Super admin server activated successfully",
    )


@router.post("/installer/initialize-main", response_model=InitializeMainResponse, status_code=status.HTTP_201_CREATED)
def installer_init_main(data: InitializeMainRequest, db: Session = Depends(get_db), _=Depends(INSTALLER_INIT_LIMIT)):
    _ensure_roles(db)

    if server_identity.is_already_registered():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Server already registered")

    school = db.query(School).filter(
        (School.id == data.school_id) | (School.code == data.school_id),
        School.deleted_at.is_(None)
    ).first()

    result = license_service.verify_license(db, data.main_license)
    if not school or not result["valid"]:
        # Fresh install: the school and license rows do not exist in this
        # database yet (or the key is unknown locally). Ask the authority
        # that issued the key and provision the missing rows from its answer;
        # pre-seeded installs keep the purely local path above unchanged.
        school, provision_message, provision_status = _provision_from_authority(
            db, data.school_id, data.main_license
        )
        if school is None:
            raise HTTPException(status_code=provision_status, detail=provision_message)

    lic = db.query(License).filter(License.key == data.main_license).first()
    if lic and lic.license_type != LicenseType.MAIN:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Not a MAIN license")
    if lic and lic.machine_fingerprint:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="License already bound to another server")

    sid = server_identity.generate_server_id()
    identity = ServerIdentity(
        server_id=sid,
        school_id=school.id,
        fingerprint_sha256=data.fingerprint,
        server_role=ServerRole.MAIN_SCHOOL,
        is_trusted=True,
    )
    db.add(identity)

    if lic:
        lic.school_id = school.id
        lic.status = LicenseStatus.ACTIVE
        bind_license_to_hardware(db, lic.id)
        school.main_license_key = data.main_license

    admin_role = db.query(Role).filter(Role.name == "ADMIN").first()
    if not admin_role:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="ADMIN role not found")

    eid = _generate_employee_id(db, "ADM")
    admin_user = User(
        id=str(uuid.uuid4()),
        email=data.admin_email,
        employee_id=eid,
        hashed_password=get_password_hash(data.admin_password),
        full_name="School Administrator",
        role_id=admin_role.id,
        school_id=school.id,
        is_active=True,
        is_superuser=False,
    )
    db.add(admin_user)

    school.is_setup_complete = True
    server_identity.save_server_identity(sid, "MAIN_SCHOOL", school.id)
    invalidate_license_cache()
    set_school_watermark(school.id, school.name)
    watermark_seed_data(db, school.id)
    db.commit()

    return InitializeMainResponse(
        success=True, server_id=sid, school_id=school.id,
        admin_email=data.admin_email,
        message="Main school server activated successfully",
    )


@router.post("/installer/initialize-branch", response_model=InitializeBranchResponse, status_code=status.HTTP_201_CREATED)
def installer_init_branch(data: InitializeBranchRequest, db: Session = Depends(get_db), _=Depends(INSTALLER_INIT_LIMIT)):
    _ensure_roles(db)

    if server_identity.is_already_registered():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Server already registered")

    school = db.query(School).filter(
        (School.id == data.school_id) | (School.code == data.school_id),
        School.deleted_at.is_(None)
    ).first()
    if not school:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="School not found")

    branch = db.query(Branch).filter(
        Branch.id == data.branch_id,
        Branch.school_id == school.id,
        Branch.deleted_at.is_(None)
    ).first()
    if not branch:
        branch = db.query(Branch).filter(
            Branch.code == data.branch_id,
            Branch.school_id == school.id,
            Branch.deleted_at.is_(None)
        ).first()
    if not branch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Branch not found")

    result = license_service.verify_license(db, data.branch_license)
    if not result["valid"]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Branch license validation failed")

    lic = db.query(License).filter(License.key == data.branch_license).first()
    if lic and lic.branch_id:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="License already bound to another branch")

    parent = db.query(ServerIdentity).filter(
        ServerIdentity.school_id == school.id,
        ServerIdentity.server_role == ServerRole.MAIN_SCHOOL
    ).first()

    sid = server_identity.generate_server_id()
    identity = ServerIdentity(
        server_id=sid,
        school_id=school.id,
        branch_id=branch.id,
        parent_server_id=parent.server_id if parent else None,
        fingerprint_sha256=data.fingerprint,
        server_role=ServerRole.BRANCH,
        vps_url=data.vps_url or None,
    )
    db.add(identity)

    if lic:
        lic.branch_id = branch.id
        lic.school_id = school.id
        lic.status = LicenseStatus.ACTIVE
        bind_license_to_hardware(db, lic.id)
        branch.branch_license_key = data.branch_license

    admin_email = None
    if data.admin_email and data.admin_password:
        admin_role = db.query(Role).filter(Role.name == "ADMIN").first()
        if admin_role:
            eid = _generate_employee_id(db, "ADM")
            admin_user = User(
                id=str(uuid.uuid4()),
                email=data.admin_email,
                employee_id=eid,
                hashed_password=get_password_hash(data.admin_password),
                full_name="Branch Administrator",
                role_id=admin_role.id,
                school_id=school.id,
                branch_id=branch.id,
                is_active=True,
                is_superuser=False,
            )
            db.add(admin_user)
            admin_email = data.admin_email

    server_identity.save_server_identity(sid, "BRANCH", school.id, branch.id)
    invalidate_license_cache()
    db.commit()

    return InitializeBranchResponse(
        success=True, server_id=sid, branch_id=branch.id,
        admin_email=admin_email,
        message="Branch server activated successfully",
    )


@router.get("/installer/whoami", response_model=WhoAmIResponse)
def installer_whoami():
    identity = server_identity.get_server_identity()
    if not identity:
        return WhoAmIResponse(
            is_super_admin=False, is_main_school=False,
            is_branch=False, server_role=None,
        )
    role = identity.get("server_role")
    return WhoAmIResponse(
        is_super_admin=role == "SUPER_ADMIN",
        is_main_school=role == "MAIN_SCHOOL",
        is_branch=role == "BRANCH",
        server_role=role,
    )


@router.post("/installer/connect-vps", response_model=ConnectVpsResponse)
def connect_vps(data: ConnectVpsRequest, db: Session = Depends(get_db), _=Depends(CONNECT_VPS_LIMIT)):
    if not _validate_vps_url(data.vps_url):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, 
            detail="Invalid VPS URL. Must be a public http:// or https:// URL."
        )

    identity = server_identity.get_server_identity()
    if not identity:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Server not registered. Run installer first.")

    server_role = identity.get("server_role")
    if server_role not in ("MAIN_SCHOOL", "BRANCH"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only school servers can connect to VPS")

    school = db.query(School).filter(
        (School.id == data.school_id) | (School.code == data.school_id),
        School.deleted_at.is_(None)
    ).first()
    if not school:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="School not found")

    lic = db.query(License).filter(License.key == data.main_license).first()
    if not lic or lic.status != LicenseStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or inactive license")

    sid = identity.get("server_id")
    server_ident = db.query(ServerIdentity).filter(
        ServerIdentity.server_id == sid
    ).first()

    if server_ident:
        server_ident.vps_url = data.vps_url
        server_ident.sync_enabled = True
        db.commit()

    return ConnectVpsResponse(
        success=True,
        message=f"VPS connected successfully at {data.vps_url}. Sync will begin shortly.",
    )
