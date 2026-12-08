import datetime
import uuid
from typing import List, Optional
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.models.entities import Announcement, Poll, PollOption, PollVote, Profile, Resident
from app.schemas.community_schemas import AnnouncementCreate, PollCreate
from app.services.audit_service import log_audit_event
from app.services.notification_service import notify_roles

ALL_ROLES = ("resident", "complaint_officer", "field_staff", "administrator")


async def create_announcement(
    db: AsyncSession,
    data: AnnouncementCreate,
    actor_profile: Profile,
    request_id: Optional[str] = None,
) -> Announcement:
    announcement = Announcement(
        title=data.title,
        body=data.body,
        severity=data.severity,
        posted_by=actor_profile.id,
    )
    db.add(announcement)
    await db.flush()

    await log_audit_event(
        db,
        action="CREATE_ANNOUNCEMENT",
        entity_type="announcements",
        entity_id=announcement.id,
        actor_profile_id=actor_profile.id,
        request_id=request_id,
        new_values={"title": data.title, "severity": data.severity},
    )

    await notify_roles(
        db,
        ALL_ROLES,
        "announcement",
        f"New Announcement: {data.title}",
        data.body[:200],
        exclude_profile_id=actor_profile.id,
        target_type="announcement",
        target_id=announcement.id,
    )

    await db.commit()
    await db.refresh(announcement)
    return announcement


async def list_active_announcements(db: AsyncSession) -> List[dict]:
    result = await db.execute(
        select(Announcement, Profile.full_name.label("posted_by_name"))
        .join(Profile, Profile.id == Announcement.posted_by)
        .where(Announcement.is_active.is_(True))
        .order_by(Announcement.created_at.desc())
    )
    rows = result.all()
    items = []
    for announcement, posted_by_name in rows:
        items.append({
            "id": announcement.id,
            "title": announcement.title,
            "body": announcement.body,
            "severity": announcement.severity,
            "posted_by": announcement.posted_by,
            "posted_by_name": posted_by_name,
            "is_active": announcement.is_active,
            "created_at": announcement.created_at,
        })
    return items


async def deactivate_announcement(
    db: AsyncSession,
    announcement_id: uuid.UUID,
    actor_profile: Profile,
    request_id: Optional[str] = None,
) -> Announcement:
    announcement = await db.get(Announcement, announcement_id)
    if not announcement:
        raise NotFoundError("Announcement not found.")
    announcement.is_active = False

    await log_audit_event(
        db,
        action="DEACTIVATE_ANNOUNCEMENT",
        entity_type="announcements",
        entity_id=announcement.id,
        actor_profile_id=actor_profile.id,
        request_id=request_id,
    )

    await db.commit()
    await db.refresh(announcement)
    return announcement


async def create_poll(
    db: AsyncSession,
    data: PollCreate,
    actor_profile: Profile,
    request_id: Optional[str] = None,
) -> Poll:
    poll = Poll(question=data.question, created_by=actor_profile.id)
    db.add(poll)
    await db.flush()

    for opt in data.options:
        db.add(PollOption(poll_id=poll.id, label=opt.label))

    await log_audit_event(
        db,
        action="CREATE_POLL",
        entity_type="polls",
        entity_id=poll.id,
        actor_profile_id=actor_profile.id,
        request_id=request_id,
        new_values={"question": data.question, "option_count": len(data.options)},
    )

    await notify_roles(
        db,
        ("resident",),
        "poll",
        f"New Poll: {data.question}",
        "Cast your vote in the resident portal.",
        exclude_profile_id=actor_profile.id,
        target_type="poll",
        target_id=poll.id,
    )

    await db.commit()
    await db.refresh(poll)
    return poll


async def list_polls_with_results(db: AsyncSession, resident: Optional[Resident] = None) -> List[dict]:
    polls_result = await db.execute(
        select(Poll).where(Poll.is_active.is_(True)).order_by(Poll.created_at.desc())
    )
    polls = polls_result.scalars().all()

    items = []
    for poll in polls:
        options_result = await db.execute(
            select(
                PollOption.id,
                PollOption.label,
                func.count(PollVote.id).label("vote_count"),
            )
            .outerjoin(PollVote, PollVote.option_id == PollOption.id)
            .where(PollOption.poll_id == poll.id)
            .group_by(PollOption.id, PollOption.label)
        )
        option_rows = options_result.all()
        options = [{"id": r.id, "label": r.label, "vote_count": r.vote_count} for r in option_rows]
        total_votes = sum(o["vote_count"] for o in options)

        my_vote_option_id = None
        if resident is not None:
            my_vote_result = await db.execute(
                select(PollVote.option_id).where(
                    PollVote.poll_id == poll.id, PollVote.resident_id == resident.id
                )
            )
            my_vote_option_id = my_vote_result.scalar_one_or_none()

        items.append({
            "id": poll.id,
            "question": poll.question,
            "created_by": poll.created_by,
            "is_active": poll.is_active,
            "created_at": poll.created_at,
            "options": options,
            "total_votes": total_votes,
            "my_vote_option_id": my_vote_option_id,
        })
    return items


async def cast_vote(
    db: AsyncSession,
    poll_id: uuid.UUID,
    option_id: uuid.UUID,
    resident: Resident,
    request_id: Optional[str] = None,
) -> None:
    poll = await db.get(Poll, poll_id)
    if not poll or not poll.is_active:
        raise NotFoundError("Poll not found or no longer active.")

    option = await db.get(PollOption, option_id)
    if not option or option.poll_id != poll_id:
        raise BadRequestError("Selected option does not belong to this poll.")

    # The UniqueConstraint(poll_id, resident_id) on poll_votes is the real backstop
    # against double-voting even under a race; this pre-check just gives a clean error.
    existing_result = await db.execute(
        select(PollVote).where(PollVote.poll_id == poll_id, PollVote.resident_id == resident.id)
    )
    if existing_result.scalar_one_or_none() is not None:
        raise ConflictError("You have already voted on this poll.")

    vote = PollVote(poll_id=poll_id, option_id=option_id, resident_id=resident.id)
    db.add(vote)
    await db.flush()

    await log_audit_event(
        db,
        action="CAST_VOTE",
        entity_type="poll_votes",
        entity_id=vote.id,
        actor_profile_id=resident.profile_id,
        request_id=request_id,
        new_values={"poll_id": str(poll_id), "option_id": str(option_id)},
    )

    try:
        await db.commit()
    except Exception as exc:
        await db.rollback()
        raise ConflictError("You have already voted on this poll.") from exc
