"""Append contact changes to current drafts; issued revisions and artifacts stay immutable."""

from sqlalchemy import or_, select, text

from app.core.actor_context import get_actor
from app.models.proposal_document import ProposalEstimateLink, ProposalRecord
from app.schemas.proposal_document import ProposalDocument, ProposalReviewItem
from app.services.proposal_crm import sync_crm_projection
from app.services.proposal_documents import RevisionChange, save_proposal


async def sync_proposal_contacts(db, *, client_id, lead_id, changes):
    # A disabled new-creation rollout must still leave unmigrated legacy CRM usable.
    if await db.scalar(text("SELECT to_regclass('proposal_estimate_links')")) is None:
        return
    conditions = []
    if client_id is not None:
        conditions.append(ProposalRecord.client_id == client_id)
    if lead_id is not None:
        conditions.append(ProposalRecord.lead_id == lead_id)
    if not conditions:
        return
    rows = (
        await db.scalars(
            select(ProposalRecord)
            .join(ProposalEstimateLink, ProposalEstimateLink.document_id == ProposalRecord.id)
            .where(or_(*conditions))
            .where(
                text(
                    "EXISTS (SELECT 1 FROM estimates e WHERE "
                    "e.id=proposal_estimate_links.estimate_id AND e.status NOT IN "
                    "('accepted','approved','declined'))"
                )
            )
            .with_for_update(of=ProposalRecord)
        )
    ).all()
    actor = get_actor()
    for row in rows:
        document = ProposalDocument.model_validate(row.document)
        before = document.model_dump(mode="json")
        _change_identity(document, changes)
        if document.model_dump(mode="json") == before:
            continue
        review = ProposalReviewItem(
            id="crm-contact-review",
            target="identity",
            message=(
                "CRM contact details changed. Review the customer and property before "
                "sharing this revision."
            ),
        )
        document.pendingReview = [
            item for item in document.pendingReview if item.id != review.id
        ] + [review]
        saved = await save_proposal(
            db,
            document,
            row.owner_id,
            document.revision,
            change=RevisionChange(
                actorKind="sync",
                actorId=actor.user_id if actor else None,
                summary=(
                    "CRM customer and property details synchronized; earlier issued "
                    "revisions retained"
                ),
            ),
        )
        await sync_crm_projection(db, saved)


def _change_identity(document, changes):
    for source, target in (("name", "name"), ("email", "email"), ("phone", "phone")):
        value = changes.get(source)
        if value is not None and (source != "name" or str(value).strip()):
            setattr(document.customer, target, str(value).strip())
    for source, target in (("address", "address"), ("city", "city"), ("zip", "postalCode")):
        if changes.get(source) is not None:
            setattr(document.property, target, str(changes[source]).strip())
