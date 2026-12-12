"""Typed projections preserve existing CRM identifiers and unknown prices."""

import hashlib
import json
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import select, text

from app.core.uow import UnitOfWork
from app.models.proposal_document import ProposalEstimateLink
from app.schemas.proposal_document import CompanySnapshot, ProposalDocument
from app.services.proposal_brand import load_riseup_brand
from app.services.proposal_composition import plan_pages
from app.services.proposal_crm_access import human_actor_id, linked_identity
from app.services.proposal_documents import create_proposal, read_proposal
from app.services.proposal_finance import calculate_proposal
from app.shared.numbering import next_document_number

STUDIO_TEMPLATE = "proposal_studio"


async def stored_company_snapshot(db):
    """Read actual saved settings, never the display fallbacks used by older templates."""
    if await db.scalar(text("SELECT to_regclass('app_settings')")) is None:
        return CompanySnapshot()
    value = await db.scalar(text("SELECT value FROM app_settings WHERE key='company_profile'"))
    if isinstance(value, str):
        value = json.loads(value)
    profile = value if isinstance(value, dict) else {}
    license_number = profile.get("licenseNumber") or profile.get("license_cslb")
    return CompanySnapshot(
        name=profile.get("dba") or profile.get("legalName") or profile.get("company_name") or "",
        address=profile.get("hqAddress") or profile.get("office_address") or "",
        phone=profile.get("publicPhone") or profile.get("phone") or "",
        email=profile.get("primaryEmail") or profile.get("email") or "",
        licenseNumbers=[license_number] if license_number else [],
        approved=False,
    )


def is_studio_estimate(estimate):
    data = estimate.get("proposal_data") or {}
    if isinstance(data, str):
        data = json.loads(data)
    return estimate.get("template_key") == STUDIO_TEMPLATE or (
        isinstance(data, dict) and data.get("documentType") == "composed-proposal"
    )


def crm_projection(document):
    evaluation = calculate_proposal(document)
    return {
        "name": document.customer.name,
        "phone": document.customer.phone,
        "email": document.customer.email,
        "address": document.property.address,
        "city": document.property.city,
        "zip": document.property.postalCode,
        "client_id": document.customer.clientId,
        "lead_id": document.customer.leadId,
        "service_type": ", ".join(service.title for service in document.services),
        "total": Decimal(evaluation.totalCents) / 100
        if evaluation.totalCents is not None
        else None,
        "version": document.revision,
        "data": json.dumps(
            {
                "schemaVersion": 1,
                "documentType": "composed-proposal",
                "documentId": str(document.id),
                "revision": document.revision,
            }
        ),
    }


async def create_crm_proposal(db, request, user):
    actor = human_actor_id(user)
    fingerprint = hashlib.sha256(request.model_dump_json().encode()).hexdigest()
    await db.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"),
        {"key": f"proposal:{actor}:{request.token}"},
    )
    existing = await db.scalar(
        select(ProposalEstimateLink).where(
            ProposalEstimateLink.owner_id == actor,
            ProposalEstimateLink.creation_token == request.token,
        )
    )
    if existing is not None:
        if existing.creation_fingerprint != fingerprint:
            raise HTTPException(
                409, "This draft creation token was used for different customer details"
            )
        return await read_proposal(db, existing.document_id, actor)
    customer, property_snapshot = await linked_identity(
        db, request.customer, request.property, user
    )
    document = plan_pages(
        ProposalDocument(
            brand=load_riseup_brand(),
            customer=customer,
            property=property_snapshot,
            company=await stored_company_snapshot(db),
        )
    )
    document = await create_proposal(db, document, actor)
    projection = crm_projection(document)
    projection.update(
        {"number": await next_document_number(UnitOfWork(db), "estimate"), "actor": actor}
    )
    estimate_id = await db.scalar(
        text("""
        INSERT INTO estimates (
            estimate_number, template_key, proposal_data, customer_name, customer_phone,
            customer_email, customer_address, customer_city, customer_zip, lead_id, client_id,
            service_type, total, created_by, roof_squares, roof_pitch, stories, tearoff_layers,
            material_type, material_cost, labor_cost, subtotal, margin_pct, financing_months
        ) VALUES (
            :number, 'proposal_studio', CAST(:data AS jsonb), :name, :phone, :email,
            :address, :city, :zip, :lead_id, :client_id, :service_type, :total, :actor,
            NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
        ) RETURNING id
    """),
        projection,
    )
    db.add(
        ProposalEstimateLink(
            document_id=document.id,
            estimate_id=estimate_id,
            owner_id=actor,
            creation_token=request.token,
            creation_fingerprint=fingerprint,
        )
    )
    await db.flush()
    return document


async def sync_crm_projection(db, document):
    projection = crm_projection(document)
    projection["document_id"] = document.id
    # Sent and accepted business rows retain their issued identity and amount.
    # Draft revisions remain editable independently of a later immutable publication.
    await db.execute(
        text("""
        UPDATE estimates e SET customer_name=:name, customer_phone=:phone, customer_email=:email,
            customer_address=:address, customer_city=:city, customer_zip=:zip,
            client_id=:client_id, lead_id=:lead_id, service_type=:service_type, total=:total,
            version=:version, proposal_data=CAST(:data AS jsonb), pdf_url=NULL, updated_at=NOW()
        FROM proposal_estimate_links l WHERE l.document_id=:document_id
            AND e.id=l.estimate_id AND e.status='draft'
    """),
        projection,
    )
