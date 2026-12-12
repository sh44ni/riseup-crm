"""Read approved knowledge and append explicit company-maintained versions."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import Field
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.admin.proposal_studio import VIEW
from app.api.admin.proposal_studio_support import StudioRoute
from app.core.database import get_db
from app.core.permissions import has_permission, require_any_permission
from app.models.proposal_document import ProposalCatalogVersion
from app.schemas.proposal_catalog import CatalogEntry
from app.schemas.proposal_document import ProposalValue
from app.services.proposal_catalog import append_catalog_version, read_catalog_version
from app.services.proposal_crm_access import human_actor_id

router = APIRouter(prefix="/proposal-studio/catalog", route_class=StudioRoute)
MANAGE = require_any_permission(["settings:edit", "estimates:edit_pricing_templates"])


class CatalogAppend(ProposalValue):
    entry: CatalogEntry
    expectedVersion: int = Field(ge=0)


@router.get("/{kind}")
async def catalog(
    kind: Literal["service", "warranty", "payment"],
    includeDrafts: bool = False,
    user=Depends(VIEW),
    db: AsyncSession = Depends(get_db),
):
    if includeDrafts and not (
        has_permission(user, "settings:edit")
        or has_permission(user, "estimates:edit_pricing_templates")
    ):
        raise HTTPException(403, "Catalog maintenance permission is required")
    query = select(ProposalCatalogVersion.definition).where(ProposalCatalogVersion.kind == kind)
    if not includeDrafts:
        query = query.where(ProposalCatalogVersion.approved.is_(True))
    query = (
        query.distinct(ProposalCatalogVersion.kind, ProposalCatalogVersion.id)
        .order_by(
            ProposalCatalogVersion.kind,
            ProposalCatalogVersion.id,
            ProposalCatalogVersion.version.desc(),
        )
        .limit(250)
    )
    return list((await db.scalars(query)).all())


@router.post("")
async def append(payload: CatalogAppend, user=Depends(MANAGE), db: AsyncSession = Depends(get_db)):
    entry = payload.entry
    if entry.kind == "brand":
        raise HTTPException(
            422, "Brand artwork is packaged and pinned through the approved asset workflow"
        )
    if entry.definition.version != payload.expectedVersion + 1:
        raise HTTPException(409, "Reload the current catalog version before saving")
    await db.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"),
        {"key": f"proposal-catalog:{entry.kind}:{entry.definition.id}"},
    )
    await append_catalog_version(db, entry, human_actor_id(user))
    saved = await read_catalog_version(
        db, entry.kind, entry.definition.id, entry.definition.version
    )
    await db.commit()
    return saved.model_dump(mode="json")
