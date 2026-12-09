import uuid
from typing import List
from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ForbiddenError
from app.core.permissions import get_current_profile, get_current_resident
from app.database import get_db
from app.models.entities import Profile, Resident
from app.schemas.booking_schemas import (
    FacilityBookingCreate,
    FacilityBookingResponse,
    FacilityBookingStatusUpdate,
    FacilityResponse,
)
from app.services.booking_service import (
    approve_booking,
    cancel_booking,
    create_booking_request,
    list_bookings,
    list_facilities,
    reject_booking,
)

router = APIRouter(prefix="", tags=["Facility Booking"])


@router.get("/facilities", response_model=List[FacilityResponse])
async def get_facilities(
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    return await list_facilities(db)


@router.post("/facility-bookings", response_model=FacilityBookingResponse)
async def request_booking(
    data: FacilityBookingCreate,
    request: Request,
    resident: Resident = Depends(get_current_resident),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    booking = await create_booking_request(
        db, resident, data.facility_id, data.start_time, data.end_time, data.purpose, request_id
    )
    rows = await list_bookings(db, resident)
    created = next((b for b in rows if b["id"] == booking.id), None)
    return created


@router.get("/facility-bookings", response_model=List[FacilityBookingResponse])
async def get_bookings(
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    # Facility booking approval is an administrative function, not a complaint-triage
    # one — complaint officers have no visibility into it at all.
    if profile.role == "complaint_officer":
        raise ForbiddenError("Facility bookings are managed by the society administrator.")

    resident = None
    if profile.role == "resident":
        res = await db.execute(select(Resident).where(Resident.profile_id == profile.id))
        resident = res.scalars().first()
    return await list_bookings(db, resident)


@router.patch("/facility-bookings/{booking_id}/status", response_model=FacilityBookingResponse)
async def update_booking_status(
    booking_id: uuid.UUID,
    data: FacilityBookingStatusUpdate,
    request: Request,
    actor: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)

    if actor.role == "resident":
        if data.status != "cancelled":
            raise ForbiddenError("Residents may only cancel their own bookings.")
        res = await db.execute(select(Resident).where(Resident.profile_id == actor.id))
        resident = res.scalars().first()
        if not resident:
            raise ForbiddenError("Resident profile not found.")
        await cancel_booking(db, booking_id, resident, request_id)
    elif actor.role == "administrator":
        if data.status == "approved":
            await approve_booking(db, booking_id, actor, request_id)
        else:
            await reject_booking(db, booking_id, actor, data.status, data.rejection_reason, request_id)
    else:
        raise ForbiddenError("Not authorized to update bookings.")

    rows = await list_bookings(db)
    updated = next((b for b in rows if b["id"] == booking_id), None)
    return updated
