from typing import List
import uuid
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import get_current_resident, require_role
from app.database import get_db
from app.models.entities import Profile, Resident
from app.schemas.document_schemas import (
    DocumentRequestCreate,
    DocumentRequestResponse,
    DocumentRequestStatusUpdate,
)
from app.services.document_service import (
    create_document_request,
    list_document_requests,
    update_document_request_status,
)

router = APIRouter(prefix="/document-requests", tags=["Document Requests"])


@router.post("", response_model=DocumentRequestResponse, status_code=status.HTTP_201_CREATED)
async def request_document(
    data: DocumentRequestCreate,
    request: Request,
    resident: Resident = Depends(get_current_resident),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    doc_request = await create_document_request(db, data, resident, request_id)
    rows = await list_document_requests(db, resident)
    return next(r for r in rows if r["id"] == doc_request.id)


@router.get("/me", response_model=List[DocumentRequestResponse])
async def get_my_document_requests(
    resident: Resident = Depends(get_current_resident),
    db: AsyncSession = Depends(get_db),
):
    return await list_document_requests(db, resident)


@router.get("", response_model=List[DocumentRequestResponse])
async def get_all_document_requests(
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await list_document_requests(db)


@router.patch("/{request_id_param}/status", response_model=DocumentRequestResponse)
async def patch_document_request_status(
    request_id_param: uuid.UUID,
    data: DocumentRequestStatusUpdate,
    request: Request,
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    await update_document_request_status(
        db, request_id_param, data.status, data.admin_note, admin, request_id
    )
    rows = await list_document_requests(db)
    return next(r for r in rows if r["id"] == request_id_param)
