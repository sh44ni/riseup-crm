# ruff: noqa: PLR0913, PLR0917 -- FastAPI declares authenticated dependencies and multipart fields as parameters.
"""One bounded, revision-checked assistant turn with durable polling and cancel."""

import asyncio
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin.proposal_studio import EDIT, VIEW
from app.api.admin.proposal_studio_support import StudioRoute, proposal_sessions, proposal_store
from app.core.config import settings
from app.core.database import get_db
from app.models.proposal_document import ProposalAiRun
from app.schemas.proposal_ai import ProposalAiRequest
from app.services.proposal_ai_context import redact_ai_secrets
from app.services.proposal_ai_repository import ProposalAiRepository
from app.services.proposal_ai_service import ProposalAiOptions, execute_proposal_ai
from app.services.proposal_ai_transport import ProposalAiError, create_proposal_ai_client
from app.services.proposal_crm import sync_crm_projection
from app.services.proposal_crm_access import authorized_proposal, human_actor_id
from app.services.proposal_studio_snapshot import expire_interrupted_turns

router = APIRouter(prefix="/proposal-studio", route_class=StudioRoute)


def repository(sessions, store, access, user):
    async def authorize(db, identifier):
        try:
            from app.services.proposal_crm_access import refresh_proposal_actor

            current_user = await refresh_proposal_actor(db, user)
            await authorized_proposal(db, identifier, current_user, "estimates:create")
        except HTTPException:
            raise ProposalAiError(
                "access_changed", "Proposal access changed. Your saved draft is unchanged."
            ) from None
        return current_user

    return ProposalAiRepository(
        sessions,
        owner_id=access["owner_id"],
        actor_id=human_actor_id(user),
        media_store=store,
        authorize=authorize,
        on_save=sync_crm_projection,
    )


async def matching_request(db, identifier, payload):
    run = await db.scalar(
        select(ProposalAiRun).where(
            ProposalAiRun.document_id == identifier, ProposalAiRun.request_token == payload.turnId
        )
    )
    if run is not None and (
        run.user_message != redact_ai_secrets(payload.message)
        or run.expected_revision != payload.expectedRevision
        or {
            name: run.request_context.get(name, "edit" if name == "mode" else None)
            for name in (
                "targetPageId",
                "targetServiceId",
                "targetPlacementId",
                "guidedVersion",
                "mode",
            )
        }
        != payload.model_dump(
            mode="json",
            include={
                "targetPageId",
                "targetServiceId",
                "targetPlacementId",
                "guidedVersion",
                "mode",
            },
        )
    ):
        raise HTTPException(409, "This assistant request ID was used for different instructions")


@router.post("/{identifier}/ai")
async def run_ai(
    identifier: UUID,
    payload: ProposalAiRequest,
    user=Depends(EDIT),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
    sessions=Depends(proposal_sessions),
):
    access = await authorized_proposal(db, identifier, user, "estimates:create")
    await matching_request(db, identifier, payload)
    await db.commit()
    repo = repository(sessions, store, access, user)
    previous = await repo.receipt(identifier, payload.turnId)
    if previous is not None:
        return previous
    try:
        client = create_proposal_ai_client(settings)
    except ProposalAiError as error:
        raise HTTPException(503, str(error)) from None
    try:
        async with client:
            return await execute_proposal_ai(
                repo,
                identifier,
                payload,
                client,
                ProposalAiOptions(
                    model=settings.OPENAI_PROPOSAL_MODEL,
                    max_steps=settings.OPENAI_PROPOSAL_MAX_STEPS,
                ),
            )
    except asyncio.CancelledError:
        receipt = await asyncio.shield(repo.receipt(identifier, payload.turnId))
        if receipt is not None and receipt["status"] == "failed":
            return receipt
        raise


@router.get("/{identifier}/ai/{token}")
async def poll(
    identifier: UUID,
    token: UUID,
    user=Depends(VIEW),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
    sessions=Depends(proposal_sessions),
):
    access = await authorized_proposal(db, identifier, user)
    await expire_interrupted_turns(db, identifier, access["owner_id"])
    await db.commit()
    result = await repository(sessions, store, access, user).receipt(identifier, token)
    if result is None:
        raise HTTPException(404, "Assistant turn not found")
    return result


@router.post("/{identifier}/ai/{token}/cancel")
async def cancel(
    identifier: UUID,
    token: UUID,
    user=Depends(EDIT),
    db: AsyncSession = Depends(get_db),
    store=Depends(proposal_store),
    sessions=Depends(proposal_sessions),
):
    access = await authorized_proposal(db, identifier, user, "estimates:create")
    await db.commit()
    repo = repository(sessions, store, access, user)
    if await repo.receipt(identifier, token) is None:
        raise HTTPException(404, "Assistant turn not found")
    await repo.fail(
        identifier,
        ProposalAiRequest(turnId=token, message="Canceled", expectedRevision=1),
        ProposalAiError("canceled", "AI was canceled. Your saved draft is unchanged."),
        {},
    )
    return {"ok": True}
