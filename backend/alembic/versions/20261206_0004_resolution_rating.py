"""add rating column to resolution_confirmations

Revision ID: 20261206_0004
Revises: 20261206_0003
Create Date: 2026-12-06 04:00:00

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261206_0004'
down_revision: Union[str, None] = '20261206_0003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('resolution_confirmations', sa.Column('rating', sa.Integer(), nullable=True))
    op.create_check_constraint(
        'chk_resolution_rating_range',
        'resolution_confirmations',
        'rating IS NULL OR (rating BETWEEN 1 AND 5)',
    )


def downgrade() -> None:
    op.drop_constraint('chk_resolution_rating_range', 'resolution_confirmations', type_='check')
    op.drop_column('resolution_confirmations', 'rating')
