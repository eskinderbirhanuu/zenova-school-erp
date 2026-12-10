from datetime import date, datetime, time
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class ContractCreate(BaseModel):
    staff_profile_id: str
    contract_type: str = Field(max_length=50)
    start_date: date
    end_date: date | None = None
    position: str = Field(max_length=255)
    department: str | None = None
    basic_salary: Decimal
    notes: str | None = None


class ContractResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    staff_profile_id: str
    contract_type: str
    start_date: date
    end_date: date | None = None
    position: str
    department: str | None = None
    basic_salary: Decimal
    status: str
    notes: str | None = None
    created_by: str
    created_at: datetime | None = None


class LeaveTypeCreate(BaseModel):
    name: str = Field(max_length=100)
    default_days: int
    is_paid: bool = True


class LeaveTypeResponse(BaseModel):
    id: str
    name: str
    default_days: int
    is_paid: bool
    school_id: str
    created_at: datetime | None = None


class LeaveRequestCreate(BaseModel):
    staff_profile_id: str
    leave_type_id: str
    start_date: date
    end_date: date
    reason: str | None = None


class LeaveRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    staff_profile_id: str
    leave_type_id: str
    start_date: date
    end_date: date
    days: int
    reason: str | None = None
    status: str
    approved_by: str | None = None
    created_at: datetime | None = None


class LeaveBalanceResponse(BaseModel):
    id: str
    staff_profile_id: str
    leave_type_id: str
    year: int
    total_days: int
    used_days: int
    remaining_days: int


class AttendanceCreate(BaseModel):
    staff_profile_id: str | None = None
    student_id: str | None = None
    date: date
    check_in: time | None = None
    check_out: time | None = None
    status: str = "present"
    reason: str | None = None


class AttendanceBulkItem(BaseModel):
    student_id: str | None = None
    staff_profile_id: str | None = None
    date: date
    status: str = "present"
    reason: str | None = None


class AttendanceUpdate(BaseModel):
    check_in: time | None = None
    check_out: time | None = None
    status: str | None = None
    reason: str | None = None


class AttendanceBulkResponse(BaseModel):
    created: int
    errors: list = []


class AttendanceResponse(BaseModel):
    id: str
    staff_profile_id: str | None = None
    student_id: str | None = None
    date: date
    check_in: time | None = None
    check_out: time | None = None
    status: str
    reason: str | None = None
    school_id: str
    marked_by: str | None = None
    created_at: datetime | None = None
    student_name: str | None = None


class PerformanceReviewCreate(BaseModel):
    staff_profile_id: str
    period: str = Field(max_length=100)
    rating: int | None = None
    comments: str | None = None


class PerformanceReviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    staff_profile_id: str
    reviewer_id: str
    period: str
    rating: int | None = None
    comments: str | None = None
    created_at: datetime | None = None
