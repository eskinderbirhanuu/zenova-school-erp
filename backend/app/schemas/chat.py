from pydantic import BaseModel, ConfigDict, Field
from typing import Optional
from datetime import datetime


class ChatThreadCreate(BaseModel):
    thread_type: str = Field(default="parent_teacher", pattern="^(parent_teacher|teacher_director|class_group)$")
    parent_id: Optional[str] = None
    student_id: Optional[str] = None
    teacher_id: Optional[str] = None
    director_id: Optional[str] = None
    subject: Optional[str] = None
    message: Optional[str] = None


class ChatThreadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    thread_type: str
    parent_id: Optional[str] = None
    student_id: Optional[str] = None
    teacher_id: Optional[str] = None
    director_id: Optional[str] = None
    subject: Optional[str] = None
    last_message_at: Optional[datetime] = None
    last_message_preview: Optional[str] = None
    created_at: Optional[datetime] = None


class ChatMessageCreate(BaseModel):
    body: str = Field(min_length=1)
    message_kind: str = Field(default="text", pattern="^(text|note|behavior|system)$")


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    thread_id: str
    sender_id: str
    sender_role: Optional[str] = None
    message_kind: str = "text"
    body: str
    created_at: Optional[datetime] = None
    read_at: Optional[datetime] = None
