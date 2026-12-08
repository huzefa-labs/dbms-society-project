import datetime
import uuid
from typing import List, Optional, Sequence
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ForbiddenError, NotFoundError
from app.models.entities import Notification, Profile


async def create_notification(
    db: AsyncSession,
    recipient_profile_id: uuid.UUID,
    type: str,
    title: str,
    body: str,
    target_type: Optional[str] = None,
    target_id: Optional[uuid.UUID] = None,
) -> Notification:
    notification = Notification(
        recipient_profile_id=recipient_profile_id,
        type=type,
        title=title,
        body=body,
        target_type=target_type,
        target_id=target_id,
    )
    db.add(notification)
    await db.flush()
    return notification


async def notify_profiles(
    db: AsyncSession,
    recipient_profile_ids: Sequence[uuid.UUID],
    type: str,
    title: str,
    body: str,
    target_type: Optional[str] = None,
    target_id: Optional[uuid.UUID] = None,
) -> None:
    """Fire-and-forget fan-out to a specific set of profiles — callers add this to their
    existing transaction (flush only, no commit) so a notification failure can never
    silently drop the real mutation it describes."""
    for pid in {p for p in recipient_profile_ids if p is not None}:
        await create_notification(db, pid, type, title, body, target_type, target_id)


async def notify_roles(
    db: AsyncSession,
    roles: Sequence[str],
    type: str,
    title: str,
    body: str,
    exclude_profile_id: Optional[uuid.UUID] = None,
    target_type: Optional[str] = None,
    target_id: Optional[uuid.UUID] = None,
) -> None:
    result = await db.execute(select(Profile.id).where(Profile.role.in_(roles), Profile.is_active.is_(True)))
    ids = [row[0] for row in result.all() if row[0] != exclude_profile_id]
    await notify_profiles(db, ids, type, title, body, target_type, target_id)


async def list_notifications(db: AsyncSession, profile_id: uuid.UUID, limit: int = 50) -> List[Notification]:
    result = await db.execute(
        select(Notification)
        .where(Notification.recipient_profile_id == profile_id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
    )
    return result.scalars().all()


async def count_unread(db: AsyncSession, profile_id: uuid.UUID) -> int:
    result = await db.execute(
        select(func.count())
        .select_from(Notification)
        .where(Notification.recipient_profile_id == profile_id, Notification.read_at.is_(None))
    )
    return result.scalar_one()


async def mark_read(db: AsyncSession, notification_id: uuid.UUID, profile_id: uuid.UUID) -> Notification:
    notification = await db.get(Notification, notification_id)
    if not notification:
        raise NotFoundError("Notification not found.")
    if notification.recipient_profile_id != profile_id:
        raise ForbiddenError("Not your notification.")
    if notification.read_at is None:
        notification.read_at = datetime.datetime.now(datetime.timezone.utc)
        await db.commit()
        await db.refresh(notification)
    return notification


async def mark_all_read(db: AsyncSession, profile_id: uuid.UUID) -> int:
    result = await db.execute(
        select(Notification).where(Notification.recipient_profile_id == profile_id, Notification.read_at.is_(None))
    )
    unread = result.scalars().all()
    now = datetime.datetime.now(datetime.timezone.utc)
    for n in unread:
        n.read_at = now
    await db.commit()
    return len(unread)
