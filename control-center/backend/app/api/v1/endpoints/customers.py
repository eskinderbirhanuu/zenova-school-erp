from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import verify_token
from app.database import get_db
from app.models.customer import Customer
from app.models.license import License, LicenseType, LicenseStatus
from app.schemas.customer import (
    CustomerCreate,
    CustomerListResponse,
    CustomerResponse,
    CustomerUpdate,
    SchoolCreateWithLicense,
    SchoolCreateWithLicenseResponse,
)
from app.services.license_server_service import generate_license_on_server
from app.services.audit import record_audit
import asyncio

router = APIRouter()


@router.get("", response_model=CustomerListResponse)
def list_customers(search: str = "", skip: int = 0, limit: int = 50, db: Session = Depends(get_db), _admin: dict = Depends(verify_token)):
    query = db.query(Customer)
    if search:
        query = query.filter(Customer.name.ilike(f"%{search}%") | Customer.domain.ilike(f"%{search}%"))
    total = query.count()
    items = query.order_by(Customer.created_at.desc()).offset(skip).limit(limit).all()
    return CustomerListResponse(total=total, items=items)


@router.post("", response_model=CustomerResponse)
def create_customer(data: CustomerCreate, db: Session = Depends(get_db), _admin: dict = Depends(verify_token)):
    existing = db.query(Customer).filter(Customer.domain == data.domain).first()
    if existing:
        raise HTTPException(status_code=400, detail="Domain already registered")
    if data.school_code:
        existing_code = db.query(Customer).filter(Customer.school_code == data.school_code).first()
        if existing_code:
            raise HTTPException(status_code=400, detail="School code already registered")
    customer = Customer(**data.model_dump())
    db.add(customer)
    db.commit()
    db.refresh(customer)
    record_audit(db, "school.create", "school", customer.id,
                 detail=f"name={customer.name} school_code={customer.school_code or ''}")
    db.commit()
    return customer


@router.post("/school-with-license", response_model=SchoolCreateWithLicenseResponse)
def create_school_with_license(data: SchoolCreateWithLicense, db: Session = Depends(get_db), _admin: dict = Depends(verify_token)):
    """Create a school and generate a license in a single atomic operation."""
    # Check domain uniqueness
    existing = db.query(Customer).filter(Customer.domain == data.domain).first()
    if existing:
        raise HTTPException(status_code=400, detail="Domain already registered")
    
    # Check school code uniqueness
    if data.school_code:
        existing_code = db.query(Customer).filter(Customer.school_code == data.school_code).first()
        if existing_code:
            raise HTTPException(status_code=400, detail="School code already registered")
    
    # Create the school
    school_data = data.model_dump(exclude={"license_type", "plan", "seats", "expires_at", "notes"})
    school = Customer(**school_data)
    db.add(school)
    db.flush()
    
    # Generate license key via external license server
    result = asyncio.run(generate_license_on_server(
        school_id=str(school.id),
        license_type=data.license_type,
        valid_until=data.expires_at,
        max_users=data.seats,
        max_branches=1,
    ))
    
    if not result:
        raise HTTPException(status_code=502, detail="Failed to generate license on license server")
    
    license_key = result["key"]
    
    license_type_enum = (
        LicenseType[data.license_type] if data.license_type in LicenseType.__members__ else LicenseType.MAIN
    )

    lic = License(
        customer_id=school.id,
        license_key=license_key,
        license_type=license_type_enum,
        plan=data.plan,
        seats=data.seats,
        expires_at=datetime.fromisoformat(data.expires_at.replace("Z", "+00:00")),
        notes=data.notes,
        status=LicenseStatus.ACTIVE,
    )
    db.add(lic)
    db.commit()
    db.refresh(school)
    db.refresh(lic)
    record_audit(db, "school.create_with_license", "school", school.id,
                 detail=f"name={school.name} license_key={lic.license_key} type={lic.license_type.value}")
    record_audit(db, "license.issue", "license", lic.id,
                 detail=f"customer_id={school.id} type={lic.license_type.value} (issued via license server)")
    db.commit()
    
    return SchoolCreateWithLicenseResponse(
        customer=school,
        license_key=lic.license_key,
        license={
            "id": lic.id,
            "license_key": lic.license_key,
            "license_type": lic.license_type.value,
            "status": lic.status.value,
            "plan": lic.plan,
            "seats": lic.seats,
            "expires_at": lic.expires_at.isoformat(),
            "issued_at": lic.issued_at.isoformat(),
        }
    )


@router.get("/{customer_id}", response_model=CustomerResponse)
def get_customer(customer_id: int, db: Session = Depends(get_db), _admin: dict = Depends(verify_token)):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    return customer


@router.put("/{customer_id}", response_model=CustomerResponse)
def update_customer(customer_id: int, data: CustomerUpdate, db: Session = Depends(get_db), _admin: dict = Depends(verify_token)):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    for key, val in data.model_dump(exclude_unset=True).items():
        setattr(customer, key, val)
    db.commit()
    db.refresh(customer)
    record_audit(db, "school.update", "school", customer.id,
                 detail=f"fields={','.join(data.model_dump(exclude_unset=True).keys())}")
    db.commit()
    return customer


@router.delete("/{customer_id}")
def delete_customer(customer_id: int, db: Session = Depends(get_db), _admin: dict = Depends(verify_token)):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    # License.customer_id has no DB cascade — deleting a school with licenses
    # would either fail with IntegrityError or silently orphan its license
    # history. License history must never be silently destroyed.
    license_count = db.query(License).filter(License.customer_id == customer_id).count()
    if license_count:
        raise HTTPException(
            status_code=409,
            detail=(
                f"School has {license_count} license(s). "
                "Revoke or delete its licenses before deleting the school, "
                "or deactivate the school instead."
            ),
        )
    db.delete(customer)
    db.commit()
    record_audit(db, "school.delete", "school", customer.id,
                 detail=f"name={customer.name} school_code={customer.school_code or ''}")
    db.commit()
    return {"ok": True}