"Safe customer DTOs contain approved selling prices, never storage keys or internal access data."

from sqlalchemy import text

from app.schemas.proposal_document import ProposalSelection
from app.services.proposal_acceptance import accept_proposal
from app.services.proposal_business import selected_business_snapshot
from app.services.proposal_crm_effects import record_proposal_acceptance
from app.services.proposal_finance import calculate_proposal
from app.services.proposal_publications import publication_context


def public_selection(document, selection):
    _selected, result = selected_business_snapshot(document, selection=selection)
    return {
        "selection": selection.model_dump(mode="json"),
        "offerTitle": result["offerTitle"],
        "totalCents": result["totalCents"],
        "payments": result["payments"],
        "services": [{"id": item["id"], "title": item["title"]} for item in result["services"]],
    }


def _public_offers(document):
    services = {item.id: item for item in document.services}
    result = []
    for offer in document.offers:
        selection = ProposalSelection(offerId=offer.id)
        candidate = document.model_copy(deep=True)
        candidate.selection = selection
        total = calculate_proposal(candidate).totalCents
        try:
            public_selection(document, selection)
            available = True
        except ValueError:
            available = False
        result.append(
            {
                "id": offer.id,
                "title": offer.title,
                "totalCents": total,
                "available": available,
                "includedServices": [services[identifier].title for identifier in offer.serviceIds],
                "addons": [
                    {"id": identifier, "title": services[identifier].title}
                    for identifier in offer.optionalServiceIds
                ],
            }
        )
    return result


async def public_proposal_response(db, token):
    publication, document, _fingerprint, artifact, latest, accepted = await publication_context(
        db, token
    )
    record = (await db.execute(text("SELECT estimate_number,status FROM estimates WHERE id=:id"),
                               {"id": publication.estimate_id})).mappings().one()
    selection = document.selection
    if selection.offerId is None:
        selection = ProposalSelection(offerId=calculate_proposal(document).selectedOfferId)
    chosen = public_selection(document, selection)
    same_acceptance = accepted is not None and accepted.revision == publication.revision
    if same_acceptance:
        from app.schemas.proposal_document import ProposalDocument

        accepted_document = ProposalDocument.model_validate(accepted.document)
        chosen = public_selection(accepted_document, accepted_document.selection)
    await db.execute(
        text("UPDATE estimates SET viewed_at=COALESCE(viewed_at,NOW()) WHERE id=:id"),
        {"id": publication.estimate_id},
    )
    return {
        "proposal": {
            "documentType": "composed-proposal",
            "id": publication.estimate_id,
            "estimateNumber": record["estimate_number"],
            "revision": publication.revision,
            "status": "accepted"
            if same_acceptance
            else "superseded"
            if (latest is not None and latest > publication.revision) or accepted is not None
            else "unavailable"
            if record["status"] in {"accepted", "approved", "declined"}
            else "sent",
            "customerName": document.customer.name,
            "customerAddress": document.property.address,
            "companyName": document.company.name,
            "companyPhone": document.company.phone,
            "title": document.title,
            "offers": _public_offers(document),
            "selected": chosen,
            "pageCount": artifact.page_count,
            "documentUrl": f"/api/proposal/{token}/document",
            "pdfUrl": f"/api/proposal/{token}/pdf",
            "signatureName": accepted.signature_name if same_acceptance else None,
            "acceptedAt": accepted.created_at.isoformat() if same_acceptance else None,
            "canAccept": accepted is None and (latest is None or latest <= publication.revision)
                and record["status"] not in {"accepted", "approved", "declined"},
        }
    }


async def sign_customer_proposal(db, token, request):
    publication, document, _fingerprint, _artifact, _latest, before = await publication_context(
        db, token
    )
    accepted, job, created = await accept_proposal(db, publication, document, request)
    if created:
        await record_proposal_acceptance(db, accepted, job)
    await db.commit()
    return {
        "ok": True,
        "message": "Your selected proposal was accepted.",
        "totalCents": accepted.total_cents,
        "jobId": job["id"],
        "jobNumber": job["job_number"],
    }
