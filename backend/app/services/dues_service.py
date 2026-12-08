import datetime
import uuid
from decimal import Decimal
from typing import List, Optional
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import BadRequestError, ForbiddenError, NotFoundError
from app.core.permissions import check_property_authorization
from app.models.entities import Attachment, MonthlyDue, Profile, Property, PropertyResident, Resident
from app.services.audit_service import log_audit_event
from app.services.notification_service import notify_profiles, notify_roles


async def generate_monthly_dues(
    db: AsyncSession,
    amount_per_unit: float,
    billing_month: datetime.date,
    actor_profile: Profile,
    request_id: Optional[str] = None,
) -> dict:
    """Creates one due per active property for the given month. Safe to re-run:
    the UniqueConstraint(property_id, billing_month) means an already-billed
    property is simply skipped, never duplicated."""
    first_of_month = billing_month.replace(day=1)

    props_result = await db.execute(select(Property.id).where(Property.is_active.is_(True)))
    property_ids = [row[0] for row in props_result.all()]

    created = 0
    skipped = 0
    for property_id in property_ids:
        stmt = (
            pg_insert(MonthlyDue)
            .values(
                id=uuid.uuid4(),
                property_id=property_id,
                billing_month=first_of_month,
                amount=Decimal(str(amount_per_unit)),
                status="unpaid",
                recorded_by=actor_profile.id,
            )
            .on_conflict_do_nothing(constraint="uq_monthly_dues_property_month")
        )
        result = await db.execute(stmt)
        if result.rowcount and result.rowcount > 0:
            created += 1
        else:
            skipped += 1

    await log_audit_event(
        db,
        action="GENERATE_MONTHLY_DUES",
        entity_type="monthly_dues",
        actor_profile_id=actor_profile.id,
        request_id=request_id,
        new_values={"billing_month": str(first_of_month), "created": created, "skipped": skipped},
    )

    await db.commit()
    return {"created": created, "skipped_already_billed": skipped}


async def list_all_dues(db: AsyncSession) -> List[dict]:
    result = await db.execute(
        select(MonthlyDue, Property.property_number, Property.block_id)
        .join(Property, Property.id == MonthlyDue.property_id)
        .order_by(MonthlyDue.billing_month.desc(), Property.property_number)
    )
    rows = result.all()
    items = []
    for due, property_number, _block_id in rows:
        items.append({
            "id": due.id,
            "property_id": due.property_id,
            "property_number": property_number,
            "billing_month": due.billing_month,
            "amount": due.amount,
            "status": due.status,
            "paid_at": due.paid_at,
            "created_at": due.created_at,
        })
    return items


async def get_resident_dues(db: AsyncSession, resident: Resident) -> List[dict]:
    """Dues for only the properties this resident is currently, actively associated with."""
    today = datetime.date.today()
    assoc_result = await db.execute(
        select(PropertyResident.property_id).where(
            PropertyResident.resident_id == resident.id,
            PropertyResident.valid_from <= today,
            (PropertyResident.valid_until.is_(None) | (PropertyResident.valid_until >= today)),
        )
    )
    property_ids = [row[0] for row in assoc_result.all()]
    if not property_ids:
        return []

    result = await db.execute(
        select(MonthlyDue, Property.property_number)
        .join(Property, Property.id == MonthlyDue.property_id)
        .where(MonthlyDue.property_id.in_(property_ids))
        .order_by(MonthlyDue.billing_month.desc())
    )
    rows = result.all()
    items = []
    for due, property_number in rows:
        items.append({
            "id": due.id,
            "property_id": due.property_id,
            "property_number": property_number,
            "billing_month": due.billing_month,
            "amount": due.amount,
            "status": due.status,
            "paid_at": due.paid_at,
            "created_at": due.created_at,
        })
    return items


async def submit_payment_proof(
    db: AsyncSession,
    due_id: uuid.UUID,
    resident: Resident,
    request_id: Optional[str] = None,
) -> MonthlyDue:
    """Moves a due from unpaid to pending_verification once the resident has attached
    proof of payment — requires the attachment to already exist so this can't be used
    to skip past actually uploading something."""
    due = await db.get(MonthlyDue, due_id)
    if not due:
        raise NotFoundError("Due not found.")

    is_authorized = await check_property_authorization(db, resident.id, due.property_id)
    if not is_authorized:
        raise ForbiddenError("You are not currently associated with this property's due.")

    if due.status != "unpaid":
        raise BadRequestError("Only an unpaid due can have payment proof submitted.")

    proof_result = await db.execute(
        select(Attachment).where(Attachment.entity_type == "monthly_due", Attachment.entity_id == due.id)
    )
    if proof_result.scalars().first() is None:
        raise BadRequestError("Please attach proof of payment before submitting.")

    old_status = due.status
    due.status = "pending_verification"

    await log_audit_event(
        db,
        action="SUBMIT_DUE_PAYMENT_PROOF",
        entity_type="monthly_dues",
        entity_id=due.id,
        actor_profile_id=resident.profile_id,
        request_id=request_id,
        old_values={"status": old_status},
        new_values={"status": due.status},
    )

    await notify_roles(
        db,
        ("administrator",),
        "due_payment",
        "Payment Proof Submitted",
        "A resident submitted payment proof for a due awaiting verification.",
        target_type="monthly_due",
        target_id=due.id,
    )

    await db.commit()
    await db.refresh(due)
    return due


async def _active_resident_profile_ids_for_property(db: AsyncSession, property_id: uuid.UUID) -> list:
    today = datetime.date.today()
    assoc_result = await db.execute(
        select(PropertyResident.resident_id).where(
            PropertyResident.property_id == property_id,
            PropertyResident.valid_from <= today,
            (PropertyResident.valid_until.is_(None) | (PropertyResident.valid_until >= today)),
        )
    )
    resident_ids = [row[0] for row in assoc_result.all()]
    if not resident_ids:
        return []
    residents_result = await db.execute(select(Resident.profile_id).where(Resident.id.in_(resident_ids)))
    return [row[0] for row in residents_result.all()]


async def mark_due_paid(
    db: AsyncSession,
    due_id: uuid.UUID,
    status: str,
    actor_profile: Profile,
    request_id: Optional[str] = None,
) -> MonthlyDue:
    due = await db.get(MonthlyDue, due_id)
    if not due:
        raise NotFoundError("Due not found.")

    old_status = due.status
    due.status = status
    due.paid_at = datetime.datetime.now(datetime.timezone.utc) if status == "paid" else None

    await log_audit_event(
        db,
        action="UPDATE_DUE_STATUS",
        entity_type="monthly_dues",
        entity_id=due.id,
        actor_profile_id=actor_profile.id,
        request_id=request_id,
        old_values={"status": old_status},
        new_values={"status": status},
    )

    if old_status != status:
        profile_ids = await _active_resident_profile_ids_for_property(db, due.property_id)
        if profile_ids:
            verb = "confirmed as paid" if status == "paid" else "marked unpaid — please resubmit proof if this was a mistake"
            await notify_profiles(
                db,
                profile_ids,
                "due_payment",
                "Due Payment Update",
                f"Your maintenance due has been {verb}.",
                target_type="monthly_due",
                target_id=due.id,
            )

    await db.commit()
    await db.refresh(due)
    return due
