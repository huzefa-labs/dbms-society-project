import uuid
from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class AnnouncementCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    body: str = Field(..., min_length=3, max_length=5000)
    severity: Literal["info", "warning", "event"] = "info"


class AnnouncementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    body: str
    severity: str
    posted_by: uuid.UUID
    posted_by_name: Optional[str] = None
    is_active: bool
    created_at: datetime


class PollOptionCreate(BaseModel):
    label: str = Field(..., min_length=1, max_length=150)


class PollCreate(BaseModel):
    question: str = Field(..., min_length=3, max_length=300)
    options: List[PollOptionCreate] = Field(..., min_length=2, max_length=10)


class PollOptionResult(BaseModel):
    id: uuid.UUID
    label: str
    vote_count: int = 0


class PollResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    question: str
    created_by: uuid.UUID
    is_active: bool
    created_at: datetime
    options: List[PollOptionResult] = []
    total_votes: int = 0
    my_vote_option_id: Optional[uuid.UUID] = None


class PollVoteCreate(BaseModel):
    option_id: uuid.UUID
