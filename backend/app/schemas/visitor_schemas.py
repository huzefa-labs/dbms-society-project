import uuid
from datetime import date, datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class VisitorCreate(BaseModel):
    visitor_name: str = Field(..., min_length=2, max_length=150)
    visitor_phone: Optional[str] = Field(None, max_length=30)
    purpose: Optional[str] = Field(None, max_length=500)
    expected_date: date


class VisitorStatusUpdate(BaseModel):
    status: Literal["checked_in", "checked_out", "cancelled"]


class VisitorResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    resident_id: uuid.UUID
    resident_name: Optional[str] = None
    property_label: Optional[str] = None
    visitor_name: str
    visitor_phone: Optional[str] = None
    purpose: Optional[str] = None
    expected_date: date
    status: str
    checked_in_at: Optional[datetime] = None
    checked_out_at: Optional[datetime] = None
    created_at: datetime
