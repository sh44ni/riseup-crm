# ruff: noqa: PLR0913, PLR0917 -- Publication receives explicit auth and private-render dependencies.
"""Explicit customer-link publication and selected estimate snapshots."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin.proposal_studio_support import (
    StudioRoute,
    proposal_artifact_store,
    proposal_sessions,
    proposal_store,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.permissions import require_permission
from app.schemas.proposal_publication import ProposalPublish
from app.services import proposal_crm_access
from app.services.proposal_artifacts import ensure_proposal_artifact
from app.services.proposal_business import revision_document
from app.services.proposal_crm_access import (
    authorized_proposal,
    human_actor_id,
)
from app.services.proposal_crm_effects import mark_proposal_shared
from app.services.proposal_publications import publish_proposal

router = APIRouter(prefix="/proposal-studio", route_class=StudioRoute)
SEND = require_permission("estimates:send")


@router.post("/{identifier}/publish")
async def publish(
    identifier: UUID,
    payload: ProposalPublish,
    user=Depends(SEND),
    db: AsyncSession = Depends(get_db),
    media=Depends(proposal_store),
    artifacts=Depends(proposal_artifact_store),
    sessions=Depends(proposal_sessions),
):
    access = await authorized_proposal(db, identifier, user, "estimates:send")
    actor_id = human_actor_id(user)
    await db.commit()
    await ensure_proposal_artifact(
        sessions, identifier, access["owner_id"], payload.expectedRevision, media, artifacts
    )
    user = await proposal_crm_access.refresh_proposal_actor(db, user)
    await authorized_proposal(db, identifier, user, "estimates:send")
    publication = await publish_proposal(db, identifier, payload.expectedRevision, access, actor_id)
    # A repeated publication returns its original link without duplicate pipeline effects.
    from sqlalchemy import text

    active_token = await db.scalar(
        text("SELECT access_token FROM estimates WHERE id=:id"), {"id": access["estimate_id"]}
    )
    if payload.channel == "link" and active_token != publication.token:
        document, _fingerprint = await revision_document(db, identifier, publication.revision)
        await mark_proposal_shared(db, publication, document, user)
    await db.commit()
    return {
        "publicationId": str(publication.id),
        "revision": publication.revision,
        "url": settings.PUBLIC_WEBSITE_URL.rstrip("/") + "/proposal/" + publication.token,
    }
