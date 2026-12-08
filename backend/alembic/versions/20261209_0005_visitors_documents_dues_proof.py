"""add visitors, document requests, and dues payment-proof support

Revision ID: 20261209_0005
Revises: 20261206_0004
Create Date: 2026-12-09 00:00:00

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '20261209_0005'
down_revision: Union[str, None] = '20261206_0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Widen monthly_dues.status so a resident can submit proof of payment and
    # have it sit in review before an admin confirms it.
    op.drop_constraint('chk_monthly_dues_status', 'monthly_dues', type_='check')
    op.create_check_constraint(
        'chk_monthly_dues_status',
        'monthly_dues',
        "status IN ('unpaid', 'pending_verification', 'paid')",
    )

    # Widen attachments.entity_type to cover payment-proof uploads and document requests.
    op.drop_constraint('chk_attachments_entity_type', 'attachments', type_='check')
    op.create_check_constraint(
        'chk_attachments_entity_type',
        'attachments',
        "entity_type IN ('complaint', 'incident', 'utility_case', 'assignment', 'monthly_due', 'document_request')",
    )

    op.create_table(
        'visitors',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('resident_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('residents.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('visitor_name', sa.String(150), nullable=False),
        sa.Column('visitor_phone', sa.String(30), nullable=True),
        sa.Column('purpose', sa.Text(), nullable=True),
        sa.Column('expected_date', sa.Date(), nullable=False),
        sa.Column('status', sa.String(20), nullable=False, server_default='expected'),
        sa.Column('checked_in_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('checked_out_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.CheckConstraint(
            "status IN ('expected', 'checked_in', 'checked_out', 'cancelled')",
            name='chk_visitors_status',
        ),
    )
    op.create_index('ix_visitors_resident_id', 'visitors', ['resident_id'])
    op.create_index('ix_visitors_expected_date', 'visitors', ['expected_date'])

    op.create_table(
        'document_requests',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('resident_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('residents.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('property_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('properties.id', ondelete='RESTRICT'), nullable=False),
        sa.Column('request_type', sa.String(40), nullable=False),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('status', sa.String(20), nullable=False, server_default='pending'),
        sa.Column('admin_note', sa.Text(), nullable=True),
        sa.Column('processed_by', postgresql.UUID(as_uuid=True), sa.ForeignKey('profiles.id', ondelete='SET NULL'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('processed_at', sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "request_type IN ('residency_certificate', 'noc', 'ownership_proof', 'other')",
            name='chk_document_requests_type',
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'issued', 'rejected')",
            name='chk_document_requests_status',
        ),
    )
    op.create_index('ix_document_requests_resident_id', 'document_requests', ['resident_id'])


def downgrade() -> None:
    op.drop_table('document_requests')
    op.drop_table('visitors')

    op.drop_constraint('chk_attachments_entity_type', 'attachments', type_='check')
    op.create_check_constraint(
        'chk_attachments_entity_type',
        'attachments',
        "entity_type IN ('complaint', 'incident', 'utility_case', 'assignment')",
    )

    op.drop_constraint('chk_monthly_dues_status', 'monthly_dues', type_='check')
    op.create_check_constraint(
        'chk_monthly_dues_status',
        'monthly_dues',
        "status IN ('unpaid', 'paid')",
    )
