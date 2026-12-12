"""Published customer token access; no authentication grants access to unpublished drafts."""

from fastapi import APIRouter, Depends, Response
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin.proposal_studio_support import StudioRoute, proposal_artifact_store
from app.core.database import get_db
from app.schemas.proposal_document import ProposalSelection
from app.services.proposal_artifacts import artifact_bytes
from app.services.proposal_public_view import public_selection
from app.services.proposal_publications import publication_context

router = APIRouter(route_class=StudioRoute)
PRIVATE = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}


@router.post("/api/proposal/{token}/selection")
async def selection(token: str, payload: ProposalSelection, db: AsyncSession = Depends(get_db)):
    _publication, document, _fingerprint, _artifact, _latest, _accepted = await publication_context(
        db, token
    )
    return JSONResponse(content=public_selection(document, payload), headers=PRIVATE)


@router.get("/api/proposal/{token}/document")
async def document(
    token: str, db: AsyncSession = Depends(get_db), store=Depends(proposal_artifact_store)
):
    _publication, _document, _fingerprint, artifact, _latest, _accepted = await publication_context(
        db, token
    )
    await db.commit()
    content = await artifact_bytes(store, artifact, "html")
    return Response(
        content,
        media_type="text/html",
        headers={
            **PRIVATE,
            "X-Frame-Options": "SAMEORIGIN",
            "Content-Security-Policy": (
                "default-src 'none'; img-src data:; style-src 'unsafe-inline'; "
                "font-src data:; frame-ancestors 'self'; sandbox"
            ),
        },
    )


@router.get("/api/proposal/{token}/pdf")
async def pdf(
    token: str, db: AsyncSession = Depends(get_db), store=Depends(proposal_artifact_store)
):
    publication, _document, _fingerprint, artifact, _latest, _accepted = await publication_context(
        db, token
    )
    await db.commit()
    content = await artifact_bytes(store, artifact, "pdf")
    return Response(
        content,
        media_type="application/pdf",
        headers={
            **PRIVATE,
            "Content-Disposition": (
                f'attachment; filename="RiseUp_Proposal_r{publication.revision}.pdf"'
            ),
        },
    )
