import datetime
import uuid
from typing import List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import BadRequestError, ForbiddenError, NotFoundError
from app.models.entities import Block, Profile, Property, PropertyResident, Resident, Visitor
from app.schemas.visitor_schemas import VisitorCreate
from app.services.audit_service import log_audit_event
from app.services.notification_service import notify_profiles


async def _property_labels_for_residents(db: AsyncSession, resident_ids: List[uuid.UUID]) -> dict:
    """Batched in one query instead of one-per-resident — the per-row version this
    replaced was an N+1 query that scaled linearly with the gate log's row count."""
    if not resident_ids:
        return {}
    today = datetime.date.today()
    result = await db.execute(
        select(PropertyResident.resident_id, Block.name, Property.property_number)
        .join(Property, Property.block_id == Block.id)
        .join(PropertyResident, PropertyResident.property_id == Property.id)
        .where(
            PropertyResident.resident_id.in_(resident_ids),
            PropertyResident.valid_from <= today,
            (PropertyResident.valid_until.is_(None) | (PropertyResident.valid_until >= today)),
        )
    )
    labels = {}
    for resident_id, block_name, property_number in result.all():
        labels.setdefault(resident_id, f"{block_name} - {property_number}")
    return labels


async def create_visitor_pass(
    db: AsyncSession,
    data: VisitorCreate,
    resident: Resident,
    request_id: Optional[str] = None,
) -> Visitor:
    if data.expected_date < datetime.date.today():
        raise BadRequestError("Expected date cannot be in the past.")

    visitor = Visitor(
        resident_id=resident.id,
        visitor_name=data.visitor_name,
        visitor_phone=data.visitor_phone,
        purpose=data.purpose,
        expected_date=data.expected_date,
    )
    db.add(visitor)
    await db.flush()

    await log_audit_event(
        db,
        action="CREATE_VISITOR_PASS",
        entity_type="visitors",
        entity_id=visitor.id,
        actor_profile_id=resident.profile_id,
        request_id=request_id,
        new_values={"visitor_name": data.visitor_name, "expected_date": str(data.expected_date)},
    )

    await db.commit()
    await db.refresh(visitor)
    return visitor


async def list_visitors(db: AsyncSession, resident: Optional[Resident] = None) -> List[dict]:
    """Residents see only their own gate passes; officer/admin see the full gate log,
    newest-expected first, so the security desk has one place to check the day's guests."""
    query = (
        select(Visitor, Profile.full_name.label("resident_name"))
        .join(Resident, Resident.id == Visitor.resident_id)
        .join(Profile, Profile.id == Resident.profile_id)
    )
    if resident is not None:
        query = query.where(Visitor.resident_id == resident.id)
    query = query.order_by(Visitor.expected_date.desc(), Visitor.created_at.desc())

    result = await db.execute(query)
    rows = result.all()
    labels = await _property_labels_for_residents(db, [v.resident_id for v, _ in rows])
    items = []
    for visitor, resident_name in rows:
        items.append({
            "id": visitor.id,
            "resident_id": visitor.resident_id,
            "resident_name": resident_name,
            "property_label": labels.get(visitor.resident_id),
            "visitor_name": visitor.visitor_name,
            "visitor_phone": visitor.visitor_phone,
            "purpose": visitor.purpose,
            "expected_date": visitor.expected_date,
            "status": visitor.status,
            "checked_in_at": visitor.checked_in_at,
            "checked_out_at": visitor.checked_out_at,
            "created_at": visitor.created_at,
        })
    return items


async def update_visitor_status(
    db: AsyncSession,
    visitor_id: uuid.UUID,
    status: str,
    actor_profile: Profile,
    acting_resident: Optional[Resident] = None,
    request_id: Optional[str] = None,
) -> Visitor:
    visitor = await db.get(Visitor, visitor_id)
    if not visitor:
        raise NotFoundError("Visitor pass not found.")

    if acting_resident is not None:
        if visitor.resident_id != acting_resident.id:
            raise ForbiddenError("You may only manage your own visitor passes.")
        if status != "cancelled":
            raise ForbiddenError("Residents may only cancel a visitor pass.")
    # officer/admin (gate desk) can mark checked_in / checked_out / cancelled

    old_status = visitor.status
    visitor.status = status
    now = datetime.datetime.now(datetime.timezone.utc)
    if status == "checked_in":
        visitor.checked_in_at = now
    elif status == "checked_out":
        visitor.checked_out_at = now

    await log_audit_event(
        db,
        action="UPDATE_VISITOR_STATUS",
        entity_type="visitors",
        entity_id=visitor.id,
        actor_profile_id=actor_profile.id,
        request_id=request_id,
        old_values={"status": old_status},
        new_values={"status": status},
    )

    # Only notify for gate-desk-driven transitions — a resident cancelling their own
    # pass doesn't need to be told about an action they just took themselves.
    if acting_resident is None and status in ("checked_in", "checked_out"):
        resident_obj = await db.get(Resident, visitor.resident_id)
        if resident_obj:
            await notify_profiles(
                db,
                [resident_obj.profile_id],
                "visitor",
                f"Guest {status.replace('_', ' ').title()}",
                f"{visitor.visitor_name} has been {status.replace('_', ' ')} at the gate.",
                target_type="visitor",
                target_id=visitor.id,
            )

    await db.commit()
    await db.refresh(visitor)
    return visitor
