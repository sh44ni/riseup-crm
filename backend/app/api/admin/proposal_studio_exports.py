# ruff: noqa: PLR0913, PLR0917 -- FastAPI declares request fields and authenticated dependencies as parameters.
"""Authenticated immutable PDF retrieval by explicit saved revision."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin.proposal_studio import VIEW
from app.api.admin.proposal_studio_support import (
    StudioRoute,
    proposal_artifact_store,
    proposal_sessions,
    proposal_store,
)
from app.core.database import get_db
from app.services.proposal_artifacts import artifact_bytes, ensure_proposal_artifact
from app.services.proposal_crm_access import authorized_proposal

router = APIRouter(prefix="/proposal-studio", route_class=StudioRoute)


@router.get("/{identifier}/pdf")
async def pdf(
    identifier: UUID,
    revision: int = Query(ge=1),
    user=Depends(VIEW),
    db: AsyncSession = Depends(get_db),
    media=Depends(proposal_store),
    artifacts=Depends(proposal_artifact_store),
    sessions=Depends(proposal_sessions),
):  # noqa: PLR0913, PLR0917 -- declarative FastAPI dependencies
    access = await authorized_proposal(db, identifier, user)
    await db.commit()
    artifact = await ensure_proposal_artifact(
        sessions, identifier, access["owner_id"], revision, media, artifacts
    )
    content = await artifact_bytes(artifacts, artifact, "pdf")
    filename = f"RiseUp_Proposal_{identifier.hex[:12]}_r{revision}.pdf"
    return Response(
        content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "ETag": '"' + artifact.pdf_sha256 + '"',
        },
    )
