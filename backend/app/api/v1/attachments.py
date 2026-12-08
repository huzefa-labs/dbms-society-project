import uuid
from typing import List, Optional
import httpx
from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import BadRequestError, ForbiddenError, NotFoundError
from app.core.permissions import check_property_authorization, get_current_profile
from app.database import get_db
from app.models.entities import Attachment, Complaint, DocumentRequest, MonthlyDue, Profile, Resident

router = APIRouter(prefix="/attachments", tags=["Attachments & Storage"])
settings = get_settings()

ALLOWED_MIMES = {"image/jpeg", "image/png", "image/webp", "application/pdf"}
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10MB


class AttachmentResponse(BaseModel):
    id: uuid.UUID
    entity_type: str
    entity_id: uuid.UUID
    file_name: str
    storage_path: str
    mime_type: str
    file_size_bytes: int
    download_url: Optional[str] = None


def build_download_url(storage_path: str) -> str:
    return f"{settings.SUPABASE_URL}/storage/v1/object/public/{settings.SUPABASE_STORAGE_BUCKET}/{storage_path}"


async def _assert_can_access_entity(db: AsyncSession, profile: Profile, entity_type: str, entity_id: uuid.UUID) -> None:
    """Residents may only attach/view files on their own records; other roles are unrestricted."""
    if profile.role != "resident":
        return

    resident_res = await db.execute(select(Resident).where(Resident.profile_id == profile.id))
    resident = resident_res.scalars().first()
    if not resident:
        raise ForbiddenError("Resident profile not found.")

    if entity_type == "complaint":
        complaint = await db.get(Complaint, entity_id)
        if not complaint:
            raise NotFoundError("Complaint not found.")
        if complaint.resident_id != resident.id:
            raise ForbiddenError("You do not have permission to access attachments for this complaint.")
    elif entity_type == "monthly_due":
        due = await db.get(MonthlyDue, entity_id)
        if not due:
            raise NotFoundError("Due not found.")
        if not await check_property_authorization(db, resident.id, due.property_id):
            raise ForbiddenError("You do not have permission to access attachments for this due.")
    elif entity_type == "document_request":
        doc_request = await db.get(DocumentRequest, entity_id)
        if not doc_request:
            raise NotFoundError("Document request not found.")
        if doc_request.resident_id != resident.id:
            raise ForbiddenError("You do not have permission to access attachments for this request.")
    else:
        raise ForbiddenError("Residents may only attach files to their own complaints, dues, or document requests.")


@router.post("/upload", response_model=AttachmentResponse, status_code=status.HTTP_201_CREATED)
async def upload_attachment(
    entity_type: str = Query(..., description="complaint, incident, utility_case, assignment, monthly_due, document_request"),
    entity_id: uuid.UUID = Query(...),
    file: UploadFile = File(...),
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    """Uploads the file bytes to Supabase Storage (server-side, via service role key) and
    records the attachment. Routed through the backend rather than directly from the browser
    because the frontend's Supabase anon key has no storage write policy for demo sessions."""
    if file.content_type not in ALLOWED_MIMES:
        raise BadRequestError("File type not allowed. Supported formats: JPG, PNG, WEBP, PDF.")

    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE_BYTES:
        raise BadRequestError("File too large. Maximum size is 10MB.")
    if len(contents) == 0:
        raise BadRequestError("Uploaded file is empty.")

    await _assert_can_access_entity(db, profile, entity_type, entity_id)

    safe_name = (file.filename or "upload").replace(" ", "_")
    storage_path = f"{entity_type}/{entity_id}/{uuid.uuid4()}_{safe_name}"

    upload_url = f"{settings.SUPABASE_URL}/storage/v1/object/{settings.SUPABASE_STORAGE_BUCKET}/{storage_path}"
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            upload_url,
            headers={
                "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
                "Content-Type": file.content_type,
            },
            content=contents,
        )
    if resp.status_code not in (200, 201):
        raise BadRequestError(f"Failed to upload file to storage: {resp.text}")

    attachment = Attachment(
        entity_type=entity_type,
        entity_id=entity_id,
        uploader_profile_id=profile.id,
        file_name=file.filename or "upload",
        storage_path=storage_path,
        mime_type=file.content_type,
        file_size_bytes=len(contents),
    )
    db.add(attachment)
    await db.commit()
    await db.refresh(attachment)

    return AttachmentResponse(
        id=attachment.id,
        entity_type=attachment.entity_type,
        entity_id=attachment.entity_id,
        file_name=attachment.file_name,
        storage_path=attachment.storage_path,
        mime_type=attachment.mime_type,
        file_size_bytes=attachment.file_size_bytes,
        download_url=build_download_url(attachment.storage_path),
    )


@router.get("", response_model=List[AttachmentResponse])
async def list_attachments(
    entity_type: str = Query(...),
    entity_id: uuid.UUID = Query(...),
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    """Lists every file attached to a given complaint/incident/etc, so it stays visible
    throughout that record's lifecycle (triage, assignment, resolution, confirmation)."""
    await _assert_can_access_entity(db, profile, entity_type, entity_id)

    res = await db.execute(
        select(Attachment)
        .where(Attachment.entity_type == entity_type, Attachment.entity_id == entity_id)
        .order_by(Attachment.created_at.asc())
    )
    attachments = res.scalars().all()
    return [
        AttachmentResponse(
            id=a.id,
            entity_type=a.entity_type,
            entity_id=a.entity_id,
            file_name=a.file_name,
            storage_path=a.storage_path,
            mime_type=a.mime_type,
            file_size_bytes=a.file_size_bytes,
            download_url=build_download_url(a.storage_path),
        )
        for a in attachments
    ]


@router.get("/bulk")
async def list_attachments_bulk(
    entity_type: str = Query(...),
    entity_ids: str = Query(..., description="Comma-separated entity ids"),
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    """Same access rules as list_attachments, but for many entities in one round trip —
    the complaints list screen was firing one request (plus CORS preflight) per complaint,
    which dominated load time once a resident had more than a few complaints."""
    try:
        ids = [uuid.UUID(part) for part in entity_ids.split(",") if part]
    except ValueError:
        raise BadRequestError("entity_ids must be a comma-separated list of UUIDs.")

    if not ids:
        return {}

    if profile.role == "resident":
        if entity_type != "complaint":
            raise ForbiddenError("Residents may only view attachments on their own complaints.")
        resident_res = await db.execute(select(Resident).where(Resident.profile_id == profile.id))
        resident = resident_res.scalars().first()
        if not resident:
            raise ForbiddenError("Resident profile not found.")
        owned_res = await db.execute(
            select(Complaint.id).where(Complaint.id.in_(ids), Complaint.resident_id == resident.id)
        )
        owned_ids = {row[0] for row in owned_res.all()}
        ids = [i for i in ids if i in owned_ids]

    grouped: dict[str, list] = {str(i): [] for i in ids}
    if ids:
        res = await db.execute(
            select(Attachment)
            .where(Attachment.entity_type == entity_type, Attachment.entity_id.in_(ids))
            .order_by(Attachment.created_at.asc())
        )
        for a in res.scalars().all():
            grouped.setdefault(str(a.entity_id), []).append(
                AttachmentResponse(
                    id=a.id,
                    entity_type=a.entity_type,
                    entity_id=a.entity_id,
                    file_name=a.file_name,
                    storage_path=a.storage_path,
                    mime_type=a.mime_type,
                    file_size_bytes=a.file_size_bytes,
                    download_url=build_download_url(a.storage_path),
                )
            )
    return grouped


@router.get("/{attachment_id}/url")
async def get_attachment_download_url(
    attachment_id: uuid.UUID,
    profile: Profile = Depends(get_current_profile),
    db: AsyncSession = Depends(get_db),
):
    att = await db.get(Attachment, attachment_id)
    if not att:
        raise NotFoundError("Attachment not found.")

    await _assert_can_access_entity(db, profile, att.entity_type, att.entity_id)

    return {"url": build_download_url(att.storage_path), "file_name": att.file_name, "mime_type": att.mime_type}
