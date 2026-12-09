import datetime
import uuid
from typing import List, Optional
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.models.entities import Facility, FacilityBooking, Profile, Resident
from app.services.audit_service import log_audit_event
from app.services.notification_service import notify_profiles


def _overlap_clause(facility_id: uuid.UUID, start: datetime.datetime, end: datetime.datetime, exclude_id: Optional[uuid.UUID] = None):
    clauses = [
        FacilityBooking.facility_id == facility_id,
        FacilityBooking.status == "approved",
        FacilityBooking.start_time < end,
        FacilityBooking.end_time > start,
    ]
    if exclude_id is not None:
        clauses.append(FacilityBooking.id != exclude_id)
    return and_(*clauses)


async def create_booking_request(
    db: AsyncSession,
    resident: Resident,
    facility_id: uuid.UUID,
    start_time: datetime.datetime,
    end_time: datetime.datetime,
    purpose: Optional[str],
    request_id: Optional[str] = None,
) -> FacilityBooking:
    if end_time <= start_time:
        raise BadRequestError("End time must be after start time.")
    if start_time <= datetime.datetime.now(datetime.timezone.utc):
        raise BadRequestError("Booking start time must be in the future.")

    # Lock the facility row so this check is serialized against any concurrent
    # approval happening on the same facility right now.
    facility_result = await db.execute(select(Facility).where(Facility.id == facility_id).with_for_update())
    facility = facility_result.scalars().first()
    if not facility or not facility.is_active:
        raise NotFoundError("Facility not found or not available for booking.")

    overlap_result = await db.execute(
        select(FacilityBooking).where(_overlap_clause(facility_id, start_time, end_time))
    )
    if overlap_result.scalars().first():
        raise ConflictError("This facility is already approved-booked for an overlapping time slot. Please choose a different time.")

    booking = FacilityBooking(
        facility_id=facility_id,
        resident_id=resident.id,
        start_time=start_time,
        end_time=end_time,
        status="requested",
        purpose=purpose,
    )
    db.add(booking)
    await db.flush()

    await log_audit_event(
        db,
        action="CREATE_BOOKING_REQUEST",
        entity_type="facility_bookings",
        entity_id=booking.id,
        actor_profile_id=resident.profile_id,
        request_id=request_id,
        new_values={
            "facility_id": str(facility_id),
            "start_time": start_time.isoformat(),
            "end_time": end_time.isoformat(),
        },
    )

    await db.commit()
    await db.refresh(booking)
    return booking


async def approve_booking(
    db: AsyncSession,
    booking_id: uuid.UUID,
    actor_profile: Profile,
    request_id: Optional[str] = None,
) -> FacilityBooking:
    booking = await db.get(FacilityBooking, booking_id)
    if not booking:
        raise NotFoundError("Booking not found.")
    if booking.status != "requested":
        raise ConflictError(f"Booking is already '{booking.status}' and cannot be approved.")

    # Lock the facility row: this is the serialization point that makes double-booking
    # impossible. If another approval for an overlapping slot on this same facility is
    # mid-transaction, this call blocks here until it finishes, then re-checks for real.
    await db.execute(select(Facility).where(Facility.id == booking.facility_id).with_for_update())

    overlap_result = await db.execute(
        select(FacilityBooking).where(_overlap_clause(booking.facility_id, booking.start_time, booking.end_time, exclude_id=booking.id))
    )
    conflicting = overlap_result.scalars().first()
    if conflicting:
        raise ConflictError(
            f"Cannot approve: this facility was already approved for an overlapping slot "
            f"({conflicting.start_time.isoformat()} - {conflicting.end_time.isoformat()})."
        )

    old_status = booking.status
    booking.status = "approved"
    booking.approved_by = actor_profile.id

    await log_audit_event(
        db,
        action="APPROVE_BOOKING",
        entity_type="facility_bookings",
        entity_id=booking.id,
        actor_profile_id=actor_profile.id,
        request_id=request_id,
        old_values={"status": old_status},
        new_values={"status": "approved"},
    )

    resident_obj = await db.get(Resident, booking.resident_id)
    if resident_obj:
        await notify_profiles(
            db,
            [resident_obj.profile_id],
            "booking",
            "Facility Booking Approved",
            f"Your booking for {booking.start_time.strftime('%b %d, %H:%M')} has been approved.",
            target_type="facility_booking",
            target_id=booking.id,
        )

    await db.commit()
    await db.refresh(booking)
    return booking


async def reject_booking(
    db: AsyncSession,
    booking_id: uuid.UUID,
    actor_profile: Profile,
    new_status: str,
    rejection_reason: Optional[str] = None,
    request_id: Optional[str] = None,
) -> FacilityBooking:
    """Handles admin rejection (reason required) and resident self-cancellation."""
    booking = await db.get(FacilityBooking, booking_id)
    if not booking:
        raise NotFoundError("Booking not found.")
    if booking.status in ("rejected", "cancelled"):
        raise ConflictError(f"Booking is already '{booking.status}'.")
    if new_status == "rejected" and not (rejection_reason and rejection_reason.strip()):
        raise BadRequestError("Please provide a reason for rejecting this booking.")

    old_status = booking.status
    booking.status = new_status
    booking.approved_by = actor_profile.id
    if new_status == "rejected":
        booking.rejection_reason = rejection_reason.strip()

    await log_audit_event(
        db,
        action="UPDATE_BOOKING_STATUS",
        entity_type="facility_bookings",
        entity_id=booking.id,
        actor_profile_id=actor_profile.id,
        request_id=request_id,
        old_values={"status": old_status},
        new_values={"status": new_status, "rejection_reason": rejection_reason},
    )

    resident_obj = await db.get(Resident, booking.resident_id)
    if resident_obj:
        reason_suffix = f" Reason: {rejection_reason.strip()}" if new_status == "rejected" else ""
        await notify_profiles(
            db,
            [resident_obj.profile_id],
            "booking",
            "Facility Booking Rejected",
            f"Your booking for {booking.start_time.strftime('%b %d, %H:%M')} was rejected.{reason_suffix}",
            target_type="facility_booking",
            target_id=booking.id,
        )

    await db.commit()
    await db.refresh(booking)
    return booking


async def cancel_booking(
    db: AsyncSession,
    booking_id: uuid.UUID,
    resident: Resident,
    request_id: Optional[str] = None,
) -> FacilityBooking:
    """Lets a resident withdraw their own still-pending/future booking."""
    booking = await db.get(FacilityBooking, booking_id)
    if not booking:
        raise NotFoundError("Booking not found.")
    if booking.resident_id != resident.id:
        raise ForbiddenError("You can only cancel your own bookings.")
    if booking.status not in ("requested", "approved"):
        raise ConflictError(f"Booking is already '{booking.status}' and cannot be cancelled.")
    if booking.start_time <= datetime.datetime.now(datetime.timezone.utc):
        raise ConflictError("This booking's time slot has already started or passed and can no longer be cancelled.")

    old_status = booking.status
    booking.status = "cancelled"

    await log_audit_event(
        db,
        action="CANCEL_BOOKING",
        entity_type="facility_bookings",
        entity_id=booking.id,
        actor_profile_id=resident.profile_id,
        request_id=request_id,
        old_values={"status": old_status},
        new_values={"status": "cancelled"},
    )

    await db.commit()
    await db.refresh(booking)
    return booking


async def list_facilities(db: AsyncSession) -> List[Facility]:
    result = await db.execute(select(Facility).where(Facility.is_active.is_(True)).order_by(Facility.name))
    return result.scalars().all()


async def list_bookings(db: AsyncSession, resident: Optional[Resident] = None) -> List[dict]:
    stmt = (
        select(FacilityBooking, Facility.name.label("facility_name"), Profile.full_name.label("resident_name"))
        .join(Facility, Facility.id == FacilityBooking.facility_id)
        .join(Resident, Resident.id == FacilityBooking.resident_id)
        .join(Profile, Profile.id == Resident.profile_id)
        .order_by(FacilityBooking.start_time.desc())
    )
    if resident is not None:
        stmt = stmt.where(FacilityBooking.resident_id == resident.id)

    result = await db.execute(stmt)
    rows = result.all()
    items = []
    for booking, facility_name, resident_name in rows:
        items.append({
            "id": booking.id,
            "facility_id": booking.facility_id,
            "facility_name": facility_name,
            "resident_id": booking.resident_id,
            "resident_name": resident_name,
            "start_time": booking.start_time,
            "end_time": booking.end_time,
            "status": booking.status,
            "purpose": booking.purpose,
            "rejection_reason": booking.rejection_reason,
            "created_at": booking.created_at,
        })
    return items
