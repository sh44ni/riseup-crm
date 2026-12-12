# ruff: noqa: PLR0913, PLR0917 -- Authenticated multipart and revision-checked intake routes.
"""Saved human briefs and private reference attachments; no document editing or approval."""

import asyncio
import hashlib
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import Field
from pypdf.errors import PdfReadError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin.proposal_studio import EDIT, editor_snapshot
from app.api.admin.proposal_studio_support import StudioRoute, editor_context, proposal_store
from app.core.database import get_db
from app.models.proposal_document import ProposalAiRun
from app.schemas.proposal_document import ProposalValue
from app.services.proposal_ai_context import redact_ai_secrets
from app.services.proposal_guidance import read_guidance, save_guidance
from app.services.proposal_preparation import MAX_REFERENCE_FILES, reference_text

router = APIRouter(prefix="/proposal-studio", route_class=StudioRoute)


class BriefSave(ProposalValue):
    brief: str = Field(max_length=20_000)
    expectedRevision: int = Field(ge=1)
    expectedVersion: int = Field(ge=0)


async def brief_context(db, identifier, user, revision, version):
    access, document = await editor_context(db, identifier, user)
    state = await read_guidance(db, document, access["owner_id"], for_update=True)
    if document.revision != revision or state["version"] != version:
        raise HTTPException(409, "The estimate or brief changed. Reload before continuing.")
    if await db.scalar(
        select(ProposalAiRun.id).where(
            ProposalAiRun.document_id == identifier, ProposalAiRun.status == "pending"
        )
    ):
        raise HTTPException(409, "The assistant is working. Wait before changing the brief.")
    return access, document, state


@router.put("/{identifier}/brief")
async def save_brief(
    identifier: UUID, payload: BriefSave, user=Depends(EDIT), db: AsyncSession = Depends(get_db)
):
    access, document, state = await brief_context(
        db, identifier, user, payload.expectedRevision, payload.expectedVersion
    )
    if state["stage"] != "preparation":
        raise HTTPException(409, "The first draft is ready. Request further changes in review.")
    state["brief"] = redact_ai_secrets(payload.brief)
    state["missingQuestions"] = []
    await save_guidance(db, document, access["owner_id"], state, payload.expectedVersion)
    await db.commit()
    return await editor_snapshot(db, identifier, access["owner_id"], user)


@router.post("/{identifier}/brief/references")
async def attach_reference(
    identifier: UUID,
    file: UploadFile = File(...),
    token: UUID = Form(...),
    expectedRevision: int = Form(..., ge=1),
    expectedVersion: int = Form(..., ge=0),
    user=Depends(EDIT),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
):
    # Do not hold a DB row lock while extracting a PDF or writing private storage.
    await editor_context(db, identifier, user)
    await db.commit()
    content = await file.read(5 * 1024 * 1024 + 1)
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(413, "Choose a reference smaller than 5 MB.")
    filename = (file.filename or "reference.txt").replace("\\", "/").rsplit("/", 1)[-1][:255]
    try:
        async with asyncio.timeout(30):
            extracted, mime, warning = await asyncio.to_thread(reference_text, content, filename)
    except (UnicodeError, OSError, PdfReadError) as error:
        raise HTTPException(422, "Could not read this reference file.") from error
    digest = hashlib.sha256(content).hexdigest()
    extension = "pdf" if mime == "application/pdf" else "txt"
    key = f"references/{identifier.hex}/{token.hex}/{digest}.{extension}"
    await store.put(key, content, mime)
    from app.services.proposal_crm_access import refresh_proposal_actor

    user = await refresh_proposal_actor(db, user)
    access, document, state = await brief_context(
        db, identifier, user, expectedRevision, expectedVersion
    )
    existing = next((s for s in state["referenceSources"] if s["id"] == str(token)), None)
    if existing is not None:
        if existing["sha256"] != digest or existing["filename"] != filename:
            raise HTTPException(409, "This reference upload ID was used for a different file.")
    else:
        if len(state["referenceSources"]) >= MAX_REFERENCE_FILES:
            raise HTTPException(422, "Use up to ten reference files per estimate.")
        state["referenceSources"].append(
            {
                "id": str(token),
                "filename": filename,
                "text": extracted,
                "warning": warning,
                "storageKey": key,
                "sha256": digest,
                "contentType": mime,
            }
        )
        await save_guidance(db, document, access["owner_id"], state, expectedVersion)
    await db.commit()
    return await editor_snapshot(db, identifier, access["owner_id"], user)


class BriefMutation(ProposalValue):
    expectedRevision: int = Field(ge=1)
    expectedVersion: int = Field(ge=0)


@router.post("/{identifier}/brief/references/{source_id}/remove")
async def remove_reference(
    identifier: UUID,
    source_id: UUID,
    payload: BriefMutation,
    user=Depends(EDIT),
    db: AsyncSession = Depends(get_db),
):
    access, document, state = await brief_context(
        db, identifier, user, payload.expectedRevision, payload.expectedVersion
    )
    state["referenceSources"] = [s for s in state["referenceSources"] if s["id"] != str(source_id)]
    await save_guidance(db, document, access["owner_id"], state, payload.expectedVersion)
    await db.commit()
    return await editor_snapshot(db, identifier, access["owner_id"], user)
