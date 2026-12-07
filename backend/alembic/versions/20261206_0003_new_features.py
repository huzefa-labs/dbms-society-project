"""add announcements, polls, monthly dues, facility booking

Revision ID: 20261206_0003
Revises: 20261125_0002
Create Date: 2026-12-06 00:00:00

"""
import uuid
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '20261206_0003'
down_revision: Union[str, None] = '20261125_0002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ---------------- Announcements ----------------
    op.create_table(
        'announcements',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('title', sa.String(200), nullable=False),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('severity', sa.String(20), nullable=False, server_default='info'),
        sa.Column('posted_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('profiles.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.CheckConstraint("severity IN ('info', 'warning', 'event')", name='chk_announcements_severity'),
    )

    # ---------------- Polls ----------------
    op.create_table(
        'polls',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('question', sa.String(300), nullable=False),
        sa.Column('created_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('profiles.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
    )
    op.create_table(
        'poll_options',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('poll_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('polls.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('label', sa.String(150), nullable=False),
    )
    op.create_table(
        'poll_votes',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('poll_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('polls.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('option_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('poll_options.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('resident_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('residents.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.UniqueConstraint('poll_id', 'resident_id', name='uq_poll_votes_one_per_resident'),
    )

    # ---------------- Monthly dues ----------------
    op.create_table(
        'monthly_dues',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('property_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('properties.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('billing_month', sa.Date(), nullable=False),
        sa.Column('amount', sa.Numeric(12, 2), nullable=False),
        sa.Column('status', sa.String(20), nullable=False, server_default='unpaid'),
        sa.Column('paid_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('recorded_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('profiles.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.CheckConstraint("status IN ('unpaid', 'paid')", name='chk_monthly_dues_status'),
        sa.UniqueConstraint('property_id', 'billing_month', name='uq_monthly_dues_property_month'),
    )

    # ---------------- Facilities + bookings ----------------
    op.create_table(
        'facilities',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('name', sa.String(150), nullable=False, unique=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('capacity', sa.Integer(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
    )
    op.create_table(
        'facility_bookings',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('facility_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('facilities.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('resident_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('residents.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('start_time', sa.DateTime(timezone=True), nullable=False),
        sa.Column('end_time', sa.DateTime(timezone=True), nullable=False),
        sa.Column('status', sa.String(20), nullable=False, server_default='requested'),
        sa.Column('purpose', sa.Text(), nullable=True),
        sa.Column('approved_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('profiles.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.CheckConstraint("status IN ('requested', 'approved', 'rejected', 'cancelled')", name='chk_facility_bookings_status'),
        sa.CheckConstraint('end_time > start_time', name='chk_facility_bookings_time_order'),
    )
    op.create_index('ix_facility_bookings_facility', 'facility_bookings', ['facility_id', 'status'])

    # Seed 4 starter facilities so there's no facility-management UI to build.
    facilities_table = sa.table(
        'facilities',
        sa.column('id', postgresql.UUID(as_uuid=True)),
        sa.column('name', sa.String),
        sa.column('description', sa.Text),
        sa.column('capacity', sa.Integer),
        sa.column('is_active', sa.Boolean),
    )
    op.bulk_insert(facilities_table, [
        {'id': uuid.uuid4(), 'name': 'Community Hall', 'description': 'Indoor hall for functions and gatherings.', 'capacity': 150, 'is_active': True},
        {'id': uuid.uuid4(), 'name': 'BBQ Area', 'description': 'Outdoor barbecue and seating area.', 'capacity': 40, 'is_active': True},
        {'id': uuid.uuid4(), 'name': 'Badminton Court', 'description': 'Indoor badminton court.', 'capacity': 8, 'is_active': True},
        {'id': uuid.uuid4(), 'name': 'Guest Parking Slot', 'description': 'Reserved visitor parking bay near Block A gate.', 'capacity': 1, 'is_active': True},
    ])


def downgrade() -> None:
    op.drop_index('ix_facility_bookings_facility', table_name='facility_bookings')
    op.drop_table('facility_bookings')
    op.drop_table('facilities')
    op.drop_table('monthly_dues')
    op.drop_table('poll_votes')
    op.drop_table('poll_options')
    op.drop_table('polls')
    op.drop_table('announcements')
