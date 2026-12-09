import datetime
import uuid
from typing import List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ForbiddenError, NotFoundError
from app.core.permissions import check_property_authorization
from app.models.entities import Block, DocumentRequest, Profile, Property, Resident
from app.schemas.document_schemas import DocumentRequestCreate
from app.services.audit_service import log_audit_event
from app.services.notification_service import notify_profiles, notify_roles


async def _property_labels(db: AsyncSession, property_ids: List[uuid.UUID]) -> dict:
    """Batched in one query — avoids an N+1 query per document request row."""
    if not property_ids:
        return {}
    result = await db.execute(
        select(Property.id, Block.name, Property.property_number)
        .join(Block, Property.block_id == Block.id)
        .where(Property.id.in_(property_ids))
    )
    return {pid: f"{block_name} - {property_number}" for pid, block_name, property_number in result.all()}


async def create_document_request(
    db: AsyncSession,
    data: DocumentRequestCreate,
    resident: Resident,
    request_id: Optional[str] = None,
) -> DocumentRequest:
    is_authorized = await check_property_authorization(db, resident.id, data.property_id)
    if not is_authorized:
        raise ForbiddenError("You are not currently associated with this property.")

    doc_request = DocumentRequest(
        resident_id=resident.id,
        property_id=data.property_id,
        request_type=data.request_type,
        note=data.note,
    )
    db.add(doc_request)
    await db.flush()

    await log_audit_event(
        db,
        action="CREATE_DOCUMENT_REQUEST",
        entity_type="document_requests",
        entity_id=doc_request.id,
        actor_profile_id=resident.profile_id,
        request_id=request_id,
        new_values={"request_type": data.request_type},
    )

    await notify_roles(
        db,
        ("administrator",),
        "document_request",
        "New Document Request",
        f"A resident requested a {data.request_type.replace('_', ' ')}.",
        target_type="document_request",
        target_id=doc_request.id,
    )

    await db.commit()
    await db.refresh(doc_request)
    return doc_request


async def list_document_requests(db: AsyncSession, resident: Optional[Resident] = None) -> List[dict]:
    query = (
        select(DocumentRequest, Profile.full_name.label("resident_name"))
        .join(Resident, Resident.id == DocumentRequest.resident_id)
        .join(Profile, Profile.id == Resident.profile_id)
    )
    if resident is not None:
        query = query.where(DocumentRequest.resident_id == resident.id)
    query = query.order_by(DocumentRequest.created_at.desc())

    result = await db.execute(query)
    rows = result.all()
    labels = await _property_labels(db, [dr.property_id for dr, _ in rows])
    items = []
    for doc_request, resident_name in rows:
        items.append({
            "id": doc_request.id,
            "resident_id": doc_request.resident_id,
            "resident_name": resident_name,
            "property_id": doc_request.property_id,
            "property_label": labels.get(doc_request.property_id),
            "request_type": doc_request.request_type,
            "note": doc_request.note,
            "status": doc_request.status,
            "admin_note": doc_request.admin_note,
            "processed_by": doc_request.processed_by,
            "created_at": doc_request.created_at,
            "processed_at": doc_request.processed_at,
        })
    return items


async def update_document_request_status(
    db: AsyncSession,
    request_id_param: uuid.UUID,
    status: str,
    admin_note: Optional[str],
    actor_profile: Profile,
    request_id: Optional[str] = None,
) -> DocumentRequest:
    doc_request = await db.get(DocumentRequest, request_id_param)
    if not doc_request:
        raise NotFoundError("Document request not found.")

    old_status = doc_request.status
    doc_request.status = status
    doc_request.admin_note = admin_note
    doc_request.processed_by = actor_profile.id
    doc_request.processed_at = datetime.datetime.now(datetime.timezone.utc)

    await log_audit_event(
        db,
        action="UPDATE_DOCUMENT_REQUEST_STATUS",
        entity_type="document_requests",
        entity_id=doc_request.id,
        actor_profile_id=actor_profile.id,
        request_id=request_id,
        old_values={"status": old_status},
        new_values={"status": status},
    )

    resident_obj = await db.get(Resident, doc_request.resident_id)
    if resident_obj:
        verb = "issued" if status == "issued" else "rejected"
        body = admin_note or f"Your {doc_request.request_type.replace('_', ' ')} request has been {verb}."
        await notify_profiles(
            db,
            [resident_obj.profile_id],
            "document_request",
            f"Document Request {verb.title()}",
            body,
            target_type="document_request",
            target_id=doc_request.id,
        )

    await db.commit()
    await db.refresh(doc_request)
    return doc_request
