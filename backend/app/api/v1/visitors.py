from typing import List
import uuid
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ForbiddenError
from app.core.permissions import get_current_profile, get_current_resident, require_role
from app.database import get_db
from app.models.entities import Profile, Resident
from app.schemas.visitor_schemas import VisitorCreate, VisitorResponse, VisitorStatusUpdate
from app.services.visitor_service import create_visitor_pass, list_visitors, update_visitor_status

router = APIRouter(prefix="/visitors", tags=["Visitor Management"])


@router.post("", response_model=VisitorResponse, status_code=status.HTTP_201_CREATED)
async def create_visitor(
    data: VisitorCreate,
    request: Request,
    resident: Resident = Depends(get_current_resident),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    visitor = await create_visitor_pass(db, data, resident, request_id)
    rows = await list_visitors(db, resident)
    return next(r for r in rows if r["id"] == visitor.id)


@router.get("", response_model=List[VisitorResponse])
async def get_visitors(
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    """Residents see only their own guests; gate-log approval is an administrative
    function, so complaint officers have no visibility into it at all."""
    resident = None
    if profile.role == "resident":
        res = await db.execute(select(Resident).where(Resident.profile_id == profile.id))
        resident = res.scalars().first()
    elif profile.role != "administrator":
        raise ForbiddenError("Not authorized to view the visitor gate log.")
    return await list_visitors(db, resident)


@router.patch("/{visitor_id}/status", response_model=VisitorResponse)
async def patch_visitor_status(
    visitor_id: uuid.UUID,
    data: VisitorStatusUpdate,
    request: Request,
    actor: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    acting_resident = None
    if actor.role == "resident":
        res = await db.execute(select(Resident).where(Resident.profile_id == actor.id))
        acting_resident = res.scalars().first()
        if not acting_resident:
            raise ForbiddenError("Resident profile not found.")
    elif actor.role != "administrator":
        raise ForbiddenError("Not authorized to update visitor passes.")

    await update_visitor_status(db, visitor_id, data.status, actor, acting_resident, request_id)
    rows = await list_visitors(db, acting_resident)
    return next(r for r in rows if r["id"] == visitor_id)
