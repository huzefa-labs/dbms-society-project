"""add society fund and fund transactions

Revision ID: 20261125_0002
Revises: 20261114_0001
Create Date: 2026-11-25 02:00:00

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '20261125_0002'
down_revision: Union[str, None] = '20261114_0001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'society_funds',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('monthly_budget', sa.Numeric(12, 2), nullable=False, server_default='70000'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
    )

    op.create_table(
        'fund_transactions',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('fund_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('society_funds.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('complaint_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('complaints.id', ondelete='RESTRICT'), nullable=True),
        sa.Column('category_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('categories.id', ondelete='SET NULL'), nullable=True),
        sa.Column('amount', sa.Numeric(12, 2), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.CheckConstraint('amount > 0', name='chk_fund_transaction_amount_positive'),
    )
    op.create_index('ix_fund_transactions_created_at', 'fund_transactions', ['created_at'])


def downgrade() -> None:
    op.drop_index('ix_fund_transactions_created_at', table_name='fund_transactions')
    op.drop_table('fund_transactions')
    op.drop_table('society_funds')
