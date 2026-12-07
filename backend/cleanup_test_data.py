import asyncio
import uuid
from sqlalchemy import delete, select
from app.database import AsyncSessionLocal
from app.models.entities import (
    AssignmentUpdate,
    Complaint,
    ComplaintStatusHistory,
    Incident,
    IncidentComplaintLink,
    IncidentStatusHistory,
    ResolutionConfirmation,
    UtilityCase,
    UtilityCaseUpdate,
    WorkAssignment,
)

COMPLAINT_IDS = [
    uuid.UUID("ba8c2577-c910-4763-9658-965134eaf011"),  # CMS-2026-000001
    uuid.UUID("5fc34012-eb1c-4f3b-9c8c-b1d782c272ec"),  # CMS-2026-000002
    uuid.UUID("44d3cdaf-9c41-480c-92c3-6b326e9a2635"),  # CMS-2026-000003
    uuid.UUID("18f2e5e7-074d-4ed5-a4de-c1f02deb57c5"),  # CMS-2026-000004
    uuid.UUID("622eb374-a0c3-4fbc-a3b9-46e970b5de93"),  # CMS-2026-000005
    uuid.UUID("fd18e109-e9ba-48f2-ac87-75c9bdcc8642"),  # CMS-2026-000006
    uuid.UUID("6c2670df-10db-41ba-a1eb-0398716f05f7"),  # CMS-2026-000007
    uuid.UUID("1d8a1550-25dd-46ab-a7e0-edcd0cec7c0d"),  # CMS-2026-000008
]

INCIDENT_IDS = [
    uuid.UUID("0325a01e-e2a5-477f-bb72-318a1b180e2e"),  # INC-2026-000001
    uuid.UUID("d102157d-127b-4fdf-a0be-d29ffe08cfd2"),  # INC-2026-000002
    uuid.UUID("fe219c1a-fc15-4c4f-b064-e6fc641c62a7"),  # INC-2026-000003
    uuid.UUID("dcf91c95-a4e5-4066-aad0-60a359764dff"),  # INC-2026-000004
    uuid.UUID("0178d546-a0c9-4c83-b04e-69efd838b72b"),  # INC-2026-000005
]


async def main():
    async with AsyncSessionLocal() as db:
        # Work assignments + their update history for the test incidents
        asg_res = await db.execute(select(WorkAssignment.id).where(WorkAssignment.incident_id.in_(INCIDENT_IDS)))
        assignment_ids = [row[0] for row in asg_res.all()]
        if assignment_ids:
            await db.execute(delete(AssignmentUpdate).where(AssignmentUpdate.assignment_id.in_(assignment_ids)))
            await db.execute(delete(WorkAssignment).where(WorkAssignment.id.in_(assignment_ids)))

        # Utility cases + their update history for the test incidents
        case_res = await db.execute(select(UtilityCase.id).where(UtilityCase.incident_id.in_(INCIDENT_IDS)))
        case_ids = [row[0] for row in case_res.all()]
        if case_ids:
            await db.execute(delete(UtilityCaseUpdate).where(UtilityCaseUpdate.utility_case_id.in_(case_ids)))
            await db.execute(delete(UtilityCase).where(UtilityCase.id.in_(case_ids)))

        # Incident status history
        await db.execute(delete(IncidentStatusHistory).where(IncidentStatusHistory.incident_id.in_(INCIDENT_IDS)))

        # Complaint-level child rows
        await db.execute(delete(ResolutionConfirmation).where(ResolutionConfirmation.complaint_id.in_(COMPLAINT_IDS)))
        await db.execute(delete(ComplaintStatusHistory).where(ComplaintStatusHistory.complaint_id.in_(COMPLAINT_IDS)))
        await db.execute(delete(IncidentComplaintLink).where(IncidentComplaintLink.complaint_id.in_(COMPLAINT_IDS)))

        # Now safe to delete complaints and incidents themselves
        await db.execute(delete(Complaint).where(Complaint.id.in_(COMPLAINT_IDS)))
        await db.execute(delete(Incident).where(Incident.id.in_(INCIDENT_IDS)))

        await db.commit()
        print(f"Deleted {len(COMPLAINT_IDS)} complaints and {len(INCIDENT_IDS)} incidents (test data cleanup).")


if __name__ == "__main__":
    asyncio.run(main())
