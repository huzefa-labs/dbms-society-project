import datetime
import math
import uuid
from typing import Literal, Optional
from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.errors import ConflictError, NotFoundError
from app.core.permissions import require_role
from app.database import get_db
from app.models.entities import (
    AuditLog,
    Block,
    Category,
    Complaint,
    Profile,
    Property,
    PropertyResident,
    Resident,
    ResolutionConfirmation,
)
from app.schemas.common import PaginatedResponse
from app.schemas.profile_schemas import ProfileResponse
from app.schemas.report_schemas import AuditLogResponse
from app.services.audit_service import log_audit_event
from app.services.fund_service import get_fund_overview

router = APIRouter(prefix="/admin", tags=["Administration"])


class VerifyResidentRequest(BaseModel):
    verification_status: Literal["verified", "rejected"]


class CreatePropertyResidentAssociation(BaseModel):
    resident_id: uuid.UUID
    property_id: uuid.UUID
    relationship_type: Literal["owner", "tenant", "family_member", "authorized_occupant", "other"]
    valid_from: datetime.date
    valid_until: Optional[datetime.date] = None
    is_primary_contact: bool = False


class UpdateUserRoleRequest(BaseModel):
    role: Literal["administrator", "complaint_officer", "field_staff", "resident"]


@router.get("/users", response_model=PaginatedResponse[ProfileResponse])
async def list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    role: Optional[str] = Query(None),
    admin: Profile = Depends(require_role("administrator", "complaint_officer")),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Profile)
    if role:
        stmt = stmt.where(Profile.role == role)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total_res = await db.execute(count_stmt)
    total = total_res.scalar_one()

    stmt = stmt.order_by(desc(Profile.created_at)).offset((page - 1) * page_size).limit(page_size)
    res = await db.execute(stmt)
    profiles = res.scalars().all()

    items = [ProfileResponse.model_validate(p) for p in profiles]
    pages = math.ceil(total / page_size) if total > 0 else 0

    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.post("/residents/{resident_id}/verify")
async def verify_resident(
    resident_id: uuid.UUID,
    data: VerifyResidentRequest,
    request: Request,
    admin: Profile = Depends(require_role("administrator", "complaint_officer")),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    resident = await db.get(Resident, resident_id)
    if not resident:
        res = await db.execute(select(Resident).where(Resident.profile_id == resident_id))
        resident = res.scalars().first()
    if not resident:
        raise NotFoundError("Resident not found.")

    old_status = resident.verification_status
    resident.verification_status = data.verification_status
    resident.verified_by = admin.id
    resident.verified_at = datetime.datetime.now(datetime.timezone.utc)

    await log_audit_event(
        db,
        action="VERIFY_RESIDENT",
        entity_type="residents",
        entity_id=resident.id,
        actor_profile_id=admin.id,
        request_id=request_id,
        old_values={"verification_status": old_status},
        new_values={"verification_status": data.verification_status},
    )

    await db.commit()
    return {"status": "success", "resident_id": str(resident.id), "verification_status": data.verification_status}


@router.post("/property-residents", status_code=status.HTTP_201_CREATED)
async def associate_property_resident(
    data: CreatePropertyResidentAssociation,
    request: Request,
    admin: Profile = Depends(require_role("administrator", "complaint_officer")),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    resident = await db.get(Resident, data.resident_id)
    if not resident:
        res = await db.execute(select(Resident).where(Resident.profile_id == data.resident_id))
        resident = res.scalars().first()
    if not resident:
        raise NotFoundError("Resident not found.")

    prop = await db.get(Property, data.property_id)
    if not prop:
        raise NotFoundError("Property not found.")

    assoc = PropertyResident(
        id=uuid.uuid4(),
        resident_id=resident.id,
        property_id=data.property_id,
        relationship_type=data.relationship_type,
        valid_from=data.valid_from,
        valid_until=data.valid_until,
        is_primary_contact=data.is_primary_contact,
    )
    db.add(assoc)

    await log_audit_event(
        db,
        action="ASSOCIATE_PROPERTY_RESIDENT",
        entity_type="property_residents",
        entity_id=assoc.id,
        actor_profile_id=admin.id,
        request_id=request_id,
        new_values={
            "resident_id": str(resident.id),
            "property_id": str(data.property_id),
            "relationship_type": data.relationship_type,
        },
    )

    await db.commit()
    return {"status": "success", "association_id": str(assoc.id)}


@router.get("/properties/occupancy")
async def get_properties_occupancy(
    block_id: Optional[uuid.UUID] = Query(None),
    admin: Profile = Depends(require_role("administrator", "complaint_officer")),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Property)
        .options(
            selectinload(Property.block),
            selectinload(Property.property_residents)
            .selectinload(PropertyResident.resident)
            .selectinload(Resident.profile),
            selectinload(Property.complaints),
        )
    )
    if block_id:
        stmt = stmt.where(Property.block_id == block_id)
    stmt = stmt.order_by(Property.property_number)
    res = await db.execute(stmt)
    properties = res.scalars().all()

    today = datetime.date.today()
    results = []
    for p in properties:
        owner = None
        occupants = []
        for pr in p.property_residents:
            is_active_assoc = pr.valid_from <= today and (pr.valid_until is None or pr.valid_until >= today)
            if not is_active_assoc:
                continue
            person = {
                "profile_id": str(pr.resident.profile.id) if pr.resident and pr.resident.profile else None,
                "resident_id": str(pr.resident_id),
                "full_name": pr.resident.profile.full_name if pr.resident and pr.resident.profile else "Unknown",
                "phone": pr.resident.profile.phone if pr.resident and pr.resident.profile else None,
                "email": pr.resident.profile.email if pr.resident and pr.resident.profile else None,
                "relationship_type": pr.relationship_type,
                "is_primary_contact": pr.is_primary_contact,
                "valid_from": pr.valid_from.isoformat() if pr.valid_from else None,
                "valid_until": pr.valid_until.isoformat() if pr.valid_until else None,
            }
            if pr.relationship_type == "owner" and not owner:
                owner = person
            occupants.append(person)

        active_complaints = sum(1 for c in p.complaints if c.status not in ("closed", "cancelled"))

        results.append({
            "id": str(p.id),
            "property_number": p.property_number,
            "block_id": str(p.block_id),
            "block_name": p.block.name if p.block else None,
            "block_code": p.block.code if p.block else None,
            "property_type": p.property_type,
            "address_note": p.address_note,
            "is_active": p.is_active,
            "owner": owner,
            "occupants": occupants,
            "occupancy_status": "Occupied" if occupants else "Vacant",
            "active_complaints_count": active_complaints,
        })

    return results



@router.patch("/users/{profile_id}/role")
async def update_user_role(
    profile_id: uuid.UUID,
    data: UpdateUserRoleRequest,
    request: Request,
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    target = await db.get(Profile, profile_id)
    if not target:
        raise NotFoundError("User profile not found.")

    old_role = target.role

    if old_role == "administrator" and data.role != "administrator":
        admin_count_res = await db.execute(
            select(func.count()).select_from(Profile).where(Profile.role == "administrator")
        )
        if admin_count_res.scalar_one() <= 1:
            raise ConflictError("Cannot remove the last remaining administrator.")

    target.role = data.role

    await log_audit_event(
        db,
        action="UPDATE_USER_ROLE",
        entity_type="profiles",
        entity_id=target.id,
        actor_profile_id=admin.id,
        request_id=request_id,
        old_values={"role": old_role},
        new_values={"role": data.role},
    )

    await db.commit()
    return {"status": "success", "profile_id": str(target.id), "new_role": data.role}


@router.get("/audit-logs", response_model=PaginatedResponse[AuditLogResponse])
async def list_audit_logs(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    entity_type: Optional[str] = Query(None),
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(AuditLog).options(selectinload(AuditLog.actor))
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total_res = await db.execute(count_stmt)
    total = total_res.scalar_one()

    stmt = stmt.order_by(desc(AuditLog.created_at)).offset((page - 1) * page_size).limit(page_size)
    res = await db.execute(stmt)
    logs = res.scalars().all()

    items = []
    for log_entry in logs:
        items.append(
            AuditLogResponse(
                id=log_entry.id,
                actor_profile_id=log_entry.actor_profile_id,
                actor_name=log_entry.actor.full_name if log_entry.actor else "System",
                action=log_entry.action,
                entity_type=log_entry.entity_type,
                entity_id=log_entry.entity_id,
                request_id=log_entry.request_id,
                old_values=log_entry.old_values,
                new_values=log_entry.new_values,
                created_at=log_entry.created_at,
            )
        )
    pages = math.ceil(total / page_size) if total > 0 else 0

    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get("/analytics/overview")
async def get_admin_analytics_overview(
    start_date: Optional[datetime.date] = Query(None, description="Filter complaints submitted on/after this date"),
    end_date: Optional[datetime.date] = Query(None, description="Filter complaints submitted on/before this date"),
    admin: Profile = Depends(require_role("administrator", "complaint_officer")),
    db: AsyncSession = Depends(get_db),
):
    """Society-wide overview for the admin panel: complaints per flat/category and overall solving accuracy."""
    date_filters = []
    if start_date:
        date_filters.append(
            Complaint.submitted_at >= datetime.datetime.combine(start_date, datetime.time.min, tzinfo=datetime.timezone.utc)
        )
    if end_date:
        date_filters.append(
            Complaint.submitted_at <= datetime.datetime.combine(end_date, datetime.time.max, tzinfo=datetime.timezone.utc)
        )

    # Complaints grouped by property (which flat/house files the most complaints)
    prop_stmt = (
        select(
            Property.property_number,
            Block.name.label("block_name"),
            func.count(Complaint.id).label("total_complaints"),
        )
        .join(Block, Property.block_id == Block.id)
        .join(Complaint, Complaint.property_id == Property.id)
        .group_by(Property.id, Property.property_number, Block.name)
        .order_by(desc(func.count(Complaint.id)))
    )
    if date_filters:
        prop_stmt = prop_stmt.where(*date_filters)
    prop_res = await db.execute(prop_stmt)
    complaints_by_property = [
        {"property_number": row.property_number, "block_name": row.block_name, "total_complaints": row.total_complaints}
        for row in prop_res.all()
    ]

    # Complaints grouped by category (which kind of problem is most common)
    cat_stmt = (
        select(Category.name.label("category_name"), func.count(Complaint.id).label("total_complaints"))
        .join(Complaint, Complaint.category_id == Category.id)
        .group_by(Category.id, Category.name)
        .order_by(desc(func.count(Complaint.id)))
    )
    if date_filters:
        cat_stmt = cat_stmt.where(*date_filters)
    cat_res = await db.execute(cat_stmt)
    complaints_by_category = [
        {"category_name": row.category_name, "total_complaints": row.total_complaints} for row in cat_res.all()
    ]

    # User counts by role (not date-scoped - this reflects current registered users)
    role_stmt = select(Profile.role, func.count()).group_by(Profile.role)
    role_res = await db.execute(role_stmt)
    role_counts = {row[0]: row[1] for row in role_res.all()}

    # Complaint status breakdown
    total_stmt = select(func.count(Complaint.id))
    resolved_stmt = select(func.count(Complaint.id)).where(Complaint.status == "closed")
    pending_stmt = select(func.count(Complaint.id)).where(Complaint.status.not_in(["closed", "cancelled"]))
    if date_filters:
        total_stmt = total_stmt.where(*date_filters)
        resolved_stmt = resolved_stmt.where(*date_filters)
        pending_stmt = pending_stmt.where(*date_filters)
    total_complaints = (await db.execute(total_stmt)).scalar_one()
    resolved_complaints = (await db.execute(resolved_stmt)).scalar_one()
    pending_complaints = (await db.execute(pending_stmt)).scalar_one()

    # Solving accuracy: of resident confirmation responses (for complaints in range), % accepted first-try
    outcome_stmt = (
        select(ResolutionConfirmation.outcome, func.count())
        .join(Complaint, ResolutionConfirmation.complaint_id == Complaint.id)
        .group_by(ResolutionConfirmation.outcome)
    )
    if date_filters:
        outcome_stmt = outcome_stmt.where(*date_filters)
    outcome_res = await db.execute(outcome_stmt)
    outcome_counts = {row[0]: row[1] for row in outcome_res.all()}
    confirmed = outcome_counts.get("confirmed", 0)
    rejected = outcome_counts.get("rejected", 0)
    total_responses = confirmed + rejected
    solving_accuracy_percent = round((confirmed / total_responses) * 100, 1) if total_responses > 0 else None

    return {
        "complaints_by_property": complaints_by_property,
        "complaints_by_category": complaints_by_category,
        "total_residents": role_counts.get("resident", 0),
        "total_officers": role_counts.get("complaint_officer", 0),
        "total_staff": role_counts.get("field_staff", 0),
        "total_admins": role_counts.get("administrator", 0),
        "total_complaints": total_complaints,
        "resolved_complaints": resolved_complaints,
        "pending_complaints": pending_complaints,
        "solving_accuracy_percent": solving_accuracy_percent,
        "confirmed_count": confirmed,
        "rejected_count": rejected,
    }


@router.get("/fund/overview")
async def get_fund_overview_endpoint(
    start_date: Optional[datetime.date] = Query(None),
    end_date: Optional[datetime.date] = Query(None),
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    """Society maintenance fund balance and expense history - administrator only."""
    return await get_fund_overview(db, start_date, end_date)
