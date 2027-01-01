import binascii
import secrets
import uuid
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.core.audit import log_audit
from app.core.error_codes import ErrorCode
from app.core.exceptions import (
    BadRequestException,
    ConflictException,
    NotFoundException,
)
from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.license import License, LicenseStatus, LicenseType
from app.models.role import Role
from app.models.school import School
from app.models.user import User

# ─── Base58 alphabet (no 0/O/I/l to avoid confusion) ─────────────
BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def base58_encode(data: bytes) -> str:
    """Encode bytes to Base58 string."""
    n = int.from_bytes(data, "big")
    chars = []
    while n > 0:
        n, r = divmod(n, 58)
        chars.append(BASE58_ALPHABET[r])
    # leading zero bytes → '1'
    for b in data:
        if b == 0:
            chars.append("1")
        else:
            break
    return "".join(reversed(chars))


def crc32_checksum(data: str) -> str:
    """Return 8-char CRC-32 hex checksum."""
    return f"{binascii.crc32(data.encode()) & 0xFFFFFFFF:08X}"


def generate_license_key_v2(key_type: str = "M") -> str:
    """Generate a 256-bit license key.
    
    Format: ZNV-{type}-{base58(32 bytes)}-{CRC-32}
    Types: M=Main, B=Branch, O=Owner, T=Trial
    
    256 bits = 2^256 possibilities — cannot be brute-forced.
    """
    if key_type not in ("M", "B", "O", "T"):
        key_type = "M"
    random_bytes = secrets.token_bytes(32)
    b58 = base58_encode(random_bytes)
    cksum = crc32_checksum(b58)
    return f"ZNV-{key_type}-{b58}-{cksum}"


def generate_license_key() -> str:
    """Legacy: 64-bit key. Kept for backward compatibility."""
    segments = []
    for _ in range(4):
        segment = secrets.token_hex(2).upper()
        segments.append(segment)
    return f"ZNV-{segments[0]}-{segments[1]}-{segments[2]}-{segments[3]}"


def verify_license_key_format(key: str) -> bool:
    """Validate license key format.
    
    Accepts:
    - Legacy:    ZNV-XXXX-XXXX-XXXX-XXXX (64-bit)
    - V2:        ZNV-{M|B|O|T}-{base58}-{CRC32} (256-bit)
    - SAL:       SAL-XXXX-XXXX-XXXX (Super Admin License)
    """
    import re
    # SAL format (Super Admin License)
    if re.match(r"^SAL-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$", key):
        return True
    # Legacy format
    if re.match(r"^ZNV-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$", key):
        return True
    # V2 format: ZNV-{M|B|O|T}-{base58 43-44 chars}-{CRC32 8 chars}
    if re.match(r"^ZNV-[MBOT]-[1-9A-HJ-NP-Za-km-z]{43,44}-[A-F0-9]{8}$", key):
        # Verify CRC-32 checksum
        try:
            parts = key.split("-")
            data = parts[2]
            expected_crc = parts[3]
            actual_crc = crc32_checksum(data)
            return actual_crc == expected_crc
        except Exception:
            return False
    return False


def verify_license(db: Session, key: str) -> dict:
    """Verify a license key exists and is valid"""
    if not verify_license_key_format(key):
        return {"valid": False, "message": "Invalid license key format"}

    license_record = db.query(License).filter(License.key == key).first()

    if not license_record:
        return {"valid": False, "message": "License key not found"}

    if license_record.status == LicenseStatus.SUSPENDED:
        return {"valid": False, "message": "License has been suspended"}

    if license_record.status == LicenseStatus.REVOKED:
        return {"valid": False, "message": "License has been revoked"}

    if license_record.status == LicenseStatus.EXPIRED:
        return {"valid": False, "message": "License has expired"}

    from app.core.timeutils import is_past

    if is_past(license_record.valid_until):
        license_record.status = LicenseStatus.EXPIRED
        db.commit()
        return {"valid": False, "message": "License has expired"}

    return {
        "valid": True,
        "license_type": license_record.license_type.value,
        "message": "License key is valid",
    }


def activate_license(db: Session, key: str, school_id: str, user_id: str = None) -> dict:
    """Activate a license for a specific school"""
    license_record = db.query(License).filter(License.key == key).first()

    if not license_record:
        return {"activated": False, "message": "License key not found"}

    if license_record.school_id:
        return {"activated": False, "message": "License already activated for a school"}

    school = db.query(School).filter(School.id == school_id).first()
    if not school:
        return {"activated": False, "message": "School not found"}

    from app.services.license_crypto import bind_license_to_hardware, invalidate_license_cache
    license_record.school_id = school_id
    license_record.status = LicenseStatus.ACTIVE
    bind_license_to_hardware(db, license_record.id)
    invalidate_license_cache()
    log_audit(
        db=db,
        user_id=user_id or "system",
        table_name="licenses",
        record_id=license_record.id,
        action="LICENSE_ACTIVATED",
        new_data={"key": key, "school_id": school_id},
        school_id=school_id,
    )
    db.commit()

    return {"activated": True, "message": "License activated successfully"}


def create_license(
    db: Session,
    key: str,
    license_type: str,
    valid_from: datetime | None = None,
    valid_until: datetime | None = None,
    max_users: str | None = None,
    school_id: str | None = None,
) -> License:
    """Create a new license (SUPER_ADMIN only)"""
    existing = db.query(License).filter(License.key == key).first()
    if existing:
        raise ConflictException("License key already exists", code=ErrorCode.CONFLICT_LICENSE_EXISTS)

    if valid_from is None:
        valid_from = datetime.now(UTC)

    type_enum = LicenseType(license_type.strip().lower())

    license_record = License(
        key=key,
        license_type=type_enum,
        status=LicenseStatus.ACTIVE,
        school_id=school_id,
        valid_from=valid_from,
        valid_until=valid_until,
        max_users=max_users,
    )
    db.add(license_record)
    db.commit()
    db.refresh(license_record)
    return license_record


def update_license_status(db: Session, license_id: str, status: str, user_id: str = None) -> License | None:
    """Update license status (SUPER_ADMIN only)"""
    license_record = db.query(License).filter(License.id == license_id).first()
    if not license_record:
        return None

    old_status = license_record.status.value
    license_record.status = LicenseStatus(status)
    log_audit(
        db=db,
        user_id=user_id or "system",
        table_name="licenses",
        record_id=license_record.id,
        action="LICENSE_STATUS_CHANGED",
        old_data={"status": old_status},
        new_data={"status": status},
        school_id=license_record.school_id,
    )
    db.commit()

    return license_record


def get_license_status(db: Session, school_id: str | None = None) -> License | None:
    """Get current license status for a school or any"""
    query = db.query(License)
    if school_id:
        query = query.filter(License.school_id == school_id)
    return query.order_by(License.created_at.desc()).first()


def create_school(db: Session, name: str, code: str, address: str | None = None,
                  phone: str | None = None, email: str | None = None,
                  logo_url: str | None = None, website: str | None = None,
                  license_key: str | None = None) -> School:
    """Create a new school"""
    existing = db.query(School).filter(School.code == code).first()
    if existing:
        raise ConflictException(f"School code '{code}' already exists", code=ErrorCode.CONFLICT_SCHOOL_EXISTS)

    school = School(
        name=name,
        code=code,
        address=address,
        phone=phone,
        email=email,
        logo_url=logo_url,
        website=website,
    )
    db.add(school)
    db.flush()

    if license_key:
        existing_lic = db.query(License).filter(License.key == license_key).first()
        if existing_lic:
            raise ConflictException("License key already exists", code=ErrorCode.CONFLICT_LICENSE_EXISTS)
        db.add(License(
            key=license_key,
            license_type=LicenseType.MAIN,
            status=LicenseStatus.ACTIVE,
            school_id=school.id,
            valid_from=datetime.now(UTC),
        ))
        school.main_license_key = license_key

    log_audit(
        db=db,
        user_id="system",
        table_name="schools",
        record_id=school.id,
        action="SCHOOL_CREATED",
        new_data={"name": name, "code": code},
        school_id=school.id,
    )
    db.commit()
    db.refresh(school)

    return school


def create_branch(db: Session, school_id: str, name: str, code: str,
                  address: str | None = None, phone: str | None = None,
                  email: str | None = None, logo_url: str | None = None) -> Branch:
    """Create a new branch under a school"""
    school = db.query(School).filter(School.id == school_id).first()
    if not school:
        raise NotFoundException("School not found", code=ErrorCode.NOT_FOUND_SCHOOL)

    branch = Branch(
        name=name,
        code=code,
        address=address,
        phone=phone,
        email=email,
        logo_url=logo_url,
        school_id=school_id,
    )
    db.add(branch)
    db.flush()
    log_audit(
        db=db,
        user_id="system",
        table_name="branches",
        record_id=branch.id,
        action="BRANCH_CREATED",
        new_data={"name": name, "code": code, "school_id": school_id},
        school_id=school_id,
    )
    db.commit()
    db.refresh(branch)

    return branch


def create_setup_admin(db: Session, school_id: str, branch_id: str,
                       full_name: str, email: str, password: str,
                       phone: str | None = None) -> User:
    """Create the first admin user during setup"""
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise ConflictException("Email already registered", code=ErrorCode.CONFLICT_DUPLICATE_EMAIL)

    admin_role = db.query(Role).filter(Role.name == "ADMIN").first()
    if not admin_role:
        raise NotFoundException("ADMIN role not found. Run seed first.", code=ErrorCode.NOT_FOUND_ROLE)

    admin = User(
        email=email,
        hashed_password=get_password_hash(password),
        full_name=full_name,
        phone=phone,
        is_active=True,
        role_id=admin_role.id,
        school_id=school_id,
        branch_id=branch_id,
    )
    db.add(admin)
    db.flush()
    school = db.query(School).filter(School.id == school_id).first()
    if school:
        school.owner_id = admin.id
        school.is_setup_complete = True

    log_audit(
        db=db,
        user_id="system",
        table_name="users",
        record_id=admin.id,
        action="SETUP_ADMIN_CREATED",
        new_data={"email": email, "full_name": full_name, "school_id": school_id},
        school_id=school_id,
    )
    db.commit()
    db.refresh(admin)

    return admin


DEFAULT_ROLES = [
    "SUPER_ADMIN", "ADMIN", "DIRECTOR", "REGISTRAR", "TEACHER",
    "FINANCE", "HR", "INVENTORY", "LIBRARY", "CAFETERIA",
    "AUDITOR", "PARENT", "STUDENT",
]


def ensure_default_roles(db: Session) -> dict[str, str]:
    """Create all default roles if they don't exist. Returns {name: id} map."""
    result = {}
    for name in DEFAULT_ROLES:
        role = db.query(Role).filter(Role.name == name).first()
        if not role:
            role = Role(id=str(uuid.uuid4()), name=name, is_active=True)
            db.add(role)
            db.flush()
        result[name] = role.id
    db.commit()
    return result


def initialize_system(
    db: Session,
    main_key: str,
    branch_key: str,
    school_name: str,
    school_code: str,
    logo_url: str | None = None,
    country: str | None = None,
    region: str | None = None,
    city: str | None = None,
    address: str | None = None,
    phone: str | None = None,
    email: str | None = None,
    timezone: str | None = None,
    admin_full_name: str | None = None,
    admin_email: str | None = None,
    admin_phone: str | None = None,
    admin_password: str | None = None,
) -> dict:
    """Full first-time system initialization. Creates everything."""
    existing_school = db.query(School).filter(School.is_setup_complete == True).first()
    if existing_school:
        return {"success": False, "message": "System already initialized"}

    role_ids = ensure_default_roles(db)

    school = create_school(
        db, name=school_name, code=school_code,
        logo_url=logo_url, address=address, phone=phone, email=email,
    )

    branch = create_branch(
        db, school_id=school.id, name="Main Branch",
        code=f"{school_code}-MAIN", address=address,
        phone=phone, email=email,
    )

    for key in [main_key, branch_key]:
        lic = db.query(License).filter(License.key == key).first()
        if lic:
            lic.school_id = school.id
            lic.status = LicenseStatus.ACTIVE

    if admin_full_name and admin_email and admin_password:
        admin_role = db.query(Role).filter(Role.name == "ADMIN").first()
        admin = User(
            id=str(uuid.uuid4()),
            email=admin_email,
            hashed_password=get_password_hash(admin_password),
            full_name=admin_full_name,
            phone=admin_phone,
            is_active=True,
            role_id=admin_role.id if admin_role else role_ids.get("ADMIN"),
            school_id=school.id,
            branch_id=branch.id,
        )
        db.add(admin)
        db.flush()
        school.owner_id = admin.id
    else:
        admin = None

    from app.services.license_crypto import bind_license_to_hardware, invalidate_license_cache
    for key in [main_key, branch_key]:
        lic = db.query(License).filter(License.key == key).first()
        if lic:
            bind_license_to_hardware(db, lic.id)
    invalidate_license_cache()

    school.is_setup_complete = True
    db.commit()
    db.refresh(school)

    return {
        "success": True,
        "school_id": school.id,
        "branch_id": branch.id,
        "admin_id": admin.id if admin else None,
        "message": "System initialized successfully",
    }


def activate_system(
    db: Session,
    main_key: str,
    school_name: str,
    school_code: str,
    admin_full_name: str,
    admin_email: str,
    admin_password: str,
    admin_phone: str | None = None,
    logo_url: str | None = None,
) -> dict:
    """First-time activation: creates school + admin, links main license (no branch)."""
    existing = db.query(School).filter(School.is_setup_complete == True).first()
    if existing:
        return {"success": False, "message": "System already activated"}

    role_ids = ensure_default_roles(db)

    school = create_school(db, name=school_name, code=school_code, logo_url=logo_url)

    lic = db.query(License).filter(License.key == main_key).first()
    if lic:
        lic.school_id = school.id
        lic.status = LicenseStatus.ACTIVE

    admin_role = db.query(Role).filter(Role.name == "ADMIN").first()
    admin = User(
        id=str(uuid.uuid4()),
        email=admin_email,
        hashed_password=get_password_hash(admin_password),
        full_name=admin_full_name,
        phone=admin_phone,
        is_active=True,
        role_id=admin_role.id if admin_role else role_ids.get("ADMIN"),
        school_id=school.id,
    )
    db.add(admin)
    db.flush()
    school.owner_id = admin.id
    school.is_setup_complete = True
    db.commit()
    db.refresh(school)

    from app.services.license_crypto import bind_license_to_hardware, invalidate_license_cache
    if lic:
        bind_license_to_hardware(db, lic.id)
    invalidate_license_cache()

    return {
        "success": True,
        "school_id": school.id,
        "admin_id": admin.id,
        "message": "System activated successfully",
    }


def _generate_director_employee_id(db: Session) -> str:
    while True:
        eid = f"ZNV-DIR-{secrets.token_hex(3).upper()}"
        if not db.query(User).filter(User.employee_id == eid).first():
            return eid


def create_branch_with_license(
    db: Session,
    school_id: str,
    name: str,
    code: str,
    license_key: str,
    address: str | None = None,
    phone: str | None = None,
    principal: str | None = None,
    logo_url: str | None = None,
    director_full_name: str | None = None,
    director_phone: str | None = None,
    director_email: str | None = None,
    director_national_id: str | None = None,
    director_national_id_photo_url: str | None = None,
) -> Branch:
    """Create a branch with branch license validation.

    When a director full name is given, a DIRECTOR account is created for this
    branch (branch_id = the new branch). The national ID photo must live in the
    private store (private://ids/...) so it can never be served publicly.
    """
    if director_national_id_photo_url and not director_national_id_photo_url.startswith("private://ids/"):
        raise BadRequestException("Director national ID photo must use the private ID store", code=ErrorCode.VALIDATION_GENERIC)
    if director_national_id and not director_national_id_photo_url:
        raise BadRequestException("Director national ID photo is required when a national ID is given", code=ErrorCode.VALIDATION_GENERIC)
    if logo_url and not (logo_url.startswith("/api/v1/uploads/") or logo_url.startswith("/uploads/")):
        raise BadRequestException("Branch logo must be uploaded through the uploads endpoint", code=ErrorCode.VALIDATION_GENERIC)

    result = verify_license(db, license_key)
    if not result["valid"]:
        raise BadRequestException(f"Branch license invalid: {result['message']}", code=ErrorCode.VALIDATION_GENERIC)

    lic = db.query(License).filter(License.key == license_key).first()
    if lic and lic.school_id and lic.school_id != school_id:
        raise ConflictException("Branch license already in use by another school", code=ErrorCode.CONFLICT_LICENSE_EXISTS)
    if lic and lic.branch_id:
        raise ConflictException("Branch license already in use by another branch", code=ErrorCode.CONFLICT_LICENSE_EXISTS)

    branch = create_branch(
        db, school_id=school_id, name=name, code=code,
        address=address, phone=phone, logo_url=logo_url,
    )

    if lic:
        lic.branch_id = branch.id
        lic.school_id = school_id

    if director_full_name:
        director_role = db.query(Role).filter(Role.name == "DIRECTOR").first()
        if not director_role:
            raise BadRequestException("DIRECTOR role not found", code=ErrorCode.VALIDATION_GENERIC)

        email = (director_email or "").strip().lower()
        if not email:
            school = db.query(School).filter(School.id == school_id).first()
            domain = (school.code if school else "school").lower().replace(" ", "")
            email = f"director.{code.lower()}@{domain}.zenova.local"
        if db.query(User).filter(User.email == email).first():
            raise ConflictException("A user with this email already exists", code=ErrorCode.CONFLICT_DUPLICATE_EMAIL)

        temp_password = secrets.token_urlsafe(9) + "Aa1!"
        director = User(
            id=str(uuid.uuid4()),
            email=email,
            employee_id=_generate_director_employee_id(db),
            hashed_password=get_password_hash(temp_password),
            full_name=director_full_name.strip(),
            phone=director_phone or None,
            national_id=director_national_id or None,
            national_id_photo_url=director_national_id_photo_url or None,
            role_id=director_role.id,
            school_id=school_id,
            branch_id=branch.id,
            is_active=True,
            is_superuser=False,
            must_change_password=True,
        )
        db.add(director)
        branch.__dict__["director_id"] = director.id
        branch.__dict__["director_full_name"] = director.full_name
        branch.__dict__["director_email"] = director.email
        branch.__dict__["director_employee_id"] = director.employee_id
        branch.__dict__["director_temporary_password"] = temp_password

    db.commit()
    branch = db.query(Branch).filter(Branch.id == branch.id).first()
    if director_full_name:
        branch.__dict__["director_id"] = director.id
        branch.__dict__["director_full_name"] = director.full_name
        branch.__dict__["director_email"] = director.email
        branch.__dict__["director_employee_id"] = director.employee_id
        branch.__dict__["director_temporary_password"] = temp_password

    return branch


def get_setup_status(db: Session, school_id: str) -> dict:
    """Get setup wizard completion status"""
    school = db.query(School).filter(School.id == school_id).first()
    if not school:
        return {
            "license_verified": False,
            "school_created": False,
            "branch_created": False,
            "admin_created": False,
            "setup_complete": False,
        }

    branch = db.query(Branch).filter(Branch.school_id == school_id).first()
    admin = db.query(User).filter(
        User.school_id == school_id,
        User.role.has(name="ADMIN"),
    ).first()

    return {
        "license_verified": True,
        "school_created": True,
        "branch_created": branch is not None,
        "admin_created": admin is not None,
        "setup_complete": school.is_setup_complete,
    }
