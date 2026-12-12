# ruff: noqa: PLR0913, PLR0917 -- FastAPI declares request fields and authenticated dependencies as parameters.
"""Authenticated canonical proposals; existing formats keep their legacy routes."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import Field
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin.proposal_studio_support import (
    StudioRoute,
    editor_context,
    persist_editor_document,
    proposal_artifact_store,
    proposal_store,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.permissions import has_permission, require_permission
from app.models.proposal_document import ProposalEstimateLink, ProposalRevision
from app.models.proposal_publication import ProposalAcceptance
from app.schemas.proposal_document import ProposalDocument, ProposalValue, StableId
from app.schemas.proposal_manual import ProposalManualRequest
from app.schemas.proposal_studio import StudioCreate, StudioPreview, StudioRestore, StudioSave
from app.services.proposal_artifacts import artifact_bytes, artifact_for_revision, artifact_page
from app.services.proposal_business import revision_document, selected_business_snapshot
from app.services.proposal_catalog_use import command_catalog_entries
from app.services.proposal_crm import create_crm_proposal
from app.services.proposal_crm_access import (
    authorized_proposal,
    guard_editor_snapshot,
    human_actor_id,
)
from app.services.proposal_documents import (
    ProposalNotFoundError,
    RevisionChange,
    document_fingerprint,
)
from app.services.proposal_guidance import read_guidance, save_guidance
from app.services.proposal_layouts import layout_catalog
from app.services.proposal_manual import apply_manual_proposal_command
from app.services.proposal_studio_rendering import page_thumbnail, preview_html, resolved_images
from app.services.proposal_studio_snapshot import document_snapshot, studio_snapshot

router = APIRouter(prefix="/proposal-studio", route_class=StudioRoute)
VIEW = require_permission("estimates:view")
EDIT = require_permission("estimates:create")


async def editor_snapshot(db, identifier, owner_id, user):
    result = await studio_snapshot(db, identifier, owner_id)
    try:
        await authorized_proposal(db, identifier, user, "estimates:create")
        can_edit = True
    except HTTPException:
        can_edit = False
    result["permissions"] = {
        "canEdit": can_edit,
        "canApproveCompany": has_permission(user, "settings:edit"),
        "canSend": has_permission(user, "estimates:send"),
    }
    result["businessStatus"] = await db.scalar(
        text(
            "SELECT e.status FROM estimates e JOIN proposal_estimate_links l ON "
            "l.estimate_id=e.id WHERE l.document_id=:id"
        ),
        {"id": identifier},
    )
    accepted = await db.scalar(
        select(ProposalAcceptance).where(ProposalAcceptance.document_id == identifier)
    )
    if accepted is not None:
        original, _fingerprint = await revision_document(db, identifier, accepted.revision)
        result.update(document_snapshot(original))
        selected = ProposalDocument.model_validate(accepted.document)
        _selected, business = selected_business_snapshot(selected)
        result["accepted"] = {
            key: business[key] for key in ("offerTitle", "totalCents", "payments")
        }
        result["accepted"].update(
            {
                "signatureName": accepted.signature_name,
                "acceptedAt": accepted.created_at.isoformat(),
                "revision": accepted.revision,
                "services": [
                    {"id": item["id"], "title": item["title"]} for item in business["services"]
                ],
            }
        )
    return result


@router.get("/features")
async def features(user=Depends(VIEW)):
    return {
        "enabled": settings.PROPOSAL_STUDIO_ENABLED,
        "canCreate": has_permission(user, "estimates:create"),
        "canCreateCustomer": has_permission(user, "leads:create"),
        "canApproveCompany": has_permission(user, "settings:edit"),
    }


@router.get("/layouts")
async def layouts(user=Depends(VIEW)):
    return layout_catalog()


@router.post("")
async def create(payload: StudioCreate, user=Depends(EDIT), db: AsyncSession = Depends(get_db)):
    if not settings.PROPOSAL_STUDIO_ENABLED:
        raise HTTPException(409, "New Proposal Studio creation is disabled")
    document = await create_crm_proposal(db, payload, user)
    await db.commit()
    return await editor_snapshot(db, document.id, human_actor_id(user), user)


@router.get("/by-estimate/{estimate_id}")
async def by_estimate(estimate_id: int, user=Depends(VIEW), db: AsyncSession = Depends(get_db)):
    identifier = await db.scalar(
        select(ProposalEstimateLink.document_id).where(
            ProposalEstimateLink.estimate_id == estimate_id
        )
    )
    if identifier is None:
        raise HTTPException(404, "Canonical proposal not found")
    access = await authorized_proposal(db, identifier, user)
    return await editor_snapshot(db, identifier, access["owner_id"], user)


@router.get("/{identifier}")
async def load(identifier: UUID, user=Depends(VIEW), db: AsyncSession = Depends(get_db)):
    access = await authorized_proposal(db, identifier, user)
    return await editor_snapshot(db, identifier, access["owner_id"], user)


class GuidedNavigation(ProposalValue):
    pageId: StableId
    expectedRevision: int = Field(ge=1)
    expectedVersion: int = Field(ge=0)


@router.post("/{identifier}/guidance")
async def navigate(
    identifier: UUID,
    payload: GuidedNavigation,
    user=Depends(EDIT),
    db: AsyncSession = Depends(get_db),
):
    access, document = await editor_context(db, identifier, user)
    if document.revision != payload.expectedRevision:
        raise HTTPException(409, "The estimate changed. Reload before choosing a page.")
    if not any(p.id == payload.pageId and not p.hidden for p in document.pages):
        raise HTTPException(422, "Choose a visible estimate page.")
    state = await read_guidance(db, document, access["owner_id"], for_update=True)
    state["activePageId"] = payload.pageId
    value = await save_guidance(db, document, access["owner_id"], state, payload.expectedVersion)
    await db.commit()
    return value


@router.put("/{identifier}")
async def save(
    identifier: UUID,
    payload: StudioSave,
    user=Depends(EDIT),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
):
    if payload.document.id != identifier:
        raise HTTPException(422, "Proposal path and document do not match")
    return await persist_editor_document(
        db, payload.document, payload.expectedRevision, user, store
    )


@router.post("/{identifier}/commands")
async def command(
    identifier: UUID,
    payload: ProposalManualRequest,
    user=Depends(EDIT),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
):
    _access, document = await editor_context(db, identifier, user)
    entries = await command_catalog_entries(db, payload.command)
    value = apply_manual_proposal_command(document, payload.command, entries)
    return await persist_editor_document(db, value, payload.expectedRevision, user, store)


@router.get("/{identifier}/revisions")
async def revisions(identifier: UUID, user=Depends(VIEW), db: AsyncSession = Depends(get_db)):
    await authorized_proposal(db, identifier, user)
    rows = (
        await db.scalars(
            select(ProposalRevision)
            .where(ProposalRevision.document_id == identifier)
            .order_by(ProposalRevision.revision.desc())
            .limit(200)
        )
    ).all()
    return [
        {
            "revision": row.revision,
            "summary": row.summary,
            "actorKind": row.actor_kind,
            "createdAt": row.created_at,
        }
        for row in rows
    ]


@router.post("/{identifier}/restore")
async def restore(
    identifier: UUID,
    payload: StudioRestore,
    user=Depends(EDIT),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
):
    await authorized_proposal(db, identifier, user, "estimates:create")
    data = await db.scalar(
        select(ProposalRevision.document).where(
            ProposalRevision.document_id == identifier,
            ProposalRevision.revision == payload.revision,
        )
    )
    if data is None:
        raise ProposalNotFoundError(payload.revision)
    value = ProposalDocument.model_validate({**data, "revision": payload.expectedRevision})
    change = RevisionChange(
        summary=f"Restored revision {payload.revision}",
        actorKind="restore",
        actorId=human_actor_id(user),
        restoredFrom=payload.revision,
    )
    return await persist_editor_document(
        db, value, payload.expectedRevision, user, store, change=change
    )


@router.post("/{identifier}/preview", response_model=str)
async def preview(
    identifier: UUID,
    payload: StudioPreview,
    user=Depends(VIEW),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
    artifacts=Depends(proposal_artifact_store),
):
    access, current = await editor_context(db, identifier, user, "estimates:view")
    if payload.document.id != identifier:
        raise HTTPException(422, "Proposal path and document do not match")
    fingerprint = await db.scalar(
        select(ProposalRevision.fingerprint).where(
            ProposalRevision.document_id == identifier,
            ProposalRevision.revision == payload.document.revision,
        )
    )
    if fingerprint != document_fingerprint(payload.document):
        await authorized_proposal(db, identifier, user, "estimates:create")
        guard_editor_snapshot(current, payload.document, user)
    artifact = await artifact_for_revision(
        db, identifier, access["owner_id"], payload.document.revision
    )
    if artifact is not None and artifact.source_fingerprint == document_fingerprint(
        payload.document
    ):
        await db.commit()
        html = (await artifact_bytes(artifacts, artifact, "html")).decode("utf-8")
        return artifact_page(html, payload.document, payload.pageId)
    images = await resolved_images(db, payload.document, access["owner_id"], store)
    await db.commit()
    return preview_html(payload.document, payload.pageId, images)


@router.post("/{identifier}/thumbnail")
async def thumbnail(
    identifier: UUID,
    payload: StudioPreview,
    user=Depends(VIEW),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
    artifacts=Depends(proposal_artifact_store),
):
    access = await authorized_proposal(db, identifier, user)
    fingerprint = await db.scalar(
        select(ProposalRevision.fingerprint).where(
            ProposalRevision.document_id == identifier,
            ProposalRevision.revision == payload.document.revision,
        )
    )
    if payload.document.id != identifier or fingerprint != document_fingerprint(payload.document):
        raise HTTPException(422, "Thumbnails require an unchanged saved revision")
    artifact = await artifact_for_revision(
        db, identifier, access["owner_id"], payload.document.revision
    )
    if artifact is not None:
        await db.commit()
        html = (await artifact_bytes(artifacts, artifact, "html")).decode("utf-8")
        content = await page_thumbnail(
            payload.document,
            payload.pageId,
            {},
            artifact_page(html, payload.document, payload.pageId),
        )
        return Response(
            content, media_type="image/png", headers={"Cache-Control": "private, no-store"}
        )
    images = await resolved_images(db, payload.document, access["owner_id"], store)
    await db.commit()
    content = await page_thumbnail(payload.document, payload.pageId, images)
    return Response(content, media_type="image/png", headers={"Cache-Control": "private, no-store"})
