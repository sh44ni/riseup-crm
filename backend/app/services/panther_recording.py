"""Conversation ownership, durable turns and backend-confirmed capture receipts."""

import asyncio
import base64
import hashlib
import hmac
import io
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from fastapi import HTTPException
from PIL import Image, UnidentifiedImageError
from sqlalchemy import exists, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.panther import PantherAttachment, PantherConversation, PantherEvent, PantherTurn
from app.schemas.panther import PantherBegin, PantherCreate, PantherFinish

IDLE_TIMEOUT = timedelta(minutes=30)
TURN_TIMEOUT = timedelta(minutes=2)
MAX_TURNS = 100
MAX_PHOTO_BYTES = 921_600
MAX_PHOTO_PIXELS = 16_000_000


def utcnow():
    return datetime.now(UTC)


async def owned_conversation(db: AsyncSession, conversation_id: UUID, token: str, *, lock=False):
    query = select(PantherConversation).where(PantherConversation.id == conversation_id)
    if lock:
        query = query.with_for_update()
    conversation = await db.scalar(query)
    digest = hashlib.sha256(token.encode()).hexdigest()
    if conversation is None or not hmac.compare_digest(conversation.token_hash, digest):
        raise HTTPException(404, "Conversation not found")
    return conversation


def safe_attribution(raw):
    """Bound marketing metadata; never store arbitrary browser payloads or query strings."""
    clean = {}
    fields = ("utmSource", "utmMedium", "utmCampaign", "utmContent", "utmTerm", "source", "channel")
    for key in ("firstTouch", "lastTouch"):
        touch = raw.get(key)
        if isinstance(touch, dict):
            clean[key] = {k: str(touch[k])[:128] for k in fields if touch.get(k)}
    return clean


async def create_conversation(db: AsyncSession, payload: PantherCreate):
    await db.execute(
        insert(PantherConversation)
        .values(
            id=payload.id,
            token_hash=hashlib.sha256(payload.token.encode()).hexdigest(),
            last_activity_at=utcnow(),
            entry_page=payload.entryPage.split("?")[0][:512],
            attribution=safe_attribution(payload.attribution),
        )
        .on_conflict_do_nothing(index_elements=["id"])
    )
    return await owned_conversation(db, payload.id, payload.token)


def validate_photo_limit(value, maximum, message):
    if value > maximum:
        raise ValueError(message)


async def conversation_has_photos(db, conversation_id):
    return bool(
        await db.scalar(
            select(
                exists().where(
                    PantherAttachment.turn_id == PantherTurn.id,
                    PantherTurn.conversation_id == conversation_id,
                )
            )
        )
    )


async def lock_capture_identity(db, phone):
    """Serialize Panther captures for one homeowner across concurrent browser tabs."""
    digits = "".join(character for character in phone if character.isdigit())[-10:]
    await db.execute(
        select(
            func.pg_advisory_xact_lock(
                func.hashtextextended(f"panther-capture:{digits}", 0),
            )
        )
    )


def prepare_photo(image):
    try:
        content = base64.b64decode(image.base64Data, validate=True)
        validate_photo_limit(len(content), MAX_PHOTO_BYTES, "Photo exceeds 900 KB")
        with Image.open(io.BytesIO(content)) as source:
            validate_photo_limit(
                source.width * source.height, MAX_PHOTO_PIXELS, "Photo dimensions exceed the limit"
            )
            source.thumbnail((1568, 1568))
            output = io.BytesIO()
            # A new image intentionally drops EXIF and other metadata.
            clean = Image.new("RGB", source.size, "white")
            clean.paste(source.convert("RGB"))
            for quality in (85, 70, 55):
                output.seek(0)
                output.truncate()
                clean.save(output, format="JPEG", quality=quality)
                if output.tell() <= MAX_PHOTO_BYTES:
                    return output.getvalue()
            validate_photo_limit(output.tell(), MAX_PHOTO_BYTES, "Photo exceeds 900 KB")
            return output.getvalue()
    except (ValueError, OSError, UnidentifiedImageError) as error:
        raise HTTPException(422, "Invalid roof photo") from error


def validate_open_conversation(conversation, turns, payload, existing):
    if conversation.ended_at or conversation.blocked_at:
        raise HTTPException(409, "This conversation has ended. Start a new chat.")
    if not existing and utcnow() - conversation.last_activity_at >= IDLE_TIMEOUT:
        raise HTTPException(409, "This conversation ended after inactivity. Start a new chat.")
    if any(t.id != payload.turnId and t.result is None for t in turns):
        raise HTTPException(409, "Retry the unfinished message before sending another")
    if not existing and len(turns) >= MAX_TURNS:
        raise HTTPException(409, "This conversation is full. Start a new chat.")


def validate_existing_turn(existing, payload, fingerprint):
    if existing.user_text != payload.text or (
        payload.images and existing.request_hash != fingerprint
    ):
        raise HTTPException(409, "This message ID already belongs to different content")
    if existing.result is None and utcnow() - existing.started_at < TURN_TIMEOUT:
        raise HTTPException(409, "Panther is still replying to this message")


async def begin_turn(db: AsyncSession, conversation_id: UUID, token: str, payload: PantherBegin):
    conversation = await owned_conversation(db, conversation_id, token, lock=True)
    turns = list(
        (
            await db.scalars(
                select(PantherTurn)
                .where(
                    PantherTurn.conversation_id == conversation_id,
                )
                .order_by(PantherTurn.created_at)
            )
        ).all()
    )
    fingerprint = hashlib.sha256(payload.model_dump_json().encode()).hexdigest()
    existing = next((turn for turn in turns if turn.id == payload.turnId), None)
    if existing:
        validate_existing_turn(existing, payload, fingerprint)
        if existing.result is not None:
            return {"state": "complete", "result": existing.result}
    validate_open_conversation(conversation, turns, payload, existing)
    lease = uuid4()
    now = utcnow()
    if existing:
        existing.lease_id, existing.started_at = lease, now
    else:
        turn = PantherTurn(
            id=payload.turnId,
            conversation_id=conversation_id,
            user_text=payload.text,
            request_hash=fingerprint,
            lease_id=lease,
            started_at=now,
        )
        db.add(turn)
        await db.flush()
        for image in payload.images:
            content = await asyncio.to_thread(prepare_photo, image)
            db.add(
                PantherAttachment(
                    id=uuid4(), turn_id=turn.id, content_type="image/jpeg", content=content
                )
            )
    conversation.last_activity_at = now
    history = []
    for turn in turns[-14:]:
        if turn.id != payload.turnId:
            history.append({"role": "user", "text": turn.user_text})
            if turn.assistant_text:
                history.append({"role": "assistant", "text": turn.assistant_text})
    history.append({"role": "user", "text": payload.text})
    await db.flush()
    photos = (
        await db.scalars(
            select(PantherAttachment).where(
                PantherAttachment.turn_id == payload.turnId,
            )
        )
    ).all()
    return {
        "state": "started",
        "leaseId": lease,
        "history": history,
        "images": [
            {
                "mediaType": photo.content_type,
                "base64Data": base64.b64encode(photo.content).decode(),
            }
            for photo in photos
        ],
        "hasPriorVision": await conversation_has_photos(db, conversation_id),
    }


def capture_receipt(conversation, lead=None):
    if not conversation.lead_id:
        return None
    return {
        "leadId": conversation.lead_id,
        "merged": conversation.lead_outcome == "existing_lead",
        "fullName": "Your request",
        "serviceLabel": "Roofing request",
        "city": None,
        "zip": "",
    }


async def finish_turn(
    db: AsyncSession, conversation_id: UUID, token: str, turn_id: UUID, payload: PantherFinish
):
    conversation = await owned_conversation(db, conversation_id, token, lock=True)
    turn = await db.scalar(
        select(PantherTurn).where(
            PantherTurn.id == turn_id,
            PantherTurn.conversation_id == conversation_id,
        )
    )
    if turn is None or turn.lease_id != payload.leaseId:
        raise HTTPException(409, "This reply no longer owns the message")
    if turn.result is not None:
        return turn.result
    from app.models.client import Lead

    lead = await db.get(Lead, conversation.lead_id) if conversation.lead_id else None
    turn.assistant_text = payload.reply
    turn.completed_at = utcnow()
    result = payload.model_dump(exclude={"leaseId"})
    result["leadCaptured"] = capture_receipt(conversation, lead)
    from app.services.lead_intake import request_received
    result["requestReceived"] = await request_received(db, conversation.id)
    turn.result = result
    conversation.last_activity_at = utcnow()
    return result


def add_event(db, conversation, kind):
    db.add(
        PantherEvent(id=uuid4(), conversation_id=conversation.id, kind=kind, created_at=utcnow())
    )


async def end_conversation(db, conversation_id, token):
    conversation = await owned_conversation(db, conversation_id, token, lock=True)
    if not conversation.ended_at:
        if utcnow() - conversation.last_activity_at >= IDLE_TIMEOUT:
            conversation.ended_at = conversation.last_activity_at + IDLE_TIMEOUT
            conversation.end_reason = "inactivity"
            return
        conversation.ended_at, conversation.end_reason = utcnow(), "visitor_ended"
        add_event(db, conversation, "chat_ended")


async def capture_conversation(db, body):
    reference = body.get("pantherConversation")
    if not isinstance(reference, dict):
        return None
    try:
        identifier = UUID(reference.get("id", ""))
        token = str(reference.get("token", ""))
    except (ValueError, TypeError, AttributeError) as error:
        raise HTTPException(422, "Invalid conversation reference") from error
    conversation = await owned_conversation(db, identifier, token, lock=True)
    if not conversation.lead_id and (conversation.ended_at or conversation.blocked_at):
        raise HTTPException(
            409, "This conversation has ended. Start a new chat to submit a request."
        )
    return conversation


def link_captured_lead(db, conversation, lead_id, merged):
    if conversation is None or conversation.lead_id:
        return
    conversation.lead_id = lead_id
    conversation.lead_outcome = "existing_lead" if merged else "new_lead"
    conversation.capture_failed_at = None
    conversation.last_activity_at = utcnow()
    add_event(db, conversation, conversation.lead_outcome)


def record_capture_failure(db, conversation, *, blocked=False):
    if conversation.lead_id or (conversation.blocked_at and not blocked):
        return
    if blocked:
        conversation.blocked_at = utcnow()
        add_event(db, conversation, "submission_blocked")
    else:
        conversation.capture_failed_at = utcnow()
        add_event(db, conversation, "capture_failed")
