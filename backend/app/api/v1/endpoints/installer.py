import hmac
import logging
import secrets
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.v1.deps import rate_limit as _rate_limit
from app.config import settings
from app.core import server_identity
from app.database import get_db
from app.schemas.installer import (
    InitializeBranchRequest,
    InitializeBranchResponse,
    InitializeMainRequest,
    InitializeMainResponse,
    InitializeSuperAdminRequest,
    InitializeSuperAdminResponse,
    InstallerStatusResponse,
    WhoAmIResponse,
)
from app.services import license_service
from app.services.license_authority_client import verify_license_remote
from app.services.license_crypto import bind_license_to_hardware, invalidate_license_cache
from app.services.sync_service import _validate_vps_url_at_connect

logger = logging.getLogger(__name__)

INSTALLER_STATUS_LIMIT = _rate_limit("installer_status", limit=60, window_seconds=60)
INSTALLER_INIT_LIMIT = _rate_limit("installer_init", limit=3, window_seconds=3600)
CONNECT_VPS_LIMIT = _rate_limit("connect_vps", limit=10, window_seconds=300)
from app.core.security import get_password_hash, validate_privileged_password
from app.models.branch import Branch
from app.models.license import License, LicenseStatus, LicenseType
from app.models.role import Role
from app.models.school import School
from app.models.server import ServerIdentity, ServerRole
from app.models.user import User
from app.services.watermark import set_school_watermark, watermark_seed_data

_roles_seeded = False


def _require_strong_password(password: str, who: str) -> None:
    """Installer-created accounts use the privileged password policy (ZEN-017:
    the installer used to hash whatever arrived, so "1" became a super-admin
    password). Checked before any DB write, so a rejected install leaves no
    half-created user or bound licence behind.
    """
    valid, message = validate_privileged_password(password)
    if not valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{who} password rejected: {message}",
        )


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


def _provision_from_authority(db: Session, school_code: str, license_key: str):
    """Create the school and licence rows for a key issued by the authority.

    A school is registered and licensed in the Control Center, then installed
    here with only its school code and licence key. Neither row exists in this
    database yet, so the authority that issued the key is asked for the licence
    facts (type, expiry, seats, school name) and the two rows are written before
    the normal install steps run.

    Returns ``(school, message)``. ``school`` is None when the installation must
    stop; ``message`` then says why.
    """
    remote = verify_license_remote(
        license_key=license_key,
        school_code=school_code,
        school_id=school_code,
        timeout=10.0,
    )
    if remote is None:
        return None, (
            "Licence authority unreachable. Check LICENSE_SERVER_URL on this server "
            "and its network access."
        )
    if not remote.get("valid"):
        return None, remote.get("message") or "License validation failed"

    remote_type = (remote.get("license_type") or "").lower()
    if remote_type and remote_type != LicenseType.MAIN.value:
        return None, "Not a MAIN license"

    remote_code = (remote.get("school_code") or "").strip()
    if remote_code and remote_code.lower() != school_code.strip().lower():
        return None, "License does not belong to this school"

    school = db.query(School).filter(
        (School.id == school_code) | (School.code == school_code),
        School.deleted_at.is_(None),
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
    if not lic:
        valid_until = remote.get("valid_until")
        parsed_until = None
        if valid_until:
            try:
                parsed_until = datetime.fromisoformat(str(valid_until).replace("Z", "+00:00"))
            except ValueError:
                logger.warning("Authority returned an unparseable valid_until: %r", valid_until)
        lic = License(
            key=license_key,
            license_type=LicenseType.MAIN,
            status=LicenseStatus.ACTIVE,
            school_id=school.id,
            valid_from=datetime.now(UTC),
            valid_until=parsed_until,
            max_users=remote.get("max_users"),
        )
        db.add(lic)
    elif not lic.school_id:
        lic.school_id = school.id
    # Flush, not commit: the install writes the identity and the admin account in
    # the same transaction, so a failure after this point must leave no orphan
    # school or licence behind.
    db.flush()
    return school, ""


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


@router.post("/installer/verify-license", response_model=LicenseVerifyResponse)
def installer_verify_license(data: LicenseVerifyRequest, db: Session = Depends(get_db)):
    """Verify a license key for school setup.

    Asks the configured license authority first (the same client the runtime
    validator uses, so both agree on which contract to speak); when no authority
    answers — an offline install, or one whose server has not been pointed at an
    authority yet — the key is validated against the local licence table.
    """
    license_server_url = settings.license_server_url

    # Local/loopback URLs are dev setups with no authority to ask.
    if license_server_url and "localhost" not in license_server_url and "127.0.0.1" not in license_server_url:
        try:
            remote = verify_license_remote(
                license_key=data.license_key,
                # The installer asks for the school code; send it to the
                # authority so a key bound to another school is rejected.
                school_code=data.school_code or data.school_id,
                school_id=data.school_id,
                timeout=10.0,
            )
            if remote is not None:
                return LicenseVerifyResponse(
                    valid=bool(remote.get("valid")),
                    license_type=remote.get("license_type"),
                    status=remote.get("status"),
                    valid_until=remote.get("valid_until"),
                    max_users=remote.get("max_users"),
                    message=remote.get("message") or "",
                    school_name=remote.get("school_name"),
                    school_code=remote.get("school_code"),
                )
            logger.warning(
                "No license authority contract answered at %s; validating locally",
                license_server_url,
            )
        except Exception as e:
            logger.warning(f"Remote license verification failed, falling back to local: {e}")

    # Fallback to local verification
    result = license_service.verify_license(db, data.license_key)
    if not result["valid"]:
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
    _require_strong_password(data.password, "Super admin")
    _ensure_roles(db)

    if server_identity.is_already_registered():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Server already registered")

    if not settings.master_setup_key:
        raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED,
                            detail="Master setup key not configured. Set MASTER_SETUP_KEY in .env")
    # Constant-time comparison prevents a remote timing side-channel from
    # recovering the master setup key character-by-character.
    if not hmac.compare_digest(data.master_setup_key.encode(), settings.master_setup_key.encode()):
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
        # Server-computed identity (G-2): the installer UI used to send
        # "installer-<Date.now()>" as its fingerprint, so the DB stored a
        # client-side timestamp placeholder instead of a hardware identity.
        # The client value is kept in the schema for API compatibility but is
        # never trusted here.
        fingerprint_sha256=server_identity.generate_fingerprint(),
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
    _require_strong_password(data.admin_password, "School admin")
    _ensure_roles(db)

    if server_identity.is_already_registered():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Server already registered")

    school = db.query(School).filter(
        (School.id == data.school_id) | (School.code == data.school_id),
        School.deleted_at.is_(None)
    ).first()

    result = license_service.verify_license(db, data.main_license)
    if not school or not result["valid"]:
        # A school created and licensed in the Control Center reaches a fresh
        # server with no local school row and no local licence row. Provision
        # both from the authority that issued the key, then verify locally.
        school, provision_message = _provision_from_authority(
            db, data.school_id, data.main_license
        )
        if school is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=provision_message or "License validation failed",
            )
        # The authority that issued this key is the operator's Control Center.
        # Remember it: without the URL the school never reports in, so a
        # suspension there could not reach it.
        if not (settings.control_center_url or "").strip():
            try:
                from app.services.control_center_service import remember_control_center
                remember_control_center(settings.license_server_url)
            except Exception:  # never block an install on this
                logger.warning("Could not record the Control Center URL", exc_info=True)
        result = license_service.verify_license(db, data.main_license)

    if not result["valid"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result.get("message") or "License validation failed",
        )

    lic = db.query(License).filter(License.key == data.main_license).first()
    if lic and lic.license_type != LicenseType.MAIN:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Not a MAIN license")
    if lic and lic.machine_fingerprint:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="License already bound to another server")

    sid = server_identity.generate_server_id()
    identity = ServerIdentity(
        server_id=sid,
        school_id=school.id,
        # G-2: server-computed identity, not the client placeholder (see the
        # SUPER_ADMIN site above); matches the /data/server_id.json value.
        fingerprint_sha256=server_identity.generate_fingerprint(),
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
    if data.admin_password:
        # A password without an email was silently discarded before; reject it
        # instead of accepting a credential that creates nothing.
        if not data.admin_email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Admin email is required when an admin password is provided",
            )
        _require_strong_password(data.admin_password, "Branch admin")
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
        # G-2: server-computed identity, not the client placeholder.
        fingerprint_sha256=server_identity.generate_fingerprint(),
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
    try:
        _validate_vps_url_at_connect(data.vps_url)
    except RuntimeError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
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
