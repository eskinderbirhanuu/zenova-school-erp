from pydantic import BaseModel, ConfigDict, Field
from typing import Optional
from datetime import datetime, date


class BehaviorRecordCreate(BaseModel):
    student_id: str
    category: str = Field(default="neutral", pattern="^(positive|neutral|warning|negative)$")
    points: Optional[int] = None
    note: Optional[str] = None
    severity: Optional[str] = Field(default=None, pattern="^(low|medium|high)$")
    period_number: Optional[int] = Field(default=None, ge=1, le=7)
    record_date: Optional[date] = None
    action_taken: Optional[str] = None
    notify_parent: bool = False
    section_id: Optional[str] = None


class BehaviorRecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    student_id: str
    section_id: Optional[str] = None
    teacher_id: Optional[str] = None
    recorded_by: Optional[str] = None
    record_date: Optional[str] = None
    period_number: Optional[int] = None
    category: str
    points: int = 0
    severity: Optional[str] = None
    note: Optional[str] = None
    action_taken: Optional[str] = None
    parent_notified: bool = False
    created_at: Optional[datetime] = None


class BehaviorSummaryResponse(BaseModel):
    student_id: str
    total_points: int = 0
    positive_points: int = 0
    negative_points: int = 0
    positive_count: int = 0
    negative_count: int = 0
    record_count: int = 0
    latest_category: Optional[str] = None
    latest_note: Optional[str] = None
    latest_date: Optional[str] = None
