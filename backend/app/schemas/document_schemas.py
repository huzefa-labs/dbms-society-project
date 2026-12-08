import uuid
from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class DocumentRequestCreate(BaseModel):
    property_id: uuid.UUID
    request_type: Literal["residency_certificate", "noc", "ownership_proof", "other"]
    note: Optional[str] = Field(None, max_length=1000)


class DocumentRequestStatusUpdate(BaseModel):
    status: Literal["issued", "rejected"]
    admin_note: Optional[str] = Field(None, max_length=1000)


class DocumentRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    resident_id: uuid.UUID
    resident_name: Optional[str] = None
    property_id: uuid.UUID
    property_label: Optional[str] = None
    request_type: str
    note: Optional[str] = None
    status: str
    admin_note: Optional[str] = None
    processed_by: Optional[uuid.UUID] = None
    created_at: datetime
    processed_at: Optional[datetime] = None
