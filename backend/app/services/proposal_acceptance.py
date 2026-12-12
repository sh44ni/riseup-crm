"""Accept one validated selection once and create/reuse its existing-CRM job atomically."""

import json
from decimal import Decimal
from uuid import uuid4

from sqlalchemy import select, text

from app.core.uow import UnitOfWork
from app.models.proposal_document import ProposalRecord
from app.models.proposal_publication import ProposalAcceptance, ProposalPublication
from app.services.proposal_business import selected_business_snapshot
from app.services.proposal_documents import ProposalConflictError, document_fingerprint
from app.services.proposal_publications import active_publication_revision
from app.services.sync import find_or_create_client, recalculate_client_stats
from app.shared.numbering import next_document_number


async def accept_proposal(db, publication, document, request):
    if not request.agreed:
        message = "Review the selected scope and terms and confirm your agreement before accepting"
        raise ValueError(message)
    estimate = (
        (
            await db.execute(
                text("SELECT * FROM estimates WHERE id=:id FOR UPDATE"),
                {"id": publication.estimate_id},
            )
        )
        .mappings()
        .one()
    )
    existing = await db.scalar(
        select(ProposalAcceptance).where(ProposalAcceptance.estimate_id == publication.estimate_id)
    )
    selected, business = selected_business_snapshot(document, selection=request.selection)
    if existing is not None:
        if (
            existing.publication_id != publication.id
            or existing.fingerprint != document_fingerprint(selected)
            or existing.signature_name != request.signatureName.strip()
        ):
            message = "This estimate already has a different accepted agreement"
            raise ProposalConflictError(message)
        return existing, await _existing_job(db, estimate["id"]), False
    latest = await active_publication_revision(db, estimate["id"])
    if (latest is not None and latest > publication.revision) or estimate["status"] in {
        "accepted",
        "approved",
        "declined",
    }:
        message = (
            "This customer link is no longer available for acceptance. Contact "
            "the company for the current agreement"
        )
        raise ProposalConflictError(message)
    owner_id = await db.scalar(
        select(ProposalRecord.owner_id).where(ProposalRecord.id == document.id)
    )
    client_id = await _resolve_client(db, selected, business, owner_id)
    acceptance = ProposalAcceptance(
        id=uuid4(),
        document_id=document.id,
        revision=document.revision,
        estimate_id=estimate["id"],
        publication_id=publication.id,
        channel="portal",
        signature_name=request.signatureName.strip(),
        document=selected.model_dump(mode="json"),
        fingerprint=document_fingerprint(selected),
        total_cents=business["totalCents"],
        client_id=client_id,
    )
    db.add(acceptance)
    await db.flush()
    job = await _create_job(db, estimate, acceptance, business, owner_id)
    await _update_estimate(db, estimate, acceptance, business)
    await _advance_lead(db, selected.customer.leadId, client_id, acceptance.total_cents)
    await recalculate_client_stats(db, client_id)
    return acceptance, job, True


async def _resolve_client(db, document, business, owner_id):
    if document.customer.clientId is not None:
        return document.customer.clientId
    identifier = await find_or_create_client(
        db,
        {
            "fullName": document.customer.name,
            "phone": document.customer.phone,
            "email": document.customer.email,
            "address": document.property.address,
            "city": document.property.city,
            "zip": document.property.postalCode,
            "serviceType": business["offerTitle"],
            "leadSource": "proposal_portal",
        },
    )
    await db.execute(
        text(
            "UPDATE clients SET "
            "acquired_by_user_id=COALESCE(acquired_by_user_id,:owner) WHERE "
            "id=:id"
        ),
        {"owner": owner_id, "id": identifier},
    )
    return identifier


async def _existing_job(db, estimate_id):
    return (
        (
            await db.execute(
                text(
                    (
                        "SELECT id, job_number, contract_value FROM jobs WHERE "
                        "estimate_id=:id ORDER BY id LIMIT 1"
                    )
                ),
                {"id": estimate_id},
            )
        )
        .mappings()
        .first()
    )


async def _create_job(db, estimate, acceptance, business, owner_id):
    existing = await _existing_job(db, estimate["id"])
    amount = Decimal(acceptance.total_cents) / 100
    if existing is not None:
        if existing["contract_value"] != amount:
            message = "The linked job needs review before this agreement can be accepted"
            raise ProposalConflictError(message)
        return existing
    number = await next_document_number(UnitOfWork(db), "job")
    scope = "\n\n".join(
        service["title"] + "\n" + "\n".join(item["text"] for item in service["scope"])
        for service in business["services"]
    )
    notes = (
        f"Accepted proposal {estimate['estimate_number']}, revision {acceptance.revision}.\n"
        f"{scope}\nSource: {json.dumps(business['source'])}"
    )
    return (
        (
            await db.execute(
                text("""
        INSERT INTO jobs (lead_id,client_id,estimate_id,job_number,status,customer_name,
            customer_phone,customer_email,address,city,zip,service_type,contract_value,notes,created_by)
        VALUES (:lead,:client,:estimate,:number,'permit_pending',:name,:phone,:email,:address,
            :city,:zip,:service,:amount,:notes,:owner) RETURNING id,job_number,contract_value
    """),
                {
                    "lead": estimate.get("lead_id"),
                    "client": acceptance.client_id,
                    "estimate": estimate["id"],
                    "number": number,
                    "name": business["customer"]["name"],
                    "phone": business["customer"]["phone"],
                    "email": business["customer"]["email"],
                    "address": business["property"]["address"],
                    "city": business["property"]["city"],
                    "zip": business["property"]["postalCode"],
                    "service": business["offerTitle"],
                    "amount": amount,
                    "notes": notes,
                    "owner": owner_id,
                },
            )
        )
        .mappings()
        .one()
    )


async def _update_estimate(db, estimate, acceptance, business):
    await db.execute(
        text("""
        UPDATE estimates SET status='accepted', accepted_at=NOW(), signature_name=:signature,
            total=:total, client_id=:client, customer_name=:name, customer_phone=:phone,
            customer_email=:email, customer_address=:address, customer_city=:city,
            customer_zip=:zip, service_type=:service, job_id=:job,
            access_token=COALESCE(:token,access_token), updated_at=NOW()
        WHERE id=:id
    """),
        {
            "id": estimate["id"],
            "signature": acceptance.signature_name,
            "token": await db.scalar(
                select(ProposalPublication.token).where(
                    ProposalPublication.id == acceptance.publication_id
                )
            ),
            "total": Decimal(acceptance.total_cents) / 100,
            "client": acceptance.client_id,
            "name": business["customer"]["name"],
            "phone": business["customer"]["phone"],
            "email": business["customer"]["email"],
            "address": business["property"]["address"],
            "city": business["property"]["city"],
            "zip": business["property"]["postalCode"],
            "service": business["offerTitle"],
            "job": (await _existing_job(db, estimate["id"]))["id"],
        },
    )


async def _advance_lead(db, lead_id, client_id, total_cents):
    if lead_id is None:
        return
    await db.execute(
        text("""
        UPDATE leads SET status='won',pipeline_stage='contract_signed',stage_entered_at=NOW(),
            contract_signed_at=NOW(),estimated_value=:total,client_id=COALESCE(client_id,:client),
            updated_at=NOW() WHERE id=:id
    """),
        {"id": lead_id, "client": client_id, "total": Decimal(total_cents) / 100},
    )
