"""
Public Contract Portal & Electronic Signing Routes
===================================================
Public endpoints for homeowners to view, initial, and sign contracts without login.
"""

import json
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.logger import get_logger
from app.schemas.contracts import PublicSignContractRequest
from app.services.contract_pdf_generator import save_contract_pdf

logger = get_logger(__name__)
router = APIRouter(tags=["Public Contracts Portal"])


@router.get("/api/contract/{token}")
async def get_public_contract(token: str, db: AsyncSession = Depends(get_db)):
    """
    Public endpoint for homeowner contract signing wizard.
    Retrieves project details, scope of work, progress payment milestones,
    and statutory disclosures.
    """
    if len(token) < 8:
        raise HTTPException(status_code=404, detail="Contract not found or invalid link")

    sql = text("""
        SELECT c.*, l.full_name as lead_name, l.phone as lead_phone, l.email as lead_email,
               l.address as lead_address, l.city as lead_city
        FROM contracts c
        LEFT JOIN leads l ON c.lead_id = l.id
        WHERE c.signing_token = :token AND c.signing_token IS NOT NULL
        LIMIT 1
    """)
    res = (await db.execute(sql, {"token": token})).mappings().first()
    if not res:
        raise HTTPException(status_code=404, detail="Contract not found or signing link has expired")

    row = dict(res)
    raw_data = row.get("contract_data")
    if raw_data:
        contract_data = json.loads(raw_data) if isinstance(raw_data, str) else dict(raw_data)
    else:
        contract_data = {}

    is_signed = row.get("status") in ("signed", "client_signed") or bool(row.get("client_signed_at"))
    is_counter_signed = bool(
        row.get("counter_signed_at")
        or (row.get("status") == "signed" and contract_data.get("is_counter_signed"))
    )

    public_contract = {
        "id": row["id"],
        "contractNumber": row.get("contract_number") or f"RU-{row['id']}",
        "status": row.get("status", "draft"),
        "signingToken": row.get("signing_token"),
        "isSigned": is_signed,
        "signedAt": row["client_signed_at"].isoformat() if row.get("client_signed_at") else None,
        "signedPdfUrl": row.get("signed_pdf_url"),
        "isCounterSigned": is_counter_signed,
        "counterSignedAt": row["counter_signed_at"].isoformat() if row.get("counter_signed_at") else (contract_data.get("counter_signed_at") or None),
        "clientName": contract_data.get("client_name") or row.get("lead_name") or "",
        "clientEmail": row.get("lead_email") or contract_data.get("client_email") or "",
        "clientPhone": row.get("lead_phone") or contract_data.get("client_phone") or "",
        "projectAddress": contract_data.get("project_address") or row.get("lead_address") or "",
        "contractDate": contract_data.get("contract_date") or (row["created_at"].strftime("%B %d, %Y") if row.get("created_at") else datetime.now(UTC).strftime("%B %d, %Y")),
        "contractorName": contract_data.get("contractor_name") or "",
        "contractorSignatoryName": contract_data.get("contractor_signatory_name") or contract_data.get("contractor_signature_name") or "",
        "contractorSignatoryTitle": contract_data.get("contractor_signatory_title") or contract_data.get("contractor_title") or "",
        "contractorLicense": contract_data.get("contractor_license") or "",
        "salespersonName": contract_data.get("salesperson_name") or row.get("lead_salesperson") or "",
        "approxStartDate": contract_data.get("start_date") or "",
        "substantialCommencementDate": contract_data.get("commencement_date") or "",
        "approxCompletionDate": contract_data.get("completion_date") or "",
        "scopeTitle": contract_data.get("scope_title") or "",
        "scopeIntro": contract_data.get("scope_intro") or "",
        "scopeSections": contract_data.get("scope_sections") or [],
        "contractPrice": contract_data.get("contract_price") or "",
        "downpayment": contract_data.get("downpayment") or "",
        "financeCharge": contract_data.get("finance_charge") or "N/A",
        "paymentSchedule": contract_data.get("payment_schedule") or [],
        "insuranceCarrier": contract_data.get("insurance_carrier") or "",
        "insurancePhone": contract_data.get("insurance_phone") or "",
        "workersCompCarrier": contract_data.get("workers_comp_carrier") or "",
        "workersCompPhone": contract_data.get("workers_comp_phone") or "",
        "cancellationEmail": contract_data.get("cancellation_email") or "",
        "statutoryAcknowledgments": contract_data.get("statutory_acknowledgments"),
        "contractTitle": contract_data.get("contract_title") or contract_data.get("contractTitle") or "HOME IMPROVEMENT CONTRACT",
        "propertyPhotoUrl": contract_data.get("property_photo_url") or contract_data.get("propertyPhotoUrl") or "",
        "preparedByName": contract_data.get("prepared_by_name") or contract_data.get("preparedByName") or "",
        "preparedByTitle": contract_data.get("prepared_by_title") or contract_data.get("preparedByTitle") or "Project Manager",
        "licensingClause": contract_data.get("licensing_clause") or contract_data.get("licensingClause") or "",
        "changeOrderClause": contract_data.get("change_order_clause") or contract_data.get("changeOrderClause") or "",
        "paymentTermsText": contract_data.get("payment_terms_text") or contract_data.get("paymentTermsText") or "",
        "refundPolicyText": contract_data.get("refund_policy_text") or contract_data.get("refundPolicyText") or "",
        "liabilityInsuranceText": contract_data.get("liability_insurance_text") or contract_data.get("liabilityInsuranceText") or "",
        "workersCompText": contract_data.get("workers_comp_text") or contract_data.get("workersCompText") or "",
        "mechanicsLienWarningText": contract_data.get("mechanics_lien_warning_text") or contract_data.get("mechanicsLienWarningText") or "",
        "cslbDisclosureText": contract_data.get("cslb_disclosure_text") or contract_data.get("cslbDisclosureText") or "",
        "representationsText": contract_data.get("representations_text") or contract_data.get("representationsText") or "",
        "generalProvisionsText": contract_data.get("general_provisions_text") or contract_data.get("generalProvisionsText") or "",
        "termTerminationText": contract_data.get("term_termination_text") or contract_data.get("termTerminationText") or "",
        "bondText": contract_data.get("bond_text") or contract_data.get("bondText") or "",
        "threeDayNoticeText": contract_data.get("three_day_notice_text") or contract_data.get("threeDayNoticeText") or "",
        "fiveDayNoticeText": contract_data.get("five_day_notice_text") or contract_data.get("fiveDayNoticeText") or "",
        "jobsiteStandardsText": contract_data.get("jobsite_standards_text") or contract_data.get("jobsiteStandardsText") or "",
        "deckingAllowanceText": contract_data.get("decking_allowance_text") or contract_data.get("deckingAllowanceText") or "",
    }

    return {"contract": public_contract}


@router.post("/api/contract/{token}/sign")
async def sign_public_contract(
    token: str,
    payload: PublicSignContractRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Public electronic execution endpoint.
    Verifies client initials, CSLB statutory acknowledgments, and signature,
    renders the signed & initialed PDF, updates contract status to 'client_signed',
    and records contract signing activity.
    """
    if len(token) < 8:
        raise HTTPException(status_code=404, detail="Contract not found")

    sql = text("""
        SELECT * FROM contracts
        WHERE signing_token = :token AND signing_token IS NOT NULL
        LIMIT 1
        FOR UPDATE
    """)
    contract_res = (await db.execute(sql, {"token": token})).mappings().first()
    if not contract_res:
        raise HTTPException(status_code=404, detail="Contract not found or expired")

    contract = dict(contract_res)
    contract_id = contract["id"]

    # If already signed, reject with 409 Conflict (CAS/optimistic-lock semantics)
    if contract.get("status") in ("signed", "client_signed") and contract.get("signed_pdf_url"):
        already_signed_at = (
            (contract["client_signed_at"].isoformat() if hasattr(contract["client_signed_at"], "isoformat") else str(contract["client_signed_at"]))
            if contract.get("client_signed_at") else None
        )
        raise HTTPException(
            status_code=409,
            detail=f"This contract has already been signed. Signed at: {already_signed_at}",
        )

    # Load stored contract template data
    raw_data = contract.get("contract_data")
    if raw_data:
        contract_data = json.loads(raw_data) if isinstance(raw_data, str) else dict(raw_data)
    else:
        contract_data = {}

    client_ip = request.client.host if request.client else "unknown"
    now_ts = datetime.now(UTC)
    formatted_date = now_ts.strftime("%B %d, %Y")

    effective_name = (payload.signer_name or payload.signature_name).strip()
    effective_sig = (payload.signature_svg or payload.signature_data or payload.signature_name).strip()

    # Persist statutory acknowledgments under California CSLB BPC 7159
    statutory_ack = {
        "agreed_scope": payload.agreed_scope,
        "agreed_milestones": payload.agreed_milestones,
        "agreed_refund": payload.agreed_refund,
        "agreed_disclosures": payload.agreed_disclosures,
        "agreed_cancellation": payload.agreed_cancellation,
        "compliance_reference": "CSLB BPC 7159",
        "acknowledged_at": now_ts.isoformat(),
        "signer_name": effective_name,
        "signer_ip": client_ip,
    }

    # Merge signing values and statutory metadata into contract_data
    contract_data["contract_number"] = contract.get("contract_number") or f"RU-{contract_id}"
    contract_data["is_signed"] = True
    contract_data["signed_at"] = formatted_date
    contract_data["client_initials"] = payload.client_initials.strip().upper()
    contract_data["client_signature_name"] = effective_name
    contract_data["client_signature_type"] = payload.signature_type
    contract_data["client_signature_data"] = effective_sig
    if payload.signature_svg:
        contract_data["signature_svg"] = payload.signature_svg
    contract_data["is_senior_citizen"] = payload.is_senior_citizen
    contract_data["statutory_acknowledgments"] = statutory_ack
    contract_data["agreed_scope"] = payload.agreed_scope
    contract_data["agreed_milestones"] = payload.agreed_milestones
    contract_data["agreed_refund"] = payload.agreed_refund
    contract_data["agreed_disclosures"] = payload.agreed_disclosures
    contract_data["agreed_cancellation"] = payload.agreed_cancellation

    # Generate the Signed & Initialed PDF via Playwright
    try:
        signed_pdf_url = await save_contract_pdf(contract_data, contract_id)
    except Exception:
        logger.exception("Signed contract PDF generation failed (contract_id=%s)", contract_id)
        raise HTTPException(status_code=500, detail="Signed PDF generation failed")

    # Update contract in DB: Mark as 1-Party Signed ('client_signed')
    await db.execute(
        text("""
            UPDATE contracts
            SET status = 'client_signed',
                client_signed_at = :signed_at,
                client_initials = :initials,
                signature_name = :sig_name,
                signature_type = :sig_type,
                signature_data = :sig_data,
                signed_pdf_url = :pdf_url,
                signed_ip = :signed_ip,
                contract_data = :contract_data,
                version = COALESCE(version, 1) + 1,
                updated_at = NOW()
            WHERE id = :id AND (status NOT IN ('signed', 'client_signed') OR status IS NULL)
        """),
        {
            "id": contract_id,
            "signed_at": now_ts,
            "initials": payload.client_initials.strip().upper(),
            "sig_name": effective_name,
            "sig_type": payload.signature_type,
            "sig_data": effective_sig,
            "pdf_url": signed_pdf_url,
            "signed_ip": client_ip,
            "contract_data": json.dumps(contract_data),
        },
    )

    # Advance lead from contract_sent to contract_signed
    raw_val = contract_data.get("contract_price") or contract_data.get("contractPrice") or 0
    if isinstance(raw_val, (int, float)):
        c_price = float(raw_val)
    else:
        cleaned = str(raw_val).replace("$", "").replace(",", "").strip()
        try:
            c_price = float(cleaned) if cleaned else 0.0
        except (ValueError, TypeError):
            c_price = 0.0

    resolved_client_id = contract.get("client_id")
    lead_id = contract.get("lead_id")
    if not lead_id and resolved_client_id:
        lead_row = (await db.execute(
            text("SELECT id FROM leads WHERE client_id = :cid ORDER BY id DESC LIMIT 1"),
            {"cid": resolved_client_id}
        )).first()
        if lead_row:
            lead_id = lead_row[0]
            await db.execute(
                text("UPDATE contracts SET lead_id = :lid WHERE id = :id"),
                {"lid": lead_id, "id": contract_id}
            )

    if lead_id:
        if not resolved_client_id:
            lead_cid = (await db.execute(
                text("SELECT client_id FROM leads WHERE id = :lid"),
                {"lid": lead_id}
            )).first()
            if lead_cid and lead_cid[0]:
                resolved_client_id = lead_cid[0]
                await db.execute(
                    text("UPDATE contracts SET client_id = :cid WHERE id = :id AND client_id IS NULL"),
                    {"cid": resolved_client_id, "id": contract_id}
                )
        await db.execute(
            text("""
                UPDATE leads
                SET pipeline_stage = 'contract_signed',
                    stage_entered_at = NOW(),
                    contract_signed_at = COALESCE(contract_signed_at, :signed_at),
                    status = 'won',
                    estimated_value = CASE WHEN :c_price > 0 THEN :c_price ELSE estimated_value END,
                    updated_at = NOW()
                WHERE id = :lead_id
            """),
            {"lead_id": lead_id, "signed_at": now_ts, "c_price": c_price},
        )
        if contract.get("estimate_id"):
            await db.execute(
                text("UPDATE estimates SET status = 'accepted', accepted_at = COALESCE(accepted_at, NOW()), updated_at = NOW() WHERE id = :eid"),
                {"eid": contract["estimate_id"]},
            )
        else:
            await db.execute(
                text("""
                    UPDATE estimates
                    SET status = 'accepted', accepted_at = COALESCE(accepted_at, NOW()), updated_at = NOW()
                    WHERE id = (
                        SELECT id FROM estimates
                        WHERE lead_id = :lid AND status != 'rejected'
                        ORDER BY updated_at DESC, id DESC LIMIT 1
                    )
                """),
                {"lid": lead_id},
            )

        cnum = contract.get("contract_number") or f"RU-{contract_id}"
        await db.execute(
            text("""
                INSERT INTO activities (entity_type, entity_id, client_id, activity_type, title, description, performed_by, created_at)
                VALUES ('lead', :lid, :cid, 'contract_client_signed', 'Contract Signed: Awaiting Contractor Counter-Signature', :desc, 'Customer', NOW())
            """),
            {
                "lid": lead_id,
                "cid": resolved_client_id,
                "desc": f"Homeowner {effective_name} electronically signed & initialed contract {cnum} via digital signing wizard with CSLB statutory acknowledgments (BPC 7159). Moved to Contract Signed. IP: {client_ip}",
            },
        )

    if resolved_client_id:
        try:
            from app.services.sync import recalculate_client_stats
            await recalculate_client_stats(db, int(resolved_client_id))
        except Exception as ex:
            logger.warning(f"Failed to recalculate client stats on sign_public_contract: {ex}")

    await db.commit()

    try:
        from app.core.redis import invalidate_dashboard_cache
        await invalidate_dashboard_cache()
    except Exception:
        pass

    return {
        "success": True,
        "message": "Contract electronically signed by client. Awaiting contractor counter-signature.",
        "contract_number": contract.get("contract_number"),
        "signed_pdf_url": signed_pdf_url,
        "signed_at": formatted_date,
    }
