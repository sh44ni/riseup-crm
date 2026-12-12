"""Internal append-only catalog persistence; admin authorization belongs at the API boundary."""

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.proposal_document import ProposalCatalogVersion
from app.schemas.proposal_catalog import CATALOG_ADAPTER, CatalogEntry
from app.services.proposal_documents import ProposalConflictError


async def append_catalog_version(db: AsyncSession, entry: CatalogEntry, actor_id: int) -> None:
    entry = CATALOG_ADAPTER.validate_python(entry.model_dump(mode="json"))
    # Catalog approval is the single administrative authority for copied policy snapshots.
    if entry.kind == "warranty":
        entry.definition.approved = entry.approved
    elif entry.kind == "payment":
        entry.definition.schedule.approved = entry.approved
    definition = entry.definition
    _validate_approval(entry)
    latest = await db.scalar(
        select(func.max(ProposalCatalogVersion.version)).where(
            ProposalCatalogVersion.kind == entry.kind,
            ProposalCatalogVersion.id == definition.id,
        )
    )
    if definition.version != (latest or 0) + 1:
        message = "Catalog versions must be appended sequentially"
        raise ProposalConflictError(message)
    async with db.begin_nested():
        db.add(
            ProposalCatalogVersion(
                kind=entry.kind,
                id=definition.id,
                version=definition.version,
                definition=entry.model_dump(mode="json"),
                approved=entry.approved,
                actor_id=actor_id,
            )
        )
        await db.flush()


async def read_catalog_version(
    db: AsyncSession,
    kind: str,
    identifier: str,
    version: int,
) -> CatalogEntry | None:
    payload = await db.scalar(
        select(ProposalCatalogVersion.definition).where(
            ProposalCatalogVersion.kind == kind,
            ProposalCatalogVersion.id == identifier,
            ProposalCatalogVersion.version == version,
        )
    )
    return CATALOG_ADAPTER.validate_python(payload) if payload is not None else None


def _validate_approval(entry):
    if entry.kind == "service":
        names = entry.definition.requiredInputs
        if any(not name.strip() for name in names) or len(set(names)) != len(names):
            message = "Required inputs need unique readable names"
            raise ValueError(message)
    if not entry.approved or entry.kind == "brand":
        return
    definition = entry.definition
    if not definition.title.strip():
        message = "Approved company definitions need a readable title"
        raise ValueError(message)
    if entry.kind == "warranty" and (
        not definition.terms or any(not item.text.strip() for item in definition.terms)
    ):
        message = "Approve exact warranty coverage terms before publishing this policy"
        raise ValueError(message)
    if entry.kind == "payment" and (
        not definition.schedule.milestones
        or any(
            not item.title.strip() or not item.trigger.strip()
            for item in definition.schedule.milestones
        )
    ):
        message = "Approved payment policies need named milestones and due triggers"
        raise ValueError(message)
