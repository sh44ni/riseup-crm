# ruff: noqa: PLR0913, PLR0917 -- FastAPI declares authenticated dependencies and multipart fields as parameters.
"""Private uploads and durable, idempotent placement attachment."""

import hashlib
import json
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin.proposal_studio import EDIT, VIEW
from app.api.admin.proposal_studio_support import StudioRoute, editor_context, proposal_store
from app.core.database import get_db
from app.schemas.proposal_media import MediaAttachment, ProposalMediaUpload
from app.services.proposal_crm import sync_crm_projection
from app.services.proposal_crm_access import authorized_proposal, human_actor_id
from app.services.proposal_documents import ProposalConflictError, RevisionChange, save_proposal
from app.services.proposal_media import (
    read_media_manifest,
    read_verified_blob,
    upload_proposal_media,
)
from app.services.proposal_media_edits import attach_media, replace_placement
from app.services.proposal_studio_rendering import fitted_document, resolved_images
from app.services.proposal_studio_snapshot import document_snapshot

router = APIRouter(prefix="/proposal-studio", route_class=StudioRoute)


@router.get("/{identifier}/images/{asset_id}")
async def image(
    identifier: UUID,
    asset_id: str,
    user=Depends(VIEW),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
):
    access = await authorized_proposal(db, identifier, user)
    try:
        media_id = UUID(hex=asset_id.removeprefix("media-"))
    except ValueError:
        raise HTTPException(404, "Image not found") from None
    manifest = await read_media_manifest(db, identifier, access["owner_id"], media_id)
    if asset_id != manifest.asset().id:
        raise HTTPException(404, "Image not found")
    await db.commit()
    content = await read_verified_blob(store, manifest.thumbnail)
    return Response(
        content,
        media_type=manifest.thumbnail.contentType,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.post("/{identifier}/media")
async def upload(
    identifier: UUID,
    file: UploadFile = File(...),
    purpose: str = Form(...),
    origin: str = Form(...),
    token: UUID = Form(...),
    expectedRevision: int = Form(..., ge=1),
    replacePlacementId: str | None = Form(default=None),
    user=Depends(EDIT),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
):
    access, current = await editor_context(db, identifier, user)
    content = await file.read(15 * 1024 * 1024 + 1)
    if len(content) > 15 * 1024 * 1024:
        raise HTTPException(413, "Choose an image no larger than 15 MB")
    fingerprint = hashlib.sha256(
        json.dumps(
            [hashlib.sha256(content).hexdigest(), purpose, origin, replacePlacementId]
        ).encode()
    ).hexdigest()
    existing = await db.scalar(
        text(
            "SELECT request_fingerprint FROM proposal_media_operations "
            "WHERE document_id=:id AND token=:token"
        ),
        {"id": identifier, "token": token},
    )
    if existing is not None:
        if existing != fingerprint:
            raise HTTPException(
                409, "This upload token was used for a different placement or image"
            )
        return document_snapshot(current)
    if current.revision != expectedRevision:
        message = "Save or reload the latest revision before uploading"
        raise ProposalConflictError(message)
    options = ProposalMediaUpload(
        documentId=identifier,
        token=token,
        filename=file.filename or "image",
        purpose=purpose,
        origin=origin,
    )
    manifest = await upload_proposal_media(db, access["owner_id"], options, content, store)
    proposed = (
        replace_placement(current, replacePlacementId, manifest)
        if replacePlacementId
        else attach_media(current, manifest, MediaAttachment(placementId="upload-" + token.hex))
    )
    images = await resolved_images(db, proposed, access["owner_id"], store)
    await db.commit()
    fitted = await fitted_document(proposed, images)
    await authorized_proposal(db, identifier, user, "estimates:create")
    saved = await save_proposal(
        db,
        fitted,
        access["owner_id"],
        expectedRevision,
        change=RevisionChange(
            summary="Replaced image"
            if replacePlacementId
            else "Attached map image"
            if purpose == "map"
            else "Attached image",
            actorId=human_actor_id(user),
        ),
    )
    await sync_crm_projection(db, saved)
    await db.execute(
        text(
            "INSERT INTO proposal_media_operations "
            "(document_id, token, request_fingerprint, revision) "
            "VALUES (:id,:token,:fingerprint,:revision)"
        ),
        {"id": identifier, "token": token, "fingerprint": fingerprint, "revision": saved.revision},
    )
    await db.commit()
    return document_snapshot(saved)
