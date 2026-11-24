import datetime
import uuid
from decimal import Decimal
from typing import Optional
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.entities import Complaint, FundTransaction, SocietyFund

# Flat estimated repair cost per complaint category (PKR). A simple, demo-friendly
# cost model - not a real invoicing system.
CATEGORY_COST_MAP = {
    "Electricity": Decimal("2500"),
    "Water": Decimal("2000"),
    "Gas": Decimal("2200"),
    "Sewerage": Decimal("1800"),
    "Streetlights": Decimal("1200"),
    "Others": Decimal("1000"),
}
DEFAULT_COST = Decimal("1000")
URGENT_MULTIPLIER = Decimal("1.5")


async def get_or_create_fund(db: AsyncSession) -> SocietyFund:
    res = await db.execute(select(SocietyFund).limit(1))
    fund = res.scalars().first()
    if not fund:
        fund = SocietyFund(id=uuid.uuid4(), monthly_budget=Decimal("70000"))
        db.add(fund)
        await db.flush()
    return fund


async def create_bill_for_complaint(db: AsyncSession, complaint: Complaint) -> FundTransaction:
    """Generates an expense bill against the society fund when a complaint is resolved/closed."""
    fund = await get_or_create_fund(db)

    category_name = complaint.category.name if complaint.category else "Others"
    base_cost = CATEGORY_COST_MAP.get(category_name, DEFAULT_COST)
    amount = base_cost * URGENT_MULTIPLIER if complaint.is_urgent else base_cost

    transaction = FundTransaction(
        id=uuid.uuid4(),
        fund_id=fund.id,
        complaint_id=complaint.id,
        category_id=complaint.category_id,
        amount=amount,
        description=f"Repair cost for {complaint.complaint_number} ({category_name}){' - urgent surcharge applied' if complaint.is_urgent else ''}",
    )
    db.add(transaction)
    return transaction


async def get_fund_overview(
    db: AsyncSession,
    start_date: Optional[datetime.date] = None,
    end_date: Optional[datetime.date] = None,
) -> dict:
    fund = await get_or_create_fund(db)

    date_filters = []
    if start_date:
        date_filters.append(
            FundTransaction.created_at >= datetime.datetime.combine(start_date, datetime.time.min, tzinfo=datetime.timezone.utc)
        )
    if end_date:
        date_filters.append(
            FundTransaction.created_at <= datetime.datetime.combine(end_date, datetime.time.max, tzinfo=datetime.timezone.utc)
        )

    # Spending within the selected range (for the chart/summary)
    range_stmt = select(func.coalesce(func.sum(FundTransaction.amount), 0)).where(FundTransaction.fund_id == fund.id)
    if date_filters:
        range_stmt = range_stmt.where(*date_filters)
    total_spent_in_range = (await db.execute(range_stmt)).scalar_one()

    # All-time spend determines the real remaining balance of the fund
    all_time_stmt = select(func.coalesce(func.sum(FundTransaction.amount), 0)).where(FundTransaction.fund_id == fund.id)
    total_spent_all_time = (await db.execute(all_time_stmt)).scalar_one()

    txn_stmt = (
        select(FundTransaction)
        .options(selectinload(FundTransaction.category))
        .where(FundTransaction.fund_id == fund.id)
        .order_by(FundTransaction.created_at.desc())
    )
    if date_filters:
        txn_stmt = txn_stmt.where(*date_filters)
    transactions = (await db.execute(txn_stmt)).scalars().all()

    return {
        "monthly_budget": fund.monthly_budget,
        "total_spent_all_time": total_spent_all_time,
        "remaining_balance": fund.monthly_budget - total_spent_all_time,
        "total_spent_in_range": total_spent_in_range,
        "transaction_count_in_range": len(transactions),
        "transactions": [
            {
                "id": t.id,
                "complaint_id": t.complaint_id,
                "category_name": t.category.name if t.category else None,
                "amount": t.amount,
                "description": t.description,
                "created_at": t.created_at,
            }
            for t in transactions
        ],
    }
