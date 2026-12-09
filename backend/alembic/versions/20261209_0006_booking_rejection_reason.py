"""add rejection_reason to facility_bookings

Revision ID: 20261209_0006
Revises: 20261209_0005
Create Date: 2026-12-09 12:00:00

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261209_0006'
down_revision: Union[str, None] = '20261209_0005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('facility_bookings', sa.Column('rejection_reason', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('facility_bookings', 'rejection_reason')
