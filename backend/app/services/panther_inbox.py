"""Scoped inbox queries and authenticated transcript/photo retrieval."""

from datetime import timedelta
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import case, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import get_permission_scope
from app.models.client import Lead
from app.models.panther import PantherAttachment, PantherConversation, PantherEvent, PantherTurn
from app.models.user import User
from app.services.panther_recording import IDLE_TIMEOUT, TURN_TIMEOUT, utcnow

C = PantherConversation
T = PantherTurn


def status_expression():
    stalled = exists(
        select(T.id).where(
            T.conversation_id == C.id, T.result.is_(None), T.started_at <= utcnow() - TURN_TIMEOUT
        )
    )
    return case(
        (C.blocked_at.is_not(None), "blocked"),
        (C.ended_at.is_not(None), "ended"),
        (stalled, "interrupted"),
        (C.last_activity_at <= utcnow() - IDLE_TIMEOUT, "ended"),
        else_="active",
    )


def outcome_expression():
    return case(
        (C.lead_outcome.is_not(None), C.lead_outcome),
        (C.capture_failed_at.is_not(None), "capture_failed"),
        (status_expression() == "active", "pending"),
        else_="no_lead",
    )


def inbox_scope(user):
    scope = get_permission_scope(user, "leads.view")
    if scope == "all":
        return True
    if scope == "own":
        return Lead.created_by_user_id == user.id
    if scope == "assigned":
        return or_(Lead.assigned_to_user_id == user.id, Lead.created_by_user_id == user.id)
    raise HTTPException(403, "Lead access is required to read conversations")


def summary(conversation, lead, turns, photos):
    now = utcnow()
    stalled = any(t.result is None and now - t.started_at >= TURN_TIMEOUT for t in turns)
    status = "active"
    if conversation.blocked_at:
        status = "blocked"
    elif conversation.ended_at or now - conversation.last_activity_at >= IDLE_TIMEOUT:
        status = "ended"
    if stalled and not conversation.ended_at and not conversation.blocked_at:
        status = "interrupted"
    outcome = conversation.lead_outcome or (
        "capture_failed"
        if conversation.capture_failed_at
        else "pending"
        if status == "active"
        else "no_lead"
    )
    ended_at = conversation.ended_at
    reason = conversation.end_reason
    if status == "ended" and not ended_at:
        ended_at = conversation.last_activity_at + IDLE_TIMEOUT
        reason = "inactivity"
    return {
        "id": conversation.id,
        "createdAt": conversation.created_at,
        "lastActivityAt": conversation.last_activity_at,
        "endedAt": ended_at,
        "endReason": reason,
        "status": status,
        "outcome": outcome,
        "entryPage": conversation.entry_page,
        "attribution": conversation.attribution,
        "preview": turns[0].user_text[:180] if turns else "Inspection request",
        "messageCount": sum(1 + bool(t.assistant_text) for t in turns),
        "photoCount": photos,
        "lead": None
        if lead is None
        else {
            "id": lead.id,
            "name": lead.full_name,
            "city": lead.city,
            "service": lead.service_type,
            "stage": lead.pipeline_stage,
            "assignedTo": lead.assigned_to,
            "brief": lead.notes,
        },
    }


async def summaries(db, rows):
    identifiers = [c.id for c, _ in rows]
    turns = list(
        (
            await db.scalars(
                select(T).where(T.conversation_id.in_(identifiers)).order_by(T.created_at)
            )
        ).all()
    )
    counts = dict(
        (
            await db.execute(
                select(T.conversation_id, func.count(PantherAttachment.id))
                .join(PantherAttachment, PantherAttachment.turn_id == T.id)
                .where(T.conversation_id.in_(identifiers))
                .group_by(T.conversation_id)
            )
        ).all()
    )
    return [
        summary(c, lead, [t for t in turns if t.conversation_id == c.id], counts.get(c.id, 0))
        for c, lead in rows
    ]


async def list_conversations(db: AsyncSession, user, filters):
    page, per_page, days = filters.page, filters.per_page, filters.days
    search, outcome, status, lead_id = (
        filters.search,
        filters.outcome,
        filters.status,
        filters.lead_id,
    )
    clauses = [inbox_scope(user)]
    if days:
        clauses.append(C.created_at >= utcnow() - timedelta(days=days))
    # Opening a widget alone is not a conversation.
    clauses.append(
        or_(
            exists(select(T.id).where(T.conversation_id == C.id)),
            C.lead_id.is_not(None),
            C.capture_failed_at.is_not(None),
            C.lead_outcome.is_not(None),
            C.blocked_at.is_not(None),
        )
    )
    if lead_id is not None:
        clauses.append(C.lead_id == lead_id)
    if search:
        term = f"%{search}%"
        clauses.append(
            or_(
                Lead.full_name.ilike(term),
                Lead.city.ilike(term),
                exists(select(T.id).where(T.conversation_id == C.id, T.user_text.ilike(term))),
            )
        )
    assignee_name = func.coalesce(User.name, Lead.assigned_to, "Unassigned")
    options = (
        await db.execute(
            select(Lead.service_type, assignee_name)
            .select_from(C)
            .outerjoin(Lead, Lead.id == C.lead_id)
            .outerjoin(User, User.id == Lead.assigned_to_user_id)
            .where(*clauses)
            .distinct()
        )
    ).all()
    services = sorted({service for service, _ in options if service})
    assignees = sorted({name for _, name in options})
    if filters.service:
        clauses.append(Lead.service_type == filters.service)
    if filters.assignee:
        clauses.append(assignee_name == filters.assignee)
    base = (
        select(C, Lead)
        .outerjoin(Lead, Lead.id == C.lead_id)
        .outerjoin(
            User,
            User.id == Lead.assigned_to_user_id,
        )
        .where(*clauses)
    )
    counts = {}
    outcome_column = outcome_expression()
    for value, count in (
        await db.execute(
            select(outcome_column, func.count(C.id))
            .outerjoin(Lead, Lead.id == C.lead_id)
            .outerjoin(User, User.id == Lead.assigned_to_user_id)
            .where(*clauses)
            .group_by(outcome_column)
        )
    ).all():
        counts[value] = count
    if outcome:
        base = base.where(outcome_expression() == outcome)
    if status:
        base = base.where(status_expression() == status)
    total = await db.scalar(select(func.count()).select_from(base.subquery()))
    rows = (
        await db.execute(
            base.order_by(C.last_activity_at.desc(), C.id)
            .offset((page - 1) * per_page)
            .limit(per_page)
        )
    ).all()
    return {
        "items": await summaries(db, rows),
        "total": total or 0,
        "page": page,
        "perPage": per_page,
        "counts": counts,
        "services": services,
        "assignees": assignees,
    }


async def read_conversation(db, conversation_id: UUID, user=None):
    query = select(C, Lead).outerjoin(Lead, Lead.id == C.lead_id).where(C.id == conversation_id)
    if user is not None:
        query = query.where(inbox_scope(user))
    row = (await db.execute(query)).first()
    if row is None:
        raise HTTPException(404, "Conversation not found")
    data = (await summaries(db, [row]))[0]
    turns = list(
        (
            await db.scalars(
                select(T).where(T.conversation_id == conversation_id).order_by(T.created_at)
            )
        ).all()
    )
    photos = (
        await db.execute(
            select(PantherAttachment.id, PantherAttachment.turn_id)
            .join(T)
            .where(T.conversation_id == conversation_id)
        )
    ).all()
    messages = []
    for turn in turns:
        messages.append(
            {
                "id": f"{turn.id}:user",
                "turnId": turn.id,
                "role": "user",
                "text": turn.user_text,
                "createdAt": turn.created_at,
                "attachments": [p.id for p in photos if p.turn_id == turn.id],
            }
        )
        if turn.assistant_text:
            messages.append(
                {
                    "id": f"{turn.id}:assistant",
                    "turnId": turn.id,
                    "role": "assistant",
                    "text": turn.assistant_text,
                    "createdAt": turn.completed_at,
                    "result": turn.result,
                }
            )
    labels = {
        "new_lead": "New CRM lead created",
        "existing_lead": "Existing CRM lead linked",
        "capture_failed": "Lead capture was not confirmed",
        "chat_ended": "Visitor ended the chat",
        "submission_blocked": "Submission blocked by spam protection",
        "submission_received": "Your request has been received. Rise Up will follow up.",
        "spam_filtered": "AI screening routed this submission to Spam",
    }
    events = (
        await db.scalars(
            select(PantherEvent)
            .where(
                PantherEvent.conversation_id == conversation_id,
            )
            .order_by(PantherEvent.created_at)
        )
    ).all()
    for event in events:
        messages.append(
            {
                "id": str(event.id),
                "turnId": event.id,
                "role": "system",
                "text": labels.get(event.kind, event.kind),
                "createdAt": event.created_at,
            }
        )
    from app.services.lead_intake import request_received
    data["requestReceived"] = await request_received(db, conversation_id)
    data["messages"] = sorted(messages, key=lambda message: message["createdAt"])
    return data


async def read_attachment(db, conversation_id, attachment_id):
    attachment = await db.scalar(
        select(PantherAttachment)
        .join(T)
        .where(
            PantherAttachment.id == attachment_id,
            T.conversation_id == conversation_id,
        )
    )
    if attachment is None:
        raise HTTPException(404, "Photo not found")
    return attachment
