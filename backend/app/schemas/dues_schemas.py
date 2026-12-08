import uuid
from datetime import date, datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class GenerateDuesRequest(BaseModel):
    amount_per_unit: float = Field(..., gt=0)
    billing_month: date


class DuesUpdateRequest(BaseModel):
    status: Literal["unpaid", "pending_verification", "paid"]


class MonthlyDueResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    property_id: uuid.UUID
    property_number: Optional[str] = None
    block_name: Optional[str] = None
    billing_month: date
    amount: float
    status: str
    paid_at: Optional[datetime] = None
    created_at: datetime
