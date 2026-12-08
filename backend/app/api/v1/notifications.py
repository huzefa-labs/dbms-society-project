from typing import List
import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import get_current_profile
from app.database import get_db
from app.models.entities import Profile
from app.schemas.notification_schemas import NotificationResponse
from app.services.notification_service import count_unread, list_notifications, mark_all_read, mark_read

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=List[NotificationResponse])
async def get_notifications(
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    return await list_notifications(db, profile.id)


@router.get("/unread-count")
async def get_unread_count(
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    return {"count": await count_unread(db, profile.id)}


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
async def patch_notification_read(
    notification_id: uuid.UUID,
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    return await mark_read(db, notification_id, profile.id)


@router.post("/read-all")
async def post_mark_all_read(
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    count = await mark_all_read(db, profile.id)
    return {"marked": count}
