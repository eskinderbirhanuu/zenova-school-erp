from datetime import datetime

from pydantic import BaseModel


class JobPostingResponse(BaseModel):
    id: str
    position: str
    department: str | None = None
    applicants_count: int = 0
    status: str
    posted_date: datetime | None = None
    created_at: datetime | None = None
