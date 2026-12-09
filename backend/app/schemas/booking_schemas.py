import uuid
from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class FacilityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    description: Optional[str] = None
    capacity: Optional[int] = None
    is_active: bool


class FacilityBookingCreate(BaseModel):
    facility_id: uuid.UUID
    start_time: datetime
    end_time: datetime
    purpose: Optional[str] = Field(None, max_length=1000)


class FacilityBookingStatusUpdate(BaseModel):
    status: Literal["approved", "rejected", "cancelled"]
    rejection_reason: Optional[str] = Field(None, max_length=1000)


class FacilityBookingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    facility_id: uuid.UUID
    facility_name: Optional[str] = None
    resident_id: uuid.UUID
    resident_name: Optional[str] = None
    start_time: datetime
    end_time: datetime
    status: str
    purpose: Optional[str] = None
    rejection_reason: Optional[str] = None
    created_at: datetime
