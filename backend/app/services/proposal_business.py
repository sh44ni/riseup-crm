"""The selected offer is the sole financial source for downstream CRM records."""

from sqlalchemy import select, text

from app.models.proposal_document import ProposalEstimateLink, ProposalRevision
from app.models.proposal_publication import ProposalAcceptance
from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_documents import (
    ProposalNotFoundError,
    document_fingerprint,
    read_proposal,
)
from app.services.proposal_finance import service_prices, validate_proposal


def selected_business_snapshot(document, *, selection=None, source_fingerprint=None):
    value = document.model_copy(deep=True)
    if selection is not None:
        value.selection = selection
    value = ProposalDocument.model_validate(value.model_dump(mode="json"))
    evaluation = validate_proposal(value)
    if evaluation.errors or value.pendingReview:
        message = (
            "Complete the selected offer, scope, pricing, policies and review "
            "before using this proposal"
        )
        raise ValueError(message)
    value.selection.offerId = evaluation.selectedOfferId
    offer = next(item for item in value.offers if item.id == evaluation.selectedOfferId)
    included = set(offer.serviceIds + value.selection.addonServiceIds)
    services = [service for service in value.services if service.id in included]
    policies = {identifier for service in services for identifier in service.warrantyIds}
    prices = service_prices(value)
    projection = {
        "source": {
            "documentId": str(document.id),
            "revision": document.revision,
            "fingerprint": source_fingerprint or document_fingerprint(document),
            "offerId": offer.id,
            "addonServiceIds": value.selection.addonServiceIds,
        },
        "title": document.title,
        "offerTitle": offer.title,
        "totalCents": evaluation.totalCents,
        "company": value.company.model_dump(mode="json"),
        "customer": value.customer.model_dump(mode="json"),
        "property": value.property.model_dump(mode="json"),
        "services": [item.model_dump(mode="json") for item in services],
        "servicePricesCents": {item.id: prices[item.id] for item in services},
        "pricingBasis": offer.pricingBasis,
        "warranties": [
            policy.model_dump(mode="json") for policy in value.warranties if policy.id in policies
        ],
        "payments": [
            {
                "id": item.id,
                "title": item.title,
                "trigger": item.trigger,
                "amountCents": evaluation.paymentAmountsCents[item.id],
            }
            for item in value.paymentSchedule.milestones
        ],
        "financingNotes": [item.text for item in value.financingNotes],
    }
    return value, projection


async def revision_document(db, document_id, revision):
    row = (
        await db.execute(
            select(ProposalRevision.document, ProposalRevision.fingerprint).where(
                ProposalRevision.document_id == document_id, ProposalRevision.revision == revision
            )
        )
    ).one_or_none()
    if row is None:
        raise ProposalNotFoundError(revision)
    return ProposalDocument.model_validate(row.document), row.fingerprint


async def business_projection(db, document_id, owner_id, revision=None):
    current = await read_proposal(db, document_id, owner_id)
    link = await db.scalar(
        select(ProposalEstimateLink).where(ProposalEstimateLink.document_id == document_id)
    )
    if link is None:
        raise ProposalNotFoundError(document_id)
    accepted = await db.scalar(
        select(ProposalAcceptance).where(ProposalAcceptance.estimate_id == link.estimate_id)
    )
    if accepted is not None:
        document = ProposalDocument.model_validate(accepted.document)
        _original, fingerprint = await revision_document(db, document_id, accepted.revision)
    else:
        if revision is None:
            active = await db.scalar(
                text(
                    "SELECT p.revision FROM proposal_publications p JOIN estimates e "
                    "ON e.id=p.estimate_id AND e.access_token=p.token WHERE e.id=:id"
                ),
                {"id": link.estimate_id},
            )
            revision = active if active is not None else current.revision
        document, fingerprint = await revision_document(db, document_id, revision)
    _selected, result = selected_business_snapshot(document, source_fingerprint=fingerprint)
    result["estimateId"] = link.estimate_id
    result["estimateNumber"] = await db.scalar(
        text("SELECT estimate_number FROM estimates WHERE id=:id"), {"id": link.estimate_id}
    )
    result["acceptanceId"] = str(accepted.id) if accepted else None
    result["resolvedClientId"] = accepted.client_id if accepted else document.customer.clientId
    return result
