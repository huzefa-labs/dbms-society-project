import datetime
from typing import List
from sqlalchemy import case, distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.entities import (
    Block,
    Category,
    Complaint,
    Incident,
    IncidentComplaintLink,
    Profile,
    Property,
    ResolutionConfirmation,
    UtilityCase,
    UtilityCompany,
    WorkAssignment,
)
from app.schemas.report_schemas import (
    DashboardSummaryResponse,
    RecurringFaultItem,
    StaffWorkloadItem,
    UtilityPerformanceItem,
)


async def get_dashboard_summary(db: AsyncSession) -> DashboardSummaryResponse:
    now = datetime.datetime.now(datetime.timezone.utc)

    # 1. New complaints (submitted)
    new_c_res = await db.execute(
        select(func.count(Complaint.id)).where(Complaint.status == "submitted")
    )
    new_c = new_c_res.scalar_one()

    # 2. Pending complaints (not closed, not cancelled)
    pending_c_res = await db.execute(
        select(func.count(Complaint.id)).where(Complaint.status.not_in(["closed", "cancelled"]))
    )
    pending_c = pending_c_res.scalar_one()

    # 3. Open incidents
    open_inc_res = await db.execute(
        select(func.count(Incident.id)).where(Incident.status.not_in(["closed", "cancelled"]))
    )
    open_inc = open_inc_res.scalar_one()

    # 4. Pending confirmations
    conf_res = await db.execute(
        select(func.count(Complaint.id)).where(Complaint.status == "pending_confirmation")
    )
    conf_c = conf_res.scalar_one()

    # 5. Overdue utility cases (due date exists, in past, not terminal)
    overdue_res = await db.execute(
        select(func.count(UtilityCase.id)).where(
            UtilityCase.expected_resolution_at.is_not(None),
            UtilityCase.expected_resolution_at < now,
            UtilityCase.status.not_in(["resolved", "closed", "cancelled"]),
        )
    )
    overdue_u = overdue_res.scalar_one()

    # 6. Urgent open items
    urgent_c_res = await db.execute(
        select(func.count(Complaint.id)).where(
            Complaint.is_urgent.is_(True),
            Complaint.status.not_in(["closed", "cancelled"]),
        )
    )
    urgent_c = urgent_c_res.scalar_one()

    return DashboardSummaryResponse(
        new_complaints_count=new_c,
        pending_complaints_count=pending_c,
        open_incidents_count=open_inc,
        pending_confirmations_count=conf_c,
        overdue_utility_cases_count=overdue_u,
        urgent_open_items_count=urgent_c,
    )


async def get_recurring_fault_report(db: AsyncSession, days: int = 90) -> List[RecurringFaultItem]:
    cutoff = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=days)

    stmt = (
        select(
            func.coalesce(Block.name, "General Society").label("block_name"),
            Category.name.label("category_name"),
            Incident.area_description,
            func.count(distinct(Incident.id)).label("incident_count"),
        )
        .join(Category, Incident.category_id == Category.id)
        .outerjoin(IncidentComplaintLink, Incident.id == IncidentComplaintLink.incident_id)
        .outerjoin(Complaint, IncidentComplaintLink.complaint_id == Complaint.id)
        .outerjoin(Property, Complaint.property_id == Property.id)
        .outerjoin(Block, Property.block_id == Block.id)
        .where(Incident.created_at >= cutoff)
        .group_by(Block.name, Category.name, Incident.area_description)
        .order_by(func.count(distinct(Incident.id)).desc())
    )

    res = await db.execute(stmt)
    items = []
    for row in res.all():
        items.append(
            RecurringFaultItem(
                block_name=row.block_name,
                category_name=row.category_name,
                area_description=row.area_description,
                incident_count=row.incident_count,
            )
        )
    return items


async def get_staff_workload_report(db: AsyncSession) -> List[StaffWorkloadItem]:
    stmt = (
        select(
            Profile.id.label("staff_profile_id"),
            Profile.full_name.label("staff_name"),
            func.count(case((WorkAssignment.status == "assigned", 1))).label("assigned_count"),
            func.count(case((WorkAssignment.status == "in_progress", 1))).label("in_progress_count"),
            func.count(case((WorkAssignment.status == "blocked", 1))).label("blocked_count"),
            func.count(WorkAssignment.id).label("total_active"),
        )
        .join(WorkAssignment, Profile.id == WorkAssignment.staff_profile_id)
        .where(
            Profile.role == "field_staff",
            Profile.is_active.is_(True),
            WorkAssignment.status.in_(["assigned", "accepted", "in_progress", "blocked"]),
            WorkAssignment.ended_at.is_(None),
        )
        .group_by(Profile.id, Profile.full_name)
    )

    res = await db.execute(stmt)
    workload_by_staff = {
        row.staff_profile_id: row for row in res.all()
    }

    # Separate query: average resolution time over COMPLETED assignments (excluded above
    # since the workload query only counts still-open work).
    completed_stmt = (
        select(
            Profile.id.label("staff_profile_id"),
            Profile.full_name.label("staff_name"),
            func.count(WorkAssignment.id).label("completed_count"),
            func.avg(
                func.extract("epoch", WorkAssignment.completed_at - WorkAssignment.started_at) / 3600.0
            ).label("avg_resolution_hours"),
        )
        .join(WorkAssignment, Profile.id == WorkAssignment.staff_profile_id)
        .where(
            Profile.role == "field_staff",
            WorkAssignment.status == "completed",
            WorkAssignment.started_at.is_not(None),
            WorkAssignment.completed_at.is_not(None),
        )
        .group_by(Profile.id, Profile.full_name)
    )
    completed_res = await db.execute(completed_stmt)
    completed_by_staff = {row.staff_profile_id: row for row in completed_res.all()}

    # Third query: average resident rating per staff member, traced through
    # work_assignments -> incidents -> incident_complaint_links -> complaints -> resolution_confirmations.
    rating_stmt = (
        select(
            WorkAssignment.staff_profile_id.label("staff_profile_id"),
            func.avg(ResolutionConfirmation.rating).label("avg_rating"),
            func.count(ResolutionConfirmation.rating).label("rating_count"),
        )
        .join(Incident, Incident.id == WorkAssignment.incident_id)
        .join(IncidentComplaintLink, IncidentComplaintLink.incident_id == Incident.id)
        .join(Complaint, Complaint.id == IncidentComplaintLink.complaint_id)
        .join(ResolutionConfirmation, ResolutionConfirmation.complaint_id == Complaint.id)
        .where(
            WorkAssignment.status == "completed",
            ResolutionConfirmation.outcome == "confirmed",
            ResolutionConfirmation.rating.is_not(None),
        )
        .group_by(WorkAssignment.staff_profile_id)
    )
    rating_res = await db.execute(rating_stmt)
    rating_by_staff = {row.staff_profile_id: row for row in rating_res.all()}

    all_staff_ids = set(workload_by_staff.keys()) | set(completed_by_staff.keys()) | set(rating_by_staff.keys())
    items = []
    for staff_id in all_staff_ids:
        w = workload_by_staff.get(staff_id)
        c = completed_by_staff.get(staff_id)
        r = rating_by_staff.get(staff_id)
        items.append(
            StaffWorkloadItem(
                staff_profile_id=staff_id,
                staff_name=(w.staff_name if w else c.staff_name),
                assigned_count=w.assigned_count if w else 0,
                in_progress_count=w.in_progress_count if w else 0,
                blocked_count=w.blocked_count if w else 0,
                total_active=w.total_active if w else 0,
                completed_count=c.completed_count if c else 0,
                avg_resolution_hours=round(c.avg_resolution_hours, 1) if c and c.avg_resolution_hours is not None else None,
                avg_rating=round(r.avg_rating, 1) if r and r.avg_rating is not None else None,
                rating_count=r.rating_count if r else 0,
            )
        )
    return items


async def get_utility_performance_report(db: AsyncSession) -> List[UtilityPerformanceItem]:
    stmt = select(UtilityCompany).options(selectinload(UtilityCompany.utility_cases))
    res = await db.execute(stmt)
    companies = res.scalars().all()

    items = []
    for company in companies:
        cases = company.utility_cases
        first_response_hours = [
            (c.first_response_at - c.submitted_at).total_seconds() / 3600
            for c in cases
            if c.first_response_at is not None
        ]
        resolution_hours = [
            (c.resolved_at - c.submitted_at).total_seconds() / 3600
            for c in cases
            if c.resolved_at is not None
        ]
        items.append(
            UtilityPerformanceItem(
                utility_company_id=company.id,
                utility_name=company.name,
                total_cases=len(cases),
                sample_count=len(first_response_hours),
                avg_first_response_hours=(
                    sum(first_response_hours) / len(first_response_hours) if first_response_hours else None
                ),
                avg_resolution_hours=(
                    sum(resolution_hours) / len(resolution_hours) if resolution_hours else None
                ),
            )
        )
    return items
