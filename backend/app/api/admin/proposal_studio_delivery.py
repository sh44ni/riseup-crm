# ruff: noqa: PLR0913, PLR0917 -- Authenticated delivery has explicit database and storage dependencies.
"""Explicit operator email with a durable receipt and bounded provider retry."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin.proposal_studio_sharing import SEND
from app.api.admin.proposal_studio_support import StudioRoute, proposal_artifact_store
from app.core.database import get_db
from app.models.proposal_document import ProposalArtifact
from app.models.proposal_publication import ProposalDelivery, ProposalPublication
from app.schemas.proposal_publication import ProposalSend
from app.services import proposal_crm_access
from app.services.proposal_artifacts import artifact_bytes
from app.services.proposal_business import revision_document
from app.services.proposal_crm_access import (
    authorized_proposal,
    human_actor_id,
)
from app.services.proposal_crm_effects import mark_proposal_shared
from app.services.proposal_delivery import (
    delivery_message,
    delivery_receipt,
    reserve_delivery,
    send_proposal_message,
)

router = APIRouter(prefix="/proposal-studio", route_class=StudioRoute)


@router.post("/{identifier}/send")
async def send(
    identifier: UUID,
    payload: ProposalSend,
    user=Depends(SEND),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_artifact_store),
):
    user = await proposal_crm_access.refresh_proposal_actor(db, user)
    await authorized_proposal(db, identifier, user, "estimates:send")
    publication = await db.scalar(
        select(ProposalPublication).where(
            ProposalPublication.id == payload.publicationId,
            ProposalPublication.document_id == identifier,
        )
    )
    if publication is None:
        raise HTTPException(404, "Published proposal not found")
    document, _fingerprint = await revision_document(db, identifier, publication.revision)
    artifact = await db.scalar(
        select(ProposalArtifact).where(
            ProposalArtifact.document_id == identifier,
            ProposalArtifact.revision == publication.revision,
        )
    )
    row, attempt = await reserve_delivery(
        db,
        publication,
        payload,
        human_actor_id(user),
        delivery_message(payload, document, publication, artifact),
    )
    if not attempt:
        return delivery_receipt(row)
    row_id, message = row.id, dict(row.message)
    await db.commit()
    pdf = await artifact_bytes(store, artifact, "pdf")
    status, provider_id, error = await send_proposal_message(row_id, message, pdf)
    # Successful provider acknowledgment is recorded even if permissions changed during I/O.
    row = await db.scalar(
        select(ProposalDelivery).where(ProposalDelivery.id == row_id).with_for_update()
    )
    if row.status == "sent":
        return delivery_receipt(row)
    row.status, row.provider_id, row.error_code = status, provider_id, error
    if status == "sent":
        await db.execute(
            text("SELECT id FROM estimates WHERE id=:id FOR UPDATE"),
            {"id": publication.estimate_id},
        )
        token = await db.scalar(
            text("SELECT access_token FROM estimates WHERE id=:id"), {"id": publication.estimate_id}
        )
        if token != publication.token:
            await mark_proposal_shared(db, publication, document, user)
    await db.commit()
    return delivery_receipt(row)


@router.get("/{identifier}/deliveries/{delivery_id}")
async def receipt(
    identifier: UUID, delivery_id: UUID, user=Depends(SEND), db: AsyncSession = Depends(get_db)
):
    await authorized_proposal(db, identifier, user, "estimates:send")
    row = await db.scalar(
        select(ProposalDelivery)
        .join(ProposalPublication)
        .where(ProposalDelivery.id == delivery_id, ProposalPublication.document_id == identifier)
    )
    if row is None:
        raise HTTPException(404, "Delivery receipt not found")
    return delivery_receipt(row)
