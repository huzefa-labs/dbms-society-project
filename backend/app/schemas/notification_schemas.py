import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    type: str
    title: str
    body: str
    target_type: Optional[str] = None
    target_id: Optional[uuid.UUID] = None
    created_at: datetime
    read_at: Optional[datetime] = None
