import uuid
from typing import List
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import get_current_profile, get_current_resident, require_role
from app.database import get_db
from app.models.entities import Profile, Resident
from app.schemas.community_schemas import (
    AnnouncementCreate,
    AnnouncementResponse,
    PollCreate,
    PollResponse,
    PollVoteCreate,
)
from app.services.community_service import (
    cast_vote,
    create_announcement,
    create_poll,
    deactivate_announcement,
    list_active_announcements,
    list_polls_with_results,
)

router = APIRouter(prefix="", tags=["Community"])


@router.get("/announcements", response_model=List[AnnouncementResponse])
async def get_announcements(
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    return await list_active_announcements(db)


@router.post("/announcements", response_model=AnnouncementResponse, status_code=status.HTTP_201_CREATED)
async def post_announcement(
    data: AnnouncementCreate,
    request: Request,
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    announcement = await create_announcement(db, data, admin, request_id)
    return AnnouncementResponse(
        id=announcement.id,
        title=announcement.title,
        body=announcement.body,
        severity=announcement.severity,
        posted_by=announcement.posted_by,
        posted_by_name=admin.full_name,
        is_active=announcement.is_active,
        created_at=announcement.created_at,
    )


@router.patch("/announcements/{announcement_id}", response_model=AnnouncementResponse)
async def deactivate_announcement_endpoint(
    announcement_id: uuid.UUID,
    request: Request,
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    announcement = await deactivate_announcement(db, announcement_id, admin, request_id)
    return AnnouncementResponse(
        id=announcement.id,
        title=announcement.title,
        body=announcement.body,
        severity=announcement.severity,
        posted_by=announcement.posted_by,
        posted_by_name=None,
        is_active=announcement.is_active,
        created_at=announcement.created_at,
    )


@router.get("/polls", response_model=List[PollResponse])
async def get_polls(
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    resident = None
    if profile.role == "resident":
        res = await db.execute(select(Resident).where(Resident.profile_id == profile.id))
        resident = res.scalars().first()
    return await list_polls_with_results(db, resident)


@router.post("/polls", response_model=PollResponse, status_code=status.HTTP_201_CREATED)
async def post_poll(
    data: PollCreate,
    request: Request,
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    poll = await create_poll(db, data, admin, request_id)
    results = await list_polls_with_results(db)
    created = next((p for p in results if p["id"] == poll.id), None)
    return created


@router.post("/polls/{poll_id}/vote", status_code=status.HTTP_204_NO_CONTENT)
async def vote_on_poll(
    poll_id: uuid.UUID,
    data: PollVoteCreate,
    request: Request,
    resident: Resident = Depends(get_current_resident),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    await cast_vote(db, poll_id, data.option_id, resident, request_id)
