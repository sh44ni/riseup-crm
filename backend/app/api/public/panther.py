"""Server-to-server gateway; every private read also requires a visitor capability."""

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.panther_auth import require_website_key
from app.schemas.panther import (
    PantherBegin,
    PantherCreate,
    PantherDetail,
    PantherFinish,
    PantherOk,
    PantherStartResult,
)
from app.services.panther_inbox import read_attachment, read_conversation
from app.services.panther_recording import (
    begin_turn,
    create_conversation,
    end_conversation,
    finish_turn,
    owned_conversation,
    record_capture_failure,
)

router = APIRouter(prefix="/api/public/panther", dependencies=[Depends(require_website_key)])


@router.post("/conversations", response_model=PantherOk)
async def create(payload: PantherCreate, db: AsyncSession = Depends(get_db)):
    await create_conversation(db, payload)
    return {"ok": True}


@router.get("/conversations/{conversation_id}", response_model=PantherDetail)
async def read(
    conversation_id: UUID, x_panther_token: str = Header(...), db: AsyncSession = Depends(get_db)
):
    await owned_conversation(db, conversation_id, x_panther_token)
    data = await read_conversation(db, conversation_id)
    # Matching an existing lead must never disclose internal notes, assignments,
    # contact information or pipeline details to an anonymous website visitor.
    if data["lead"]:
        data["lead"] = {
            "id": data["lead"]["id"],
            "name": "Your request",
            "city": None,
            "service": "Roofing request",
            "stage": None,
            "assignedTo": None,
            "brief": None,
        }
    # Public receipts never reveal the private screening decision.
    if data.get("requestReceived"):
        data["outcome"] = "pending"
        data["messages"] = [m for m in data["messages"] if m["text"] != "AI screening routed this submission to Spam"]
    return data


@router.post("/conversations/{conversation_id}/turns", response_model=PantherStartResult)
async def begin(
    conversation_id: UUID,
    payload: PantherBegin,
    x_panther_token: str = Header(...),
    db: AsyncSession = Depends(get_db),
):
    return await begin_turn(db, conversation_id, x_panther_token, payload)


@router.post("/conversations/{conversation_id}/turns/{turn_id}", response_model=dict[str, Any])
async def finish(
    conversation_id: UUID,
    turn_id: UUID,
    payload: PantherFinish,
    x_panther_token: str = Header(...),
    db: AsyncSession = Depends(get_db),
):
    return await finish_turn(db, conversation_id, x_panther_token, turn_id, payload)


@router.post("/conversations/{conversation_id}/end", response_model=PantherOk)
async def end(
    conversation_id: UUID, x_panther_token: str = Header(...), db: AsyncSession = Depends(get_db)
):
    await end_conversation(db, conversation_id, x_panther_token)
    return {"ok": True}


@router.post("/conversations/{conversation_id}/capture-failed", response_model=PantherOk)
async def failed(
    conversation_id: UUID, x_panther_token: str = Header(...), db: AsyncSession = Depends(get_db)
):
    conversation = await owned_conversation(db, conversation_id, x_panther_token, lock=True)
    record_capture_failure(db, conversation)
    return {"ok": True}


@router.get("/conversations/{conversation_id}/photos/{attachment_id}", response_class=Response)
async def photo(
    conversation_id: UUID,
    attachment_id: UUID,
    x_panther_token: str = Header(...),
    db: AsyncSession = Depends(get_db),
):
    await owned_conversation(db, conversation_id, x_panther_token)
    attachment = await read_attachment(db, conversation_id, attachment_id)
    return Response(
        attachment.content,
        media_type=attachment.content_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )
