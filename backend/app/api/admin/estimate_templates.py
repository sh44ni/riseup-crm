"""Template catalog and revision-checked drafting for the four reference designs."""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin.estimates import _assert_estimate_access
from app.core.database import get_db
from app.core.permissions import require_permission
from app.schemas.reference_estimates import ReferenceEstimate
from app.services.estimate_template_registry import get_all_templates, get_template
from app.services.reference_estimate_defaults import get_reference_defaults, photo_slots
from app.services.reference_estimate_drafts import (
    create_reference_draft,
    may_link_reference_client,
    read_reference_draft,
    save_reference_draft,
)
from app.services.reference_estimate_renderer import render_reference_html

router = APIRouter()
VIEW_PERMISSION = require_permission("estimates:view")
CREATE_PERMISSION = require_permission("estimates:create")


class TemplateCatalogResponse(BaseModel):
    ok: bool = True
    templates: list[dict[str, Any]]


class TemplateDefaultsResponse(BaseModel):
    template: dict[str, Any]
    proposalData: ReferenceEstimate
    photoSlots: list[dict[str, Any]]


class ReferenceDraftResponse(BaseModel):
    ok: bool = True
    estimate: dict[str, Any]


class SaveReferenceDraft(BaseModel):
    version: int = Field(ge=1)
    proposalData: ReferenceEstimate


@router.get("/estimate-templates", response_model=TemplateCatalogResponse)
@router.get("/estimates/templates", response_model=TemplateCatalogResponse)
async def templates(user: dict[str, Any] = Depends(VIEW_PERMISSION)):
    return {"ok": True, "templates": get_all_templates()}


@router.get("/estimate-templates/{template_id}/defaults", response_model=TemplateDefaultsResponse)
async def template_defaults(template_id: str, user: dict[str, Any] = Depends(CREATE_PERMISSION)):
    template = get_template(template_id)
    if template is None or template["id"] == "two-options":
        raise HTTPException(status_code=404, detail="Reference template not found")
    return {
        "template": template,
        "proposalData": get_reference_defaults(template["id"]),
        "photoSlots": photo_slots(template["id"]),
    }


@router.post("/estimate-templates/{template_id}/preview", response_model=str)
async def preview_template(
    template_id: str,
    proposal: ReferenceEstimate,
    page: int | None = None,
    user: dict[str, Any] = Depends(CREATE_PERMISSION),
):
    if proposal.templateId != template_id:
        raise HTTPException(status_code=422, detail="Payload and template must match")
    try:
        html = render_reference_html(proposal.model_dump(mode="json"), page)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return Response(html, media_type="text/html")


@router.post("/estimate-template-drafts", response_model=ReferenceDraftResponse)
async def create_draft(
    proposal: ReferenceEstimate,
    user: dict[str, Any] = Depends(CREATE_PERMISSION),
    db: AsyncSession = Depends(get_db),
):
    # Drafting is available while exact-design verification is in progress; send remains gated.
    if not await may_link_reference_client(db, proposal, user):
        raise HTTPException(status_code=403, detail="Cannot link this lead or client")
    estimate = await create_reference_draft(db, proposal, int(user["id"]))
    await db.commit()
    return {"ok": True, "estimate": estimate}


@router.patch("/estimate-template-drafts/{estimate_id}", response_model=ReferenceDraftResponse)
async def save_draft(
    estimate_id: int,
    payload: SaveReferenceDraft,
    user: dict[str, Any] = Depends(CREATE_PERMISSION),
    db: AsyncSession = Depends(get_db),
):
    existing = await read_reference_draft(db, estimate_id)
    if existing is None:
        raise HTTPException(status_code=404, detail="Estimate not found")
    await _assert_estimate_access(db, existing, user, "estimates:create")
    if not await may_link_reference_client(db, payload.proposalData, user):
        raise HTTPException(status_code=403, detail="Cannot link this lead or client")
    updated = await save_reference_draft(db, estimate_id, payload.version, payload.proposalData)
    if updated is None:
        raise HTTPException(
            status_code=409, detail="This draft changed. Reload before saving again."
        )
    await db.commit()
    return {"ok": True, "estimate": updated}
