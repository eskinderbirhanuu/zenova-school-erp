from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.api.v1.deps import get_current_user
from app.core.pagination import build_paginated_response, paginate
from app.core.exceptions import ForbiddenException
from app.database import get_db
from app.models.corporate_employee import CorporateEmployee
from app.models.role import Role
from app.models.user import User
from app.schemas.corporate import (
    CorporateDashboardResponse,
    CorporateDepartmentCreate,
    CorporateDepartmentResponse,
    CorporateDepartmentUpdate,
    CorporateEmployeeCreate,
    CorporateEmployeeResponse,
    CorporateEmployeeUpdate,
)
from app.services import corporate_service

# Platform-level roles that can access corporate endpoints
def require_role(*role_names: str):
    """Local role gate for the corporate router (platform roles only)."""
    def _check(current_user: User = Depends(get_current_user)):
        roles = set(current_user.get_role_names())
        if not roles & set(role_names):
            raise ForbiddenException(f"Requires one of roles: {', '.join(role_names)}")
        return current_user
    return Depends(_check)


CORPORATE_ROLES = [require_role("ZENOVA_CORPORATE_ADMIN", "SUPER_ADMIN")]

def _employee_to_response(emp: CorporateEmployee) -> CorporateEmployeeResponse:
    dept = emp.department.name if emp.department else None
    return CorporateEmployeeResponse(**emp.__dict__, department_name=dept)


router = APIRouter(tags=["corporate"])


@router.get("/corporate/departments", response_model=list[CorporateDepartmentResponse], dependencies=CORPORATE_ROLES)
def list_departments(
    include_inactive: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    depts = corporate_service.list_departments(db, active_only=not include_inactive)
    return [CorporateDepartmentResponse.model_validate(d) for d in depts]


@router.post("/corporate/departments", response_model=CorporateDepartmentResponse, status_code=status.HTTP_201_CREATED, dependencies=CORPORATE_ROLES)
def create_department(
    data: CorporateDepartmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        dept = corporate_service.create_department(db, data.name, data.code, data.description, current_user.id)
        return CorporateDepartmentResponse.model_validate(dept)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))


@router.patch("/corporate/departments/{dept_id}", response_model=CorporateDepartmentResponse, dependencies=CORPORATE_ROLES)
def update_department(
    dept_id: str,
    data: CorporateDepartmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    dept = corporate_service.update_department(db, dept_id, data.model_dump(exclude_unset=True), current_user.id)
    if not dept:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found")
    return CorporateDepartmentResponse.model_validate(dept)


@router.get("/corporate/employees", dependencies=CORPORATE_ROLES)
def list_employees(
    department_id: str | None = None,
    status: str | None = None,
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(CorporateEmployee).options(joinedload(CorporateEmployee.department))
    if department_id:
        q = q.filter(CorporateEmployee.department_id == department_id)
    if status:
        q = q.filter(CorporateEmployee.status == status)
    q = q.order_by(CorporateEmployee.full_name)
    paginated_q, total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    items = paginated_q.all()
    result = [_employee_to_response(emp) for emp in items]
    return build_paginated_response(
        items=result,
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )


@router.post("/corporate/employees", response_model=CorporateEmployeeResponse, status_code=status.HTTP_201_CREATED, dependencies=CORPORATE_ROLES)
def create_employee(
    data: CorporateEmployeeCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    payload = data.model_dump()
    user_id = payload.pop("user_id", None)
    if user_id is None:
        # Corporate admins cannot enumerate platform users (SETTINGS_MANAGE is
        # superuser-only), so the endpoint provisions the linked user account
        # with an unusable password; the employee resets it on first login.
        from app.core.security import get_password_hash
        import uuid as _uuid

        role = db.query(Role).filter(Role.name == "CORPORATE_EMPLOYEE").first()
        if not role:
            role = Role(id=str(_uuid.uuid4()), name="CORPORATE_EMPLOYEE")
            db.add(role)
            db.flush()
        base_local = data.email.split("@")[0].lower()
        email = data.email.lower()
        if db.query(User).filter(User.email == email).first():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                                detail="A user with this email already exists")
        employee_id = f"CE-{_uuid.uuid4().hex[:10].upper()}"
        while db.query(User).filter(User.employee_id == employee_id).first():
            employee_id = f"CE-{_uuid.uuid4().hex[:10].upper()}"
        linked = User(
            id=str(_uuid.uuid4()),
            email=email,
            employee_id=employee_id,
            hashed_password=get_password_hash(_uuid.uuid4().hex + "!Aa1"),
            full_name=data.full_name,
            phone=data.phone,
            role_id=role.id,
            school_id=None,  # platform-level account, not school-bound
            is_active=True,
            must_change_password=True,
        )
        db.add(linked)
        db.flush()
        user_id = linked.id
    emp = corporate_service.create_employee(
        db=db,
        **payload,
        user_id=user_id,
        created_by=current_user.id,
    )
    return _employee_to_response(emp)


@router.get("/corporate/employees/{emp_id}", response_model=CorporateEmployeeResponse, dependencies=CORPORATE_ROLES)
def get_employee(
    emp_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    emp = corporate_service.get_employee(db, emp_id)
    if not emp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")
    return _employee_to_response(emp)


@router.patch("/corporate/employees/{emp_id}", response_model=CorporateEmployeeResponse, dependencies=CORPORATE_ROLES)
def update_employee(
    emp_id: str,
    data: CorporateEmployeeUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    emp = corporate_service.update_employee(db, emp_id, data.model_dump(exclude_unset=True), current_user.id)
    if not emp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")
    return _employee_to_response(emp)


@router.delete("/corporate/employees/{emp_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=CORPORATE_ROLES)
def delete_employee(
    emp_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ok = corporate_service.delete_employee(db, emp_id, current_user.id)
    if not ok:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")


@router.get("/corporate/dashboard", response_model=CorporateDashboardResponse, dependencies=CORPORATE_ROLES)
def corporate_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    data = corporate_service.get_dashboard(db)
    return CorporateDashboardResponse(**data)
