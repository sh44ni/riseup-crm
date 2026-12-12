"""CRM conversation access follows both marketing permission and lead ownership."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import AuthUser, require_permission
from app.schemas.panther import PantherDetail, PantherInboxFilters, PantherList
from app.services.panther_inbox import list_conversations, read_attachment, read_conversation

require_lead_access = require_permission("leads.view")
router = APIRouter(
    prefix="/api/admin/panther",
    dependencies=[Depends(require_permission("reports.view"))],
)


@router.get("/conversations", response_model=PantherList)
async def index(
    filters: Annotated[PantherInboxFilters, Query()],
    request: Request,
    user: AuthUser = Depends(require_lead_access),
    db: AsyncSession = Depends(get_db),
):
    data = await list_conversations(db, user, filters)
    if request.headers.get("x-crm-screening-version") != "1":
        mapping = {"screening_pending": "pending", "spam_filtered": "no_lead"}
        for item in data["items"]:
            item["outcome"] = mapping.get(item["outcome"], item["outcome"])
        for new, old in mapping.items():
            data["counts"][old] = data["counts"].get(old, 0) + data["counts"].pop(new, 0)
    return data


@router.get("/conversations/{conversation_id}", response_model=PantherDetail)
async def detail(
    conversation_id: UUID,
    request: Request,
    user: AuthUser = Depends(require_lead_access),
    db: AsyncSession = Depends(get_db),
):
    data = await read_conversation(db, conversation_id, user)
    if request.headers.get("x-crm-screening-version") != "1":
        data["outcome"] = {"screening_pending": "pending", "spam_filtered": "no_lead"}.get(
            data["outcome"], data["outcome"]
        )
    return data


@router.get("/conversations/{conversation_id}/photos/{attachment_id}", response_class=Response)
async def photo(
    conversation_id: UUID,
    attachment_id: UUID,
    user: AuthUser = Depends(require_lead_access),
    db: AsyncSession = Depends(get_db),
):
    await read_conversation(db, conversation_id, user)
    attachment = await read_attachment(db, conversation_id, attachment_id)
    return Response(
        attachment.content,
        media_type=attachment.content_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )
