import uuid
from typing import List
from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import get_current_resident, require_role
from app.database import get_db
from app.models.entities import Profile, Resident
from app.schemas.dues_schemas import DuesUpdateRequest, GenerateDuesRequest, MonthlyDueResponse
from app.services.dues_service import (
    generate_monthly_dues,
    get_resident_dues,
    list_all_dues,
    mark_due_paid,
    submit_payment_proof,
)

router = APIRouter(prefix="", tags=["Society Dues"])


@router.post("/admin/dues/generate")
async def generate_dues(
    data: GenerateDuesRequest,
    request: Request,
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    return await generate_monthly_dues(db, data.amount_per_unit, data.billing_month, admin, request_id)


@router.get("/admin/dues", response_model=List[MonthlyDueResponse])
async def get_all_dues(
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await list_all_dues(db)


@router.patch("/admin/dues/{due_id}", response_model=MonthlyDueResponse)
async def update_due_status(
    due_id: uuid.UUID,
    data: DuesUpdateRequest,
    request: Request,
    admin: Profile = Depends(require_role("administrator")),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    due = await mark_due_paid(db, due_id, data.status, admin, request_id)
    return MonthlyDueResponse(
        id=due.id,
        property_id=due.property_id,
        property_number=None,
        billing_month=due.billing_month,
        amount=due.amount,
        status=due.status,
        paid_at=due.paid_at,
        created_at=due.created_at,
    )


@router.get("/me/dues", response_model=List[MonthlyDueResponse])
async def get_my_dues(
    resident: Resident = Depends(get_current_resident),
    db: AsyncSession = Depends(get_db),
):
    return await get_resident_dues(db, resident)


@router.post("/me/dues/{due_id}/submit-payment", response_model=MonthlyDueResponse)
async def submit_due_payment(
    due_id: uuid.UUID,
    request: Request,
    resident: Resident = Depends(get_current_resident),
    db: AsyncSession = Depends(get_db),
):
    request_id = getattr(request.state, "request_id", None)
    due = await submit_payment_proof(db, due_id, resident, request_id)
    rows = await get_resident_dues(db, resident)
    return next(r for r in rows if r["id"] == due.id)
