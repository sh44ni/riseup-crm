import json
import os
import secrets
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any

import orjson
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from pydantic import BaseModel, Field
from fastapi.responses import RedirectResponse
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.logger import get_logger
from app.core.permissions import (
    build_scope_filter,
    check_resource_access,
    get_permission_scope,
    has_permission,
    require_any_permission,
    require_permission,
)
from app.core.uow import UnitOfWork
from app.schemas.estimates import EstimateCreate, EstimateUpdate
from app.services.calculator import calculate_roof_estimate
from app.services.email_service import send_estimate_proposal_email
from app.services.pdf_generator import generate_estimate_proposal_pdf, save_estimate_pdf_file
from app.services.reminders import schedule_follow_up_reminder
from app.services.sync import (
    find_or_create_client,
    parse_address_components,
    recalculate_client_stats,
)
from app.shared.numbering import next_document_number
from app.utils.formatting import (
    format_city_name,
    format_person_name,
    format_street_address,
    format_zip_code,
)


class GenerateEstimatePdfPayload(BaseModel):
    proposalData: Any | None = None
    estimateId: int | None = None
    templateKey: str | None = None
    template_key: str | None = None

class SendEstimateEmailPayload(BaseModel):
    customerEmail: str = Field(..., min_length=1)
    customerName: str | None = "Valued Homeowner"
    estimateNumber: str | None = None
    estimateId: int | None = None
    templateKey: str | None = "multi_option_proposal"
    proposalData: Any | None = None
    subject: str | None = None
    message: str | None = None
    pdfUrl: str | None = None
    leadId: int | None = None
    clientId: int | None = None
    customerPhone: str | None = None

class CalculateUniversalPricingPayload(BaseModel):
    roofSquares: float | None = 25.0
    subcontractorLabor: float | None = 8500.0
    roofingMaterials: float | None = 7200.0
    disposalFees: float | None = 850.0
    permitFees: float | None = 650.0
    plywoodAllowance: float | None = 500.0
    otherCosts: float | None = 400.0
    salesCommission: float | None = 10.0
    commissionIsPct: bool | None = True
    marginPct: float | None = 30.0

class SendTwoOptionsEstimatePayload(BaseModel):
    customerEmail: str | None = None
    customerName: str | None = None
    leadId: int | None = None


router = APIRouter()


async def _require_legacy_mutation(db, estimate_id, user, permission="estimates:create"):
    from app.services.proposal_crm import is_studio_estimate

    row = (await db.execute(text("SELECT * FROM estimates WHERE id=:id"), {"id": estimate_id})).mappings().first()
    if row is None:
        raise HTTPException(404, "Estimate not found")
    await _assert_estimate_access(db, dict(row), user, permission)
    if is_studio_estimate(dict(row)):
        raise HTTPException(409, "Use Proposal Studio for this estimate; earlier revisions are retained")


def _require_legacy_payload(data, template_key=None):
    from app.services.estimate_document_formats import require_legacy_estimate_payload

    try:
        require_legacy_estimate_payload(data, template_key)
    except ValueError as error:
        raise HTTPException(422, str(error)) from None

@router.get("/estimates")
async def get_estimates(
    request: Request,
    status: str | None = None,
    lead_id: int | None = None,
    user: dict[str, Any] = Depends(require_permission("estimates:view")),
    db: AsyncSession = Depends(get_db)
):
    can_view_margins = has_permission(user, "estimates:view_margins")

    conditions: list[str] = []
    params: dict[str, Any] = {}

    scope = build_scope_filter(
        user=user,
        action="estimates.view",
        creator_col="COALESCE(estimates.created_by, (SELECT created_by_user_id FROM leads WHERE leads.id = estimates.lead_id))",
        assigned_col="(SELECT assigned_to_user_id FROM leads WHERE leads.id = estimates.lead_id)",
        param_prefix="scope_"
    )

    if not scope["allowed"]:
        raise HTTPException(status_code=403, detail="Forbidden: Insufficient permissions to view estimates")

    if scope["clause"] != "1=1":
        conditions.append(scope["clause"])
        params.update(scope["params"])

    if status == "archived":
        conditions.append("is_archived = true")
    else:
        conditions.append("is_archived = false")
        if status and status != "all":
            params["status"] = status
            conditions.append("status = :status")

    if lead_id:
        params["lead_id"] = lead_id
        conditions.append("lead_id = :lead_id")

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    estimates_query = text(f"SELECT * FROM estimates {where_clause} ORDER BY created_at DESC")
    stats_query = text(f"""
        SELECT 
            COUNT(*) as total_count,
            COALESCE(SUM(total), 0) as pipeline_value,
            COUNT(CASE WHEN status = 'accepted' THEN 1 END) as accepted_count,
            COALESCE(SUM(CASE WHEN status = 'accepted' THEN total ELSE 0 END), 0) as accepted_value,
            COUNT(CASE WHEN status = 'draft' THEN 1 END) as draft_count,
            COUNT(CASE WHEN status = 'sent' THEN 1 END) as sent_count
        FROM estimates
        {where_clause}
    """)

    res = await db.execute(estimates_query, params)
    estimates_rows = [dict(r._mapping) for r in res.fetchall()]

    stats_res = await db.execute(stats_query, params)
    s_row = stats_res.first()

    archived_res = await db.execute(text("SELECT COUNT(*) FROM estimates WHERE is_archived = true"))
    archived_count = int(archived_res.scalar() or 0)

    summary = {
        "totalCount": int(s_row.total_count or 0) if s_row else 0,
        "pipelineValue": float(s_row.pipeline_value or 0) if s_row else 0.0,
        "acceptedCount": int(s_row.accepted_count or 0) if s_row else 0,
        "acceptedValue": float(s_row.accepted_value or 0) if s_row else 0.0,
        "draftCount": int(s_row.draft_count or 0) if s_row else 0,
        "sentCount": int(s_row.sent_count or 0) if s_row else 0,
        "archivedCount": archived_count,
    }

    sanitized = []
    for e in estimates_rows:
        e_dict = dict(e)
        if not can_view_margins:
            e_dict.pop("material_cost", None)
            e_dict.pop("labor_cost", None)
            e_dict.pop("margin_pct", None)
        sanitized.append(e_dict)

    return {"estimates": sanitized, "summary": summary}

@router.post("/estimates")
async def create_estimate(
    payload: EstimateCreate,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db)
):
    _require_legacy_payload(payload.proposal_data, payload.template_key)
    customer_name = format_person_name(payload.customer_name)
    if not customer_name:
        raise HTTPException(status_code=400, detail="Customer name is required")

    lead_id = payload.lead_id
    client_id = payload.client_id
    service_type = payload.service_type or "Residential Roofing"
    roof_squares = float(payload.roof_squares or 25)
    roof_pitch = payload.roof_pitch or "4:12"
    stories = int(payload.stories or 1)
    tearoff_layers = int(payload.tearoff_layers or 1)
    material_id = payload.material_id or "oc_duration"
    addons = payload.addons or []
    margin_pct = float(payload.margin_pct if payload.margin_pct is not None else 30)
    financing_months = int(payload.financing_months or 60)
    valid_days = int(payload.valid_days or 30)
    notes = payload.notes
    template_key = payload.template_key or "multi_option_proposal"
    proposal_data = payload.proposal_data
    pdf_url = payload.pdf_url

    customer_phone = payload.customer_phone
    customer_email = payload.customer_email
    parsed_addr = parse_address_components(payload.customer_address, payload.customer_city, payload.customer_zip)
    customer_address = parsed_addr["address"]
    customer_city = parsed_addr["city"]
    customer_zip = parsed_addr["zip"]

    calc = calculate_roof_estimate(
        roof_squares=roof_squares,
        pitch=roof_pitch,
        stories=stories,
        tearoff_layers=tearoff_layers,
        material_id=material_id,
        addons=addons,
        margin_pct=margin_pct,
        financing_months=financing_months,
    )

    custom_total = payload.total
    final_total = float(custom_total) if custom_total is not None else calc["total_price"]

    final_client_id = client_id
    if not final_client_id and lead_id:
        l_res = await db.execute(text("SELECT client_id FROM leads WHERE id = :id"), {"id": lead_id})
        l_row = l_res.first()
        if l_row and l_row[0]:
            final_client_id = int(l_row[0])

    if not final_client_id and (customer_phone or customer_email):
        final_client_id = await find_or_create_client(
            db=db,
            full_name=customer_name,
            phone=customer_phone,
            email=customer_email,
            address=customer_address,
            city=customer_city,
            zip=customer_zip,
            leadSource="estimate_generator",
        )

    estimate_created_by = user["id"]
    estimate_role_snapshot = ", ".join([r["name"] for r in user.get("roles", [])]) if user.get("roles") else user.get("role", "Staff")

    if lead_id:
        try:
            lead_attr = await db.execute(
                text("SELECT created_by, created_by_user_id, created_by_role_snapshot FROM leads WHERE id = :id"),
                {"id": lead_id}
            )
            l_row = lead_attr.first()
            if l_row:
                if l_row.created_by or l_row.created_by_user_id:
                    estimate_created_by = int(l_row.created_by or l_row.created_by_user_id)
                if l_row.created_by_role_snapshot:
                    estimate_role_snapshot = l_row.created_by_role_snapshot
        except Exception:
            pass

    estimate_number = await next_document_number(UnitOfWork(db), "estimate")

    valid_until = (datetime.now(UTC) + timedelta(days=valid_days)).date()
    access_token = secrets.token_hex(16)

    insert_stmt = text("""
        INSERT INTO estimates (
            lead_id, client_id, estimate_number, status, customer_name, customer_phone, customer_email,
            customer_address, customer_city, customer_zip, service_type,
            roof_squares, roof_pitch, stories, tearoff_layers, material_type,
            material_cost, labor_cost, addons, subtotal, margin_pct, total,
            financing_months, monthly_payment, valid_until, notes, access_token,
            created_by, created_by_role_snapshot,
            template_key, proposal_data, pdf_url
        ) VALUES (
            :lead_id, :client_id, :est_num, 'draft', :c_name, :c_phone, :c_email,
            :c_addr, :c_city, :c_zip, :svc_type,
            :squares, :pitch, :stories, :tearoff, :mat_name,
            :mat_cost, :labor_cost, CAST(:addons AS jsonb), :subtotal, :margin, :total,
            :fin_months, :mo_payment, :valid_until, :notes, :token,
            :creator, :role_snap,
            :template_key, CAST(:proposal_data AS jsonb), :pdf_url
        ) RETURNING *
    """)

    addons_json = orjson.dumps(calc["addons_detail"]).decode("utf-8")
    prop_data_json = orjson.dumps(proposal_data).decode("utf-8") if proposal_data else None

    res = await db.execute(insert_stmt, {
        "lead_id": lead_id,
        "client_id": final_client_id,
        "est_num": estimate_number,
        "c_name": customer_name,
        "c_phone": customer_phone,
        "c_email": customer_email,
        "c_addr": customer_address,
        "c_city": customer_city,
        "c_zip": customer_zip,
        "svc_type": service_type,
        "squares": calc["squares"],
        "pitch": roof_pitch,
        "stories": stories,
        "tearoff": tearoff_layers,
        "mat_name": calc["material"]["name"],
        "mat_cost": calc["material_subtotal"],
        "labor_cost": calc["labor_subtotal"] + calc["tearoff_subtotal"],
        "addons": addons_json,
        "subtotal": calc["cost_subtotal"],
        "margin": calc["margin_pct"],
        "total": final_total,
        "fin_months": financing_months,
        "mo_payment": calc["monthly_payment"],
        "valid_until": valid_until,
        "notes": notes,
        "token": access_token,
        "creator": estimate_created_by,
        "role_snap": estimate_role_snapshot,
        "template_key": template_key,
        "proposal_data": prop_data_json,
        "pdf_url": pdf_url,
    })
    new_estimate = dict(res.first()._mapping)

    is_sent = payload.status == "sent" or "Sent via" in (notes or "")
    if is_sent:
        await db.execute(
            text("UPDATE estimates SET status = 'sent', sent_at = NOW() WHERE id = :id"),
            {"id": new_estimate["id"]}
        )
        new_estimate["status"] = "sent"

    target_lead_id = lead_id
    if not target_lead_id and final_client_id:
        find_l = await db.execute(
            text("SELECT id FROM leads WHERE client_id = :cid ORDER BY created_at DESC LIMIT 1"),
            {"cid": final_client_id}
        )
        l_r = find_l.first()
        if l_r:
            target_lead_id = int(l_r[0])
    if not target_lead_id and (customer_email or customer_phone):
        find_l = await db.execute(
            text("SELECT id FROM leads WHERE email = :em OR (phone IS NOT NULL AND phone = :ph) ORDER BY created_at DESC LIMIT 1"),
            {"em": customer_email, "ph": customer_phone}
        )
        l_r = find_l.first()
        if l_r:
            target_lead_id = int(l_r[0])

    if target_lead_id:
        if is_sent:
            now_dt = datetime.now(UTC)
            first_due_at = now_dt + timedelta(hours=24)
            await db.execute(
                text("""
                    UPDATE leads 
                    SET pipeline_stage = 'estimate_sent',
                        status = 'estimate_sent',
                        proposal_sent_at = NOW(),
                        stage_entered_at = NOW(),
                        follow_up_at = :due_at,
                        estimated_value = GREATEST(COALESCE(estimated_value, 0), :total),
                        updated_at = NOW()
                    WHERE id = :lid
                """),
                {"lid": target_lead_id, "total": final_total, "due_at": first_due_at}
            )
            await schedule_follow_up_reminder(
                db=db,
                lead_id=target_lead_id,
                due_at=first_due_at,
                title=f"First Follow-Up: Estimate {estimate_number}",
                description=f"First follow-up reminder (24h after estimate sent). Proposal ({calc['squares']} sq, ${final_total:,.2f}) sent to customer.",
                client_id=final_client_id,
                created_by_user_id=user.get("id") if isinstance(user, dict) else getattr(user, "id", None)
            )
            await db.execute(
                text("""
                    INSERT INTO activities (entity_type, entity_id, activity_type, title, description, performed_by, client_id)
                    VALUES ('lead', :lid, 'proposal_sent', :title, :desc, :pby, :cid)
                """),
                {
                    "lid": target_lead_id,
                    "title": f"Estimate Sent: {estimate_number}",
                    "desc": f"Official proposal ({calc['squares']} sq, ${final_total:,.2f}) sent to customer. First follow-up scheduled for 24h.",
                    "pby": user.get("name") or "Staff",
                    "cid": final_client_id
                }
            )
        else:
            await db.execute(
                text("""
                    UPDATE leads 
                    SET status = CASE WHEN status IN ('new', 'contacted', 'inspected') THEN 'quoted' ELSE status END,
                        estimated_value = GREATEST(COALESCE(estimated_value, 0), :total),
                        updated_at = NOW()
                    WHERE id = :lid
                """),
                {"lid": target_lead_id, "total": final_total}
            )
            await db.execute(
                text("""
                    INSERT INTO activities (entity_type, entity_id, activity_type, title, description, performed_by, client_id)
                    VALUES ('lead', :lid, 'note', :title, :desc, :pby, :cid)
                """),
                {
                    "lid": target_lead_id,
                    "title": f"Estimate Created: {estimate_number}",
                    "desc": f"Total: ${calc['total_price']:,.2f} ({calc['squares']} sq, {calc['material']['name']})",
                    "pby": user.get("name") or "Staff",
                    "cid": final_client_id,
                }
            )

    if final_client_id:
        await db.execute(
            text("""
                INSERT INTO activities (entity_type, entity_id, activity_type, title, description, performed_by, client_id)
                VALUES ('client', :cid, 'quote_sent', :title, :desc, :pby, :cid)
            """),
            {
                "cid": final_client_id,
                "title": f"Estimate Created: {estimate_number}",
                "desc": f"Total: ${calc['total_price']:,.2f} ({calc['squares']} sq, {calc['material']['name']})",
                "pby": user.get("name") or "Staff",
            }
        )
        await recalculate_client_stats(db, final_client_id)

    await db.commit()
    return {"ok": True, "estimate": new_estimate, "estimate_number": estimate_number}

async def _assert_estimate_access(
    db: AsyncSession,
    est: dict[str, Any],
    user: Any,
    perm: str = "estimates:view",
) -> None:
    check_perm = "estimates:view" if get_permission_scope(user, "estimates:view") in ("own", "assigned") else perm
    if not check_resource_access(user, check_perm, creator_id=est.get("created_by")):
        lead_access = False
        if est.get("lead_id"):
            l_row = (
                await db.execute(
                    text("SELECT created_by_user_id, assigned_to_user_id FROM leads WHERE id = :lid"),
                    {"lid": est["lead_id"]},
                )
            ).first()
            if l_row and check_resource_access(user, "leads:view", creator_id=l_row[0], assigned_id=l_row[1]):
                lead_access = True
        if not lead_access:
            raise HTTPException(status_code=403, detail="Forbidden: You do not have access to this estimate")


@router.get("/estimates/{estimate_id}")
async def get_estimate(
    estimate_id: int,
    user: dict[str, Any] = Depends(require_permission("estimates:view")),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(text("SELECT * FROM estimates WHERE id = :id"), {"id": estimate_id})
    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")

    est = dict(row._mapping)
    await _assert_estimate_access(db, est, user, "estimates:view")

    if not has_permission(user, "estimates:view_margins"):
        est.pop("material_cost", None)
        est.pop("labor_cost", None)
        est.pop("margin_pct", None)

    return {"estimate": est}

@router.patch("/estimates/{estimate_id}")
async def update_estimate(
    estimate_id: int,
    payload: EstimateUpdate,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db)
):
    await _require_legacy_mutation(db, estimate_id, user)
    _require_legacy_payload(payload.proposal_data, payload.template_key)
    existing_res = await db.execute(
        text("SELECT id, created_by, lead_id FROM estimates WHERE id = :id"),
        {"id": estimate_id},
    )
    existing_row = existing_res.first()
    if not existing_row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    await _assert_estimate_access(db, dict(existing_row._mapping), user, "estimates:create")

    payload_dict = payload.model_dump(exclude_unset=True)
    allowed = [
        "status", "customer_name", "customer_phone", "customer_email",
        "customer_address", "customer_city", "customer_zip", "service_type",
        "roof_squares", "roof_pitch", "stories", "tearoff_layers", "material_type",
        "material_cost", "labor_cost", "addons", "subtotal", "margin_pct", "total",
        "financing_months", "monthly_payment", "valid_until", "notes", "sent_at",
        "template_key", "proposal_data", "pdf_url"
    ]

    updates = []
    params: dict[str, Any] = {"id": estimate_id}

    for f in allowed:
        if f in payload_dict:
            val = payload_dict[f]
            if f == "customer_name" and val:
                val = format_person_name(val)
            elif f == "customer_address" and val:
                val = format_street_address(val)
            elif f == "customer_city" and val:
                val = format_city_name(val)
            elif f == "customer_zip" and val:
                val = format_zip_code(val)
            elif f in ("addons", "proposal_data") and isinstance(val, (list, dict)):
                val = orjson.dumps(val).decode("utf-8")
            params[f] = val
            if f in ("addons", "proposal_data"):
                updates.append(f"{f} = CAST(:{f} AS jsonb)")
            else:
                updates.append(f"{f} = :{f}")

    if payload_dict.get("status") == "sent" and not payload_dict.get("sent_at"):
        updates.append("sent_at = NOW()")

    updates.append("updated_at = NOW()")

    stmt = text(f"UPDATE estimates SET {', '.join(updates)} WHERE id = :id RETURNING *")
    res = await db.execute(stmt, params)
    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")

    est = dict(row._mapping)

    # Sync lead estimated_value if total changed and estimate is linked to a lead
    if "total" in payload_dict and est.get("lead_id") and float(est.get("total") or 0) > 0:
        await db.execute(
            text("UPDATE leads SET estimated_value = GREATEST(COALESCE(estimated_value, 0), :total), updated_at = NOW() WHERE id = :lid"),
            {"total": float(est["total"]), "lid": int(est["lead_id"])},
        )

    # If estimate was sent, advance lead to estimate_sent (48h review window)
    if payload.status == "sent":
        target_lead_id = est.get("lead_id")
        if not target_lead_id and est.get("client_id"):
            find_l = await db.execute(text("SELECT id FROM leads WHERE client_id = :cid ORDER BY created_at DESC LIMIT 1"), {"cid": int(est["client_id"])})
            l_r = find_l.first()
            if l_r:
                target_lead_id = int(l_r[0])

        if target_lead_id:
            total_val = float(est.get("total") or 0)
            now_dt = datetime.now(UTC)
            first_due_at = now_dt + timedelta(hours=24)
            await db.execute(
                text("""
                    UPDATE leads
                    SET 
                        pipeline_stage = 'estimate_sent',
                        stage_entered_at = NOW(),
                        proposal_sent_at = NOW(),
                        status = 'estimate_sent',
                        follow_up_at = :due_at,
                        estimated_value = GREATEST(COALESCE(estimated_value, 0), :total),
                        updated_at = NOW()
                    WHERE id = :lid
                """),
                {"total": total_val, "lid": target_lead_id, "due_at": first_due_at}
            )
            await schedule_follow_up_reminder(
                db=db,
                lead_id=target_lead_id,
                due_at=first_due_at,
                title=f"First Follow-Up: Estimate {est.get('estimate_number')}",
                description=f"First follow-up reminder (24h after estimate marked as sent). Proposal total: ${total_val:,.2f}.",
                client_id=est.get("client_id"),
                created_by_user_id=user.get("id") if isinstance(user, dict) else getattr(user, "id", None)
            )
            await db.execute(
                text("""
                    INSERT INTO activities (entity_type, entity_id, activity_type, title, description, performed_by, client_id)
                    VALUES ('lead', :lid, 'proposal_sent', 'Proposal Sent to Homeowner', :desc, :pby, :cid)
                """),
                {
                    "lid": target_lead_id,
                    "desc": f"{user.get('name') or 'Staff'} marked official estimate {est.get('estimate_number')} (${total_val:,.2f}) as sent. First follow-up scheduled for 24h.",
                    "pby": user.get("name") or "Staff",
                    "cid": est.get("client_id")
                }
            )
        if est.get("client_id"):
            await recalculate_client_stats(db, int(est["client_id"]))

    await db.commit()
    return {"ok": True, "estimate": est}


@router.post("/estimates/{estimate_id}/convert")
async def convert_estimate_to_job(
    estimate_id: int,
    user: dict[str, Any] = Depends(require_any_permission(["jobs:change_stage", "estimates:create"])),
    db: AsyncSession = Depends(get_db)
):
    permission = "estimates:create" if has_permission(user, "estimates:create") else "jobs:change_stage"
    await _require_legacy_mutation(db, estimate_id, user, permission)
    res = await db.execute(text("SELECT * FROM estimates WHERE id = :id"), {"id": estimate_id})
    est_row = res.first()
    if not est_row:
        raise HTTPException(status_code=404, detail="Estimate not found")

    est = dict(est_row._mapping)

    # Check if already converted
    existing = await db.execute(text("SELECT id, job_number FROM jobs WHERE estimate_id = :id"), {"id": estimate_id})
    ex_row = existing.first()
    if ex_row:
        return {"ok": True, "alreadyConverted": True, "job": dict(ex_row._mapping)}

    client_id = est.get("client_id")
    if not client_id and est.get("lead_id"):
        l_res = await db.execute(text("SELECT client_id FROM leads WHERE id = :id"), {"id": est["lead_id"]})
        l_row = l_res.first()
        if l_row and l_row[0]:
            client_id = int(l_row[0])

    if not client_id and (est.get("customer_phone") or est.get("customer_email")):
        c_res = await find_or_create_client(
            db,
            {
                "full_name": est["customer_name"],
                "phone": est.get("customer_phone"),
                "email": est.get("customer_email"),
                "address": est.get("customer_address"),
                "city": est.get("customer_city"),
                "zip": est.get("customer_zip"),
                "lead_source": "estimate_conversion",
            },
        )
        client_id = int(getattr(c_res, "id", c_res))
        await db.execute(text("UPDATE estimates SET client_id = :cid WHERE id = :eid"), {"cid": client_id, "eid": estimate_id})

    job_created_by = est.get("created_by")
    job_role_snapshot = est.get("created_by_role_snapshot")

    if not job_created_by and est.get("lead_id"):
        l_res = await db.execute(
            text("SELECT created_by, created_by_user_id, created_by_role_snapshot FROM leads WHERE id = :id"),
            {"id": est["lead_id"]}
        )
        l_row = l_res.first()
        if l_row:
            job_created_by = l_row.created_by or l_row.created_by_user_id
            if l_row.created_by_role_snapshot:
                job_role_snapshot = l_row.created_by_role_snapshot

    if not job_created_by:
        job_created_by = user["id"]
        job_role_snapshot = ", ".join([r["name"] for r in user.get("roles", [])]) if user.get("roles") else user.get("role", "Staff")

    job_number = await next_document_number(UnitOfWork(db), "job")

    insert_job = text("""
        INSERT INTO jobs (
            lead_id, estimate_id, client_id, job_number, status, customer_name, customer_phone,
            customer_email, address, city, zip, service_type, contract_value, notes,
            created_by, created_by_role_snapshot
        ) VALUES (
            :lead_id, :est_id, :client_id, :job_num, 'permit_pending', :c_name, :c_phone,
            :c_email, :addr, :city, :zip, :svc_type, :val, :notes,
            :creator, :role_snap
        ) RETURNING *
    """)

    job_res = await db.execute(insert_job, {
        "lead_id": est.get("lead_id"),
        "est_id": est["id"],
        "client_id": client_id,
        "job_num": job_number,
        "c_name": est["customer_name"],
        "c_phone": est.get("customer_phone"),
        "c_email": est.get("customer_email"),
        "addr": est.get("customer_address"),
        "city": est.get("customer_city"),
        "zip": est.get("customer_zip"),
        "svc_type": est.get("service_type") or "Residential Roofing",
        "val": est.get("total") or 0,
        "notes": est.get("notes"),
        "creator": job_created_by,
        "role_snap": job_role_snapshot,
    })
    job = dict(job_res.first()._mapping)

    await db.execute(
        text("UPDATE estimates SET status = 'accepted', accepted_at = COALESCE(accepted_at, NOW()) WHERE id = :id"),
        {"id": estimate_id}
    )

    if est.get("lead_id"):
        lead_id = est["lead_id"]
        total_val = float(est.get("total") or 0)
        await db.execute(
            text("""
                UPDATE leads 
                SET status = 'won', 
                    pipeline_stage = 'active_jobs',
                    stage_entered_at = NOW(),
                    contract_signed_at = COALESCE(contract_signed_at, NOW()),
                    estimated_value = GREATEST(COALESCE(estimated_value, 0), :val),
                    updated_at = NOW()
                WHERE id = :lid
            """),
            {"val": total_val, "lid": lead_id}
        )
        await db.execute(
            text("""
                INSERT INTO activities (entity_type, entity_id, activity_type, title, description, performed_by, client_id)
                VALUES ('lead', :lid, 'status_change', :title, :desc, 'Admin', :cid)
            """),
            {
                "lid": lead_id,
                "title": f"Deal Won! Converted to {job_number}",
                "desc": f"Contract Value: ${total_val:,.2f} — Moved to Active Jobs",
                "cid": client_id,
            }
        )

    if client_id:
        await db.execute(
            text("""
                INSERT INTO activities (entity_type, entity_id, activity_type, title, description, performed_by, client_id)
                VALUES ('client', :cid, 'status_change', :title, :desc, 'Admin', :cid)
            """),
            {
                "cid": client_id,
                "title": f"Active Job Created: {job_number}",
                "desc": f"Contract Value: ${float(est.get('total') or 0):,.2f} from {est.get('estimate_number')}",
            }
        )
        await recalculate_client_stats(db, client_id)

    await db.commit()
    return {"ok": True, "job": job}

@router.post("/estimates/generate-pdf")
async def generate_estimate_pdf_endpoint(
    payload: GenerateEstimatePdfPayload,
    download: bool = False,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db)
):
    payload_dict = payload.model_dump(exclude_unset=True)
    proposal_data = payload_dict.get("proposalData") or payload_dict
    estimate_id = payload_dict.get("estimateId")
    if estimate_id:
        await _require_legacy_mutation(db, estimate_id, user)
    template_key = payload_dict.get("templateKey") or payload_dict.get("template_key") or (proposal_data.get("templateKey") if isinstance(proposal_data, dict) else None) or "multi_option_proposal"
    
    try:
        # Generate PDF via Playwright
        pdf_bytes = await generate_estimate_proposal_pdf(proposal_data, template_key=template_key)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception:
        error_id = uuid.uuid4().hex[:12]
        logger.exception("GENERATE_PDF_ERROR (request_id=%s)", error_id)
        raise HTTPException(status_code=500, detail=f"PDF generation failed (request id: {error_id})")
    
    # Save file
    est_num = proposal_data.get("estimateNumber") or (f"EST_{estimate_id}" if estimate_id else "DRAFT")
    saved_url = save_estimate_pdf_file(est_num, pdf_bytes)
    
    if estimate_id:
        try:
            prop_data_json = orjson.dumps(proposal_data).decode("utf-8") if proposal_data else None
            await db.execute(
                text("""
                    UPDATE estimates 
                    SET pdf_url = :pdf_url, 
                        template_key = COALESCE(:template_key, template_key),
                        proposal_data = COALESCE(:proposal_data, proposal_data),
                        notes = COALESCE(notes, '') || :note 
                    WHERE id = :id
                """),
                {
                    "id": estimate_id,
                    "pdf_url": saved_url,
                    "template_key": template_key,
                    "proposal_data": prop_data_json,
                    "note": f"\n[PDF Generated: {saved_url}]"
                }
            )
            await db.commit()
        except Exception:
            pass
            
    if download:
        filename = f"RiseUp_Proposal_{est_num}.pdf"
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )

    return {
        "ok": True,
        "pdfUrl": saved_url,
        "downloadUrl": saved_url,
        "filename": os.path.basename(saved_url),
        "sizeBytes": len(pdf_bytes)
    }

@router.get("/estimates/{estimate_id}/pdf")
async def get_estimate_pdf(
    estimate_id: int,
    user: dict[str, Any] = Depends(require_permission("estimates:view")),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(text("SELECT * FROM estimates WHERE id = :id"), {"id": estimate_id})
    est_row = res.first()
    if not est_row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    est = dict(est_row._mapping)
    await _assert_estimate_access(db, est, user, "estimates:view")
    template_key = est.get("template_key") or "multi_option_proposal"
    if template_key == "proposal_studio":
        link = await db.scalar(text("SELECT document_id FROM proposal_estimate_links WHERE estimate_id=:id"), {"id": estimate_id})
        if link is None:
            raise HTTPException(404, "Canonical proposal not found")
        revision = await db.scalar(text("""
            SELECT COALESCE(
                (SELECT revision FROM proposal_acceptances WHERE estimate_id=:id),
                (SELECT revision FROM proposal_publications WHERE estimate_id=:id AND token=:token),
                (SELECT revision FROM proposal_documents WHERE id=:document))
        """), {"id": estimate_id, "token": est.get("access_token"), "document": link})
        return RedirectResponse(
            f"/api/admin/proposal-studio/{link}/pdf?revision={revision}", status_code=307
        )
    
    proposal_data = {
        "proposal_date": est.get("created_at").strftime("%m/%d/%Y") if est.get("created_at") else datetime.now().strftime("%m/%d/%Y"),
        "customer_name": est.get("customer_name") or "Homeowner",
        "customer_phone": est.get("customer_phone") or "",
        "customer_email": est.get("customer_email") or "",
        "customer_address": est.get("customer_address") or "",
        "customer_city": est.get("customer_city") or "",
        "roof_squares": float(est.get("roof_squares") or 25),
        "roof_pitch": est.get("roof_pitch") or "4:12",
        "stories": f"{est.get('stories', 1)} Story",
        "option_a": {
            "title": "TILE ROOF LIFT & RELAY",
            "subtitle": "REUSE EXISTING TILES",
            "lock_in_price": float(est.get("total") or 26870),
            "standard_price": round(float(est.get("total") or 26870) * 1.17),
            "warranty": "10 YEAR WORKMANSHIP | 30 YEAR MANUFACTURER",
        },
        "option_b": {
            "title": "COMPLETE NEW TILE ROOF SYSTEM",
            "subtitle": "100% NEW TILE INSTALLATION",
            "lock_in_price": round(float(est.get("total") or 26870) * 1.2),
            "standard_price": round(float(est.get("total") or 26870) * 1.38),
            "warranty": "10 YEAR WORKMANSHIP | 30 YEAR MANUFACTURER",
        }
    }
    
    if est.get("proposal_data"):
        raw_pd = est["proposal_data"]
        if isinstance(raw_pd, str):
            try:
                raw_pd = orjson.loads(raw_pd)
            except Exception:
                raw_pd = {}
        if isinstance(raw_pd, dict) and raw_pd:
            proposal_data = raw_pd
    elif est.get("addons"):
        try:
            addons_val = est["addons"]
            if isinstance(addons_val, str):
                addons_val = orjson.loads(addons_val)
            if isinstance(addons_val, dict) and "option_a" in addons_val:
                proposal_data.update(addons_val)
        except Exception:
            pass

    pdf_bytes = await generate_estimate_proposal_pdf(proposal_data, template_key=template_key)
    est_num = est.get("estimate_number") or f"EST-{estimate_id}"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=RiseUp_Proposal_{est_num}.pdf"}
    )

@router.post("/estimates/calculate")
async def calculate_universal_pricing(
    payload: CalculateUniversalPricingPayload,
    user: dict[str, Any] = Depends(require_permission("estimates:view")),
):
    payload_dict = payload.model_dump(exclude_unset=True)
    squares = float(payload_dict.get("roofSquares", 25))
    labor = float(payload_dict.get("subcontractorLabor", 8500))
    materials = float(payload_dict.get("roofingMaterials", 7200))
    disposal = float(payload_dict.get("disposalFees", 850))
    permit = float(payload_dict.get("permitFees", 650))
    plywood = float(payload_dict.get("plywoodAllowance", 500))
    other = float(payload_dict.get("otherCosts", 400))
    
    commission_val = payload_dict.get("salesCommission", 10)
    commission_is_pct = payload_dict.get("commissionIsPct", True)
    
    true_job_cost = labor + materials + disposal + permit + plywood + other
    
    margins = [0.15, 0.20, 0.25, 0.30, 0.35, 0.50]
    tier_results = {}
    for m in margins:
        pct_label = f"{int(m*100)}%"
        base_sell = true_job_cost / (1.0 - m) if m < 1.0 else true_job_cost * 2
        comm_amount = (base_sell * (float(commission_val) / 100.0)) if commission_is_pct else float(commission_val)
        final_price = round(base_sell + comm_amount)
        gross_profit = round(final_price - true_job_cost)
        tier_results[pct_label] = {
            "sellingPrice": final_price,
            "grossProfit": gross_profit,
            "marginPct": round((gross_profit / final_price) * 100, 1) if final_price > 0 else 0,
            "commission": round(comm_amount)
        }
        
    chosen_margin = float(payload_dict.get("marginPct", 30)) / 100.0
    chosen_base = true_job_cost / (1.0 - chosen_margin) if chosen_margin < 1.0 else true_job_cost * 2
    chosen_comm = (chosen_base * (float(commission_val) / 100.0)) if commission_is_pct else float(commission_val)
    chosen_price = round(chosen_base + chosen_comm)
    chosen_profit = round(chosen_price - true_job_cost)

    return {
        "ok": True,
        "roofSquares": squares,
        "trueJobCost": round(true_job_cost, 2),
        "costBreakdown": {
            "labor": labor,
            "materials": materials,
            "disposal": disposal,
            "permit": permit,
            "plywood": plywood,
            "other": other,
        },
        "marginTiers": tier_results,
        "selected": {
            "marginPct": round(chosen_margin * 100, 1),
            "sellingPrice": chosen_price,
            "grossProfit": chosen_profit,
            "commission": round(chosen_comm, 2)
        }
    }


@router.post("/estimates/upload-photo")
async def upload_estimate_client_photo(
    file: UploadFile = File(...),
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
):
    """
    Upload a client's property/roof photo for use on the estimate proposal cover and overview.
    """
    from app.services.estimate_photo_assets import MAX_UPLOAD_BYTES, normalize_estimate_photo

    content = await file.read(MAX_UPLOAD_BYTES + 1)
    try:
        normalized = normalize_estimate_photo(content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    unique_name = f"client_roof_{uuid.uuid4().hex}.{normalized.extension}"

    from app.services.pdf_generator import STATIC_DIR
    upload_dir = os.path.join(STATIC_DIR, "uploads", "estimates", "client_photos")
    os.makedirs(upload_dir, exist_ok=True)

    file_path = os.path.join(upload_dir, unique_name)
    with open(file_path, "wb") as f:
        f.write(normalized.content)

    public_url = f"/static/uploads/estimates/client_photos/{unique_name}"
    return {
        "ok": True,
        "url": public_url,
        "filename": unique_name,
        "sizeBytes": len(normalized.content),
        "contentType": normalized.content_type,
        "width": normalized.width,
        "height": normalized.height,
        "sha256": normalized.sha256,
    }


@router.post("/estimates/send-email")
async def send_estimate_email(
    payload: SendEstimateEmailPayload,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db),
):
    """
    Generates official 2-page proposal PDF and transmits it attached via Resend email service.
    """
    payload_dict = payload.model_dump(exclude_unset=True)
    customer_email = payload_dict.get("customerEmail")
    if not customer_email:
        raise HTTPException(status_code=400, detail="Customer email address is required.")

    customer_name = payload_dict.get("customerName", "Valued Homeowner")
    estimate_number = payload_dict.get("estimateNumber", f"EST-{datetime.now().year}-{secrets.token_hex(2).upper()}")
    estimate_id = payload_dict.get("estimateId")
    if estimate_id:
        await _require_legacy_mutation(db, estimate_id, user)
    template_key = payload_dict.get("templateKey", "multi_option_proposal")
    proposal_data = payload_dict.get("proposalData")
    subject = payload_dict.get("subject")
    message = payload_dict.get("message")
    pdf_url = payload_dict.get("pdfUrl")

    # 1. Compile or load PDF
    pdf_bytes = None

    if proposal_data:
        try:
            pdf_bytes = await generate_estimate_proposal_pdf(proposal_data, template_key=template_key)
            pdf_url = save_estimate_pdf_file(estimate_number, pdf_bytes)
        except Exception:
            error_id = uuid.uuid4().hex[:12]
            logger.exception("PDF generation error while sending estimate (request_id=%s)", error_id)
            raise HTTPException(status_code=500, detail=f"PDF generation failed (request id: {error_id})")
    elif pdf_url:
        from app.services.pdf_generator import STATIC_UPLOADS_DIR
        clean_name = os.path.basename(pdf_url.strip())
        full_path = os.path.abspath(os.path.join(STATIC_UPLOADS_DIR, clean_name))
        if full_path.startswith(os.path.abspath(STATIC_UPLOADS_DIR)) and os.path.exists(full_path):
            with open(full_path, "rb") as f:
                pdf_bytes = f.read()
        else:
            raise HTTPException(status_code=400, detail="Invalid estimate PDF attachment location.")

    if not pdf_bytes:
        raise HTTPException(status_code=400, detail="Could not compile or locate estimate PDF.")

    # Helper to sync estimate & lead state on dispatch
    async def _mark_sent_and_advance_lead():
        # 1. Update estimates record
        if estimate_id:
            try:
                await db.execute(
                    text("""
                        UPDATE estimates
                        SET status = 'sent', sent_at = NOW(), pdf_url = COALESCE(:pdf_url, pdf_url), updated_at = NOW()
                        WHERE id = :id
                    """),
                    {"id": int(estimate_id), "pdf_url": pdf_url}
                )
            except Exception:
                pass

        # 2. Find target lead
        t_lead_id = payload_dict.get("leadId")
        t_client_id = payload_dict.get("clientId")
        est_amount = 0.0
        if estimate_id:
            est_row = (await db.execute(text("SELECT lead_id, client_id, total FROM estimates WHERE id = :id"), {"id": int(estimate_id)})).mappings().first()
            if est_row:
                if not t_lead_id:
                    t_lead_id = est_row.get("lead_id")
                if not t_client_id:
                    t_client_id = est_row.get("client_id")
                if est_row.get("total") is not None:
                    est_amount = float(est_row["total"] or 0)
        elif proposal_data:
            est_amount = float(proposal_data.get("grandTotal") or proposal_data.get("total") or 0.0)

        if not t_lead_id and t_client_id:
            find_l = await db.execute(text("SELECT id FROM leads WHERE client_id = :cid ORDER BY created_at DESC LIMIT 1"), {"cid": int(t_client_id)})
            l_r = find_l.first()
            if l_r:
                t_lead_id = int(l_r[0])

        if not t_lead_id and (customer_email or payload_dict.get("customerPhone")):
            find_l = await db.execute(
                text("SELECT id, client_id FROM leads WHERE email = :em OR (phone IS NOT NULL AND phone = :ph) ORDER BY created_at DESC LIMIT 1"),
                {"em": customer_email, "ph": payload_dict.get("customerPhone")}
            )
            l_r = find_l.first()
            if l_r:
                t_lead_id = int(l_r[0])
                if not t_client_id and l_r[1]:
                    t_client_id = int(l_r[1])

        author_name = user.get("name") if isinstance(user, dict) else (getattr(user, "name", None) or "Staff")
        author_id = user.get("id") if isinstance(user, dict) else getattr(user, "id", None)
        meta_dict = {
            "customer_name": customer_name,
            "amount": est_amount,
            "estimate_number": estimate_number
        }

        # 3. Advance lead to estimate_sent stage
        if t_lead_id:
            try:
                now_dt = datetime.now(UTC)
                first_due_at = now_dt + timedelta(hours=24)
                await db.execute(
                    text("""
                        UPDATE leads 
                        SET pipeline_stage = 'estimate_sent',
                            status = 'estimate_sent',
                            proposal_sent_at = NOW(),
                            stage_entered_at = NOW(),
                            follow_up_at = :due_at,
                            estimated_value = GREATEST(COALESCE(estimated_value, 0), :total),
                            updated_at = NOW()
                        WHERE id = :lid
                    """),
                    {"lid": t_lead_id, "due_at": first_due_at, "total": float(est_amount or 0)}
                )
                await schedule_follow_up_reminder(
                    db=db,
                    lead_id=t_lead_id,
                    due_at=first_due_at,
                    title=f"First Follow-Up: Estimate {estimate_number}",
                    description=f"First follow-up reminder (24h after estimate sent). Proposal dispatched to {customer_email}.",
                    client_id=t_client_id,
                    created_by_user_id=author_id
                )
                await db.execute(
                    text("""
                        INSERT INTO activities (entity_type, entity_id, activity_type, title, description, performed_by, user_id, user_name, metadata, client_id, created_at)
                        VALUES ('lead', :lid, 'estimate_sent', :title, :desc, :pby, :uid, :uname, CAST(:meta AS jsonb), :cid, NOW())
                    """),
                    {
                        "lid": t_lead_id,
                        "title": f"Estimate Sent: {estimate_number}",
                        "desc": f"Official proposal sent to {customer_email}. First follow-up scheduled for 24h.",
                        "pby": author_name,
                        "uid": author_id,
                        "uname": author_name,
                        "meta": json.dumps(meta_dict),
                        "cid": t_client_id
                    }
                )
            except Exception as ex:
                logger.error(f"Lead sync error: {ex}")

        # 4. Log client activity & recalculate stats
        if t_client_id:
            try:
                await db.execute(
                    text("""
                        INSERT INTO activities (entity_type, entity_id, activity_type, title, description, performed_by, user_id, user_name, metadata, client_id, created_at)
                        VALUES ('client', :cid, 'email', :title, :desc, :pby, :uid, :uname, CAST(:meta AS jsonb), :cid, NOW())
                    """),
                    {
                        "cid": int(t_client_id),
                        "title": f"Proposal Email Sent: {estimate_number}",
                        "desc": f"Official 2-page proposal dispatched to {customer_email}.",
                        "pby": author_name,
                        "uid": author_id,
                        "uname": author_name,
                        "meta": json.dumps(meta_dict)
                    }
                )
                await recalculate_client_stats(db, int(t_client_id))
            except Exception:
                pass

        await db.commit()
        try:
            from app.core.redis import invalidate_dashboard_cache
            await invalidate_dashboard_cache()
        except Exception:
            pass


    # 2. Transmit via Resend Email Service
    email_res = await send_estimate_proposal_email(
        to_email=customer_email,
        customer_name=customer_name,
        estimate_number=estimate_number,
        pdf_bytes=pdf_bytes,
        pdf_filename=f"RiseUp_Roofing_Proposal_{estimate_number}.pdf",
        subject=subject,
        custom_message=message,
    )

    if not email_res.get("success"):
        if email_res.get("missing_key"):
            await _mark_sent_and_advance_lead()
            return {
                "ok": True,
                "mock": True,
                "message": "Proposal PDF compiled successfully! Note: Add RESEND_API_KEY in Settings/env to enable live email delivery.",
                "emailId": f"sim_{secrets.token_hex(4)}",
                "pdfUrl": pdf_url,
                "sentAt": datetime.now(UTC).isoformat(),
                "recipient": customer_email,
            }
        raise HTTPException(
            status_code=502,
            detail=f"Resend email dispatch error: {email_res.get('error')}"
        )

    await _mark_sent_and_advance_lead()

    return {
        "ok": True,
        "message": f"Proposal successfully delivered to {customer_email}",
        "emailId": email_res.get("data", {}).get("id"),
        "pdfUrl": pdf_url,
        "sentAt": datetime.now(UTC).isoformat(),
        "recipient": customer_email,
    }


@router.post("/estimates/upload-and-send")
async def upload_and_send_estimate(
    file: UploadFile = File(...),
    customerEmail: str = Form(default=""),
    customerName: str = Form(default="Valued Homeowner"),
    customerPhone: str = Form(default=""),
    subject: str = Form(default=""),
    message: str = Form(default=""),
    leadId: Any | None = Form(default=None),
    clientId: Any | None = Form(default=None),
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db),
):
    """
    Accept a user-uploaded PDF file and send it directly to a client as a roofing estimate.
    No PDF generation required — the uploaded file is attached as-is.
    """
    # ── Validate file ──────────────────────────────────────────────────────────
    if not customerEmail or not customerEmail.strip():
        raise HTTPException(status_code=400, detail="Customer email address is required.")

    ext = (file.filename or "").rsplit(".", 1)[-1].lower()
    # Accept if extension is pdf; content_type may be application/octet-stream in some browsers
    content_type_ok = not file.content_type or "pdf" in file.content_type.lower() or file.content_type == "application/octet-stream"
    if ext != "pdf" or not content_type_ok:
        raise HTTPException(status_code=400, detail="Only PDF files are accepted for upload and send.")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")
    if len(content) > 50 * 1024 * 1024:  # 50 MB cap
        raise HTTPException(status_code=400, detail="PDF file exceeds the 50 MB size limit.")

    # ── Parse IDs safely ─────────────────────────────────────────────────────
    clean_lead_id: int | None = None
    if leadId is not None and str(leadId).strip():
        try:
            clean_lead_id = int(str(leadId).strip())
        except (ValueError, TypeError):
            clean_lead_id = None

    clean_client_id: int | None = None
    if clientId is not None and str(clientId).strip():
        try:
            clean_client_id = int(str(clientId).strip())
        except (ValueError, TypeError):
            clean_client_id = None

    customer_addr: str | None = None
    if clean_lead_id:
        try:
            l_row = (await db.execute(
                text("SELECT client_id, address, city, zip FROM leads WHERE id = :lid"),
                {"lid": clean_lead_id}
            )).mappings().first()
            if l_row:
                if clean_client_id is None:
                    clean_client_id = l_row.get("client_id")
                parts = [l_row.get("address"), l_row.get("city"), l_row.get("zip")]
                non_empty = [p for p in parts if p]
                if non_empty:
                    customer_addr = ", ".join(non_empty)
        except Exception as _lex:
            logger.warning(f"Could not load lead info: {_lex}")

    # ── Save uploaded PDF to static directory ────────────────────────────────
    from app.services.pdf_generator import STATIC_UPLOADS_DIR
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe_name = f"Uploaded_Proposal_{timestamp}_{uuid.uuid4().hex[:8]}.pdf"
    file_path = os.path.join(STATIC_UPLOADS_DIR, safe_name)
    os.makedirs(STATIC_UPLOADS_DIR, exist_ok=True)
    with open(file_path, "wb") as fp:
        fp.write(content)
    saved_url = f"/static/uploads/estimates/{safe_name}"

    # ── Generate an estimate number ──────────────────────────────────────────
    est_num = f"{await next_document_number(UnitOfWork(db), 'estimate')}-U"  # '-U' marks it as uploaded

    # ── Insert estimate record with all required non-null fields ─────────────
    author_id = user.get("id") if isinstance(user, dict) else getattr(user, "id", None)
    clean_email = customerEmail.strip().lower()
    access_token = secrets.token_urlsafe(32)

    logger.info(f"[upload-and-send] Inserting estimate record. email={clean_email!r} leadId={clean_lead_id!r}")
    try:
        ins_res = await db.execute(
            text("""
                INSERT INTO estimates (
                    estimate_number, status, customer_name, customer_email, customer_phone,
                    customer_address, service_type,
                    roof_squares, roof_pitch, stories, tearoff_layers,
                    material_type, material_cost, labor_cost, addons, subtotal, margin_pct, total,
                    pdf_url, template_key, lead_id, client_id, access_token, created_by,
                    proposal_data, created_at, updated_at, sent_at
                ) VALUES (
                    :est_num, 'sent', :name, :email, :phone,
                    :addr, 'Roofing',
                    0, '4:12', 1, 0,
                    'Uploaded Proposal', 0, 0, CAST('[]' AS jsonb), 0, 30.00, 0,
                    :pdf_url, 'uploaded', :lead_id, :client_id, :access_token, :created_by,
                    CAST('{}' AS jsonb), NOW(), NOW(), NOW()
                ) RETURNING id
            """),
            {
                "est_num": est_num,
                "name": customerName.strip() or "Valued Homeowner",
                "email": clean_email,
                "phone": customerPhone.strip() or None,
                "addr": customer_addr,
                "pdf_url": saved_url,
                "lead_id": clean_lead_id,
                "client_id": clean_client_id,
                "access_token": access_token,
                "created_by": author_id,
            }
        )
        new_id = ins_res.scalar()
        logger.info(f"[upload-and-send] INSERT OK, new_id={new_id}")
    except Exception as _ins_err:
        logger.error(f"[upload-and-send] INSERT FAILED: {_ins_err}", exc_info=True)
        raise

    # ── Determine if test email ──────────────────────────────────────────────
    is_test_email = any(
        clean_email.endswith(d)
        for d in ("@example.com", "@example.org", "@example.net", "@test.com", "@demo.com", "@dummy.com")
    ) or clean_email in ("client@example.com", "test@example.com")

    is_simulated = False
    logger.info(f"[upload-and-send] Sending email to {clean_email!r}, is_test={is_test_email}")
    if is_test_email:
        is_simulated = True
    else:
        final_subject = subject.strip() if subject.strip() else f"Your Roofing Estimate from Rise Up Roofing ({est_num})"
        try:
            email_res = await send_estimate_proposal_email(
                to_email=clean_email,
                customer_name=customerName.strip() or "Valued Homeowner",
                estimate_number=est_num,
                pdf_bytes=content,
                pdf_filename=f"RiseUp_Roofing_Proposal_{est_num}.pdf",
                subject=final_subject,
                custom_message=message.strip() if message.strip() else None,
            )
            logger.info(f"[upload-and-send] email_res={email_res}")
        except Exception as _em_err:
            logger.error(f"[upload-and-send] email send FAILED: {_em_err}", exc_info=True)
            raise HTTPException(status_code=502, detail=f"Email error: {_em_err}")
        if not email_res.get("success"):
            if email_res.get("missing_key"):
                is_simulated = True
            else:
                err = email_res.get("error")
                err_msg = err.get("message") if isinstance(err, dict) else str(err)
                raise HTTPException(status_code=502, detail=f"Email dispatch error: {err_msg}")

    # ── Advance lead stage if linked ─────────────────────────────────────────
    if clean_lead_id:
        try:
            author_name = (user.get("name") if isinstance(user, dict) else getattr(user, "name", None)) or "Staff"
            now_dt = datetime.now(UTC)
            first_due_at = now_dt + timedelta(hours=24)
            logger.info(f"[upload-and-send] Updating lead {clean_lead_id} stage")
            await db.execute(
                text("""
                    UPDATE leads
                    SET pipeline_stage = 'estimate_sent', status = 'estimate_sent',
                        proposal_sent_at = NOW(), stage_entered_at = NOW(),
                        follow_up_at = :due_at, updated_at = NOW()
                    WHERE id = :lid
                """),
                {"lid": clean_lead_id, "due_at": first_due_at}
            )
            logger.info("[upload-and-send] Lead updated, scheduling reminder")
            await schedule_follow_up_reminder(
                db=db, lead_id=clean_lead_id, due_at=first_due_at,
                title=f"First Follow-Up: Estimate {est_num}",
                description=f"Follow-up after uploaded proposal sent to {clean_email}.",
                client_id=clean_client_id, created_by_user_id=author_id
            )
            meta_dict = {"estimate_number": est_num, "customer_email": clean_email, "simulated": is_simulated, "source": "upload"}
            logger.info("[upload-and-send] Inserting activity log")
            await db.execute(
                text("""
                    INSERT INTO activities (entity_type, entity_id, activity_type, title, description,
                        performed_by, user_id, user_name, metadata, created_at)
                    VALUES ('lead', :lid, 'estimate_sent', :title, :desc, :pby, :uid, :uname, CAST(:meta AS jsonb), NOW())
                """),
                {
                    "lid": clean_lead_id, "title": f"Estimate Sent (Uploaded): {est_num}",
                    "desc": f"Uploaded proposal {'dispatched' if not is_simulated else 'simulated'} to {clean_email}.",
                    "pby": author_name, "uid": author_id, "uname": author_name,
                    "meta": orjson.dumps(meta_dict).decode("utf-8")
                }
            )
            logger.info("[upload-and-send] Lead sync complete")
        except Exception as ex:
            logger.error(f"[upload-and-send] Lead sync error: {ex}", exc_info=True)

    logger.info("[upload-and-send] Committing transaction")
    await db.commit()

    msg = (
        f"Proposal marked as sent! (Simulated delivery for test address '{clean_email}'. Use a real email for live delivery.)"
        if is_simulated else
        f"Proposal PDF successfully delivered to {clean_email}"
    )
    return {
        "ok": True,
        "estimateId": new_id,
        "estimateNumber": est_num,
        "pdfUrl": saved_url,
        "simulated": is_simulated,
        "message": msg,
    }




from app.services.estimate_caps import validate_estimate_data

logger = get_logger(__name__)

@router.get("/estimates/draft-by-lead/{lead_id}")
async def get_draft_estimate_by_lead(
    lead_id: int,
    user: dict[str, Any] = Depends(require_permission("estimates:view")),
    db: AsyncSession = Depends(get_db)
):
    """
    Return the single active unarchived draft estimate for a lead, if one exists.
    """
    res = await db.execute(
        text("""
            SELECT * FROM estimates
            WHERE lead_id = :lead_id AND status = 'draft' AND is_archived = false
              AND template_key = 'two_options_estimate'
            ORDER BY updated_at DESC
            LIMIT 1
        """),
        {"lead_id": lead_id}
    )
    row = res.first()
    if not row:
        return {"exists": False, "estimate": None}

    est = dict(row._mapping)
    await _assert_estimate_access(db, est, user, "estimates:view")
    for k, v in est.items():
        if isinstance(v, (datetime, date)):
            est[k] = v.isoformat()
    return {"exists": True, "estimate": est}

@router.patch("/estimates/{estimate_id}/archive")
async def archive_estimate(
    estimate_id: int,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(text("SELECT id, created_by, lead_id FROM estimates WHERE id = :id"), {"id": estimate_id})
    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    await _assert_estimate_access(db, dict(row._mapping), user, "estimates:create")

    await db.execute(text("UPDATE estimates SET is_archived = true, updated_at = NOW() WHERE id = :id"), {"id": estimate_id})
    await db.commit()
    return {"ok": True, "estimate_id": estimate_id, "is_archived": True}

@router.patch("/estimates/{estimate_id}/unarchive")
async def unarchive_estimate(
    estimate_id: int,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(text("SELECT id, created_by, lead_id FROM estimates WHERE id = :id"), {"id": estimate_id})
    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    await _assert_estimate_access(db, dict(row._mapping), user, "estimates:create")

    await db.execute(text("UPDATE estimates SET is_archived = false, updated_at = NOW() WHERE id = :id"), {"id": estimate_id})
    await db.commit()
    return {"ok": True, "estimate_id": estimate_id, "is_archived": False}

@router.delete("/estimates/{estimate_id}")
async def delete_estimate(
    estimate_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db)
):
    await _require_legacy_mutation(db, estimate_id, user)
    """
    Delete an estimate draft. Only draft estimates can be hard-deleted.
    Sent or accepted estimates must be archived instead.
    """
    res = await db.execute(
        text("SELECT id, estimate_number, status, lead_id, created_by FROM estimates WHERE id = :id"),
        {"id": estimate_id}
    )
    est = res.mappings().first()
    if not est:
        raise HTTPException(status_code=404, detail=f"Estimate {estimate_id} not found")
    await _assert_estimate_access(db, dict(est), user, "estimates:create")

    if est["status"] != "draft":
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete estimate in '{est['status']}' status. Sent or accepted estimates should be archived instead.",
        )

    await db.execute(text("DELETE FROM estimates WHERE id = :id"), {"id": estimate_id})
    await db.commit()

    return {"ok": True, "deleted_id": estimate_id}

@router.post("/estimates/two-options")
async def create_two_options_estimate(
    request: Request,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db)
):
    payload = await request.json()
    proposal_data = payload if isinstance(payload, dict) else {}

    # Extract client info from proposal data or use defaults
    client = proposal_data.get("client", {})
    raw_name = client.get("name")
    customer_name = format_person_name(raw_name) if raw_name else "Draft"
    customer_phone = client.get("phone") or ""
    customer_email = client.get("email") or ""
    raw_addr = client.get("property") or client.get("address")
    parsed_addr = parse_address_components(raw_addr)
    customer_address = parsed_addr["address"] or raw_addr or ""
    lead_id = client.get("leadId")
    parsed_lead_id = int(lead_id) if lead_id and str(lead_id).isdigit() else None
    raw_client_id = client.get("clientId")
    resolved_client_id = int(raw_client_id) if raw_client_id and str(raw_client_id).isdigit() else None

    if not resolved_client_id and parsed_lead_id:
        l_row = (await db.execute(text("SELECT client_id FROM leads WHERE id = :lid"), {"lid": parsed_lead_id})).first()
        if l_row and l_row[0]:
            resolved_client_id = int(l_row[0])

    if not resolved_client_id and (customer_phone or customer_email) and customer_name != "Draft":
        try:
            c_res = await find_or_create_client(
                db,
                {
                    "full_name": customer_name,
                    "phone": customer_phone,
                    "email": customer_email,
                    "address": customer_address,
                    "city": parsed_addr.get("city") if isinstance(parsed_addr, dict) else None,
                    "zip": parsed_addr.get("zip") if isinstance(parsed_addr, dict) else None,
                    "lead_source": "two_options_estimate",
                },
            )
            resolved_client_id = int(getattr(c_res, "id", c_res))
        except Exception:
            resolved_client_id = None

    pricing = proposal_data.get("pricing", {})
    total_val = 0.0
    if pricing.get("total") is not None:
        try:
            total_val = float(pricing.get("total"))
        except Exception:
            pass
    elif proposal_data.get("plans") and len(proposal_data["plans"]) > 0:
        try:
            total_val = float(proposal_data["plans"][0].get("price") or 0)
        except Exception:
            pass

    # 1-Draft-Per-Lead Enforcement: Check if an active unarchived draft already exists for this lead
    if parsed_lead_id:
        existing_res = await db.execute(
            text("""
                SELECT * FROM estimates
                WHERE lead_id = :lead_id AND status = 'draft' AND is_archived = false
                  AND template_key = 'two_options_estimate'
                ORDER BY updated_at DESC
                LIMIT 1
            """),
            {"lead_id": parsed_lead_id}
        )
        existing_est = existing_res.mappings().first()
        if existing_est:
            # Reuse & update existing draft instead of creating a duplicate
            await db.execute(
                text("""
                    UPDATE estimates
                    SET client_id = COALESCE(:cid, client_id),
                        customer_name = :c_name,
                        customer_phone = :c_phone,
                        customer_email = :c_email,
                        customer_address = :c_addr,
                        total = :total,
                        proposal_data = CAST(:proposal_data AS jsonb),
                        updated_at = NOW()
                    WHERE id = :id
                """),
                {
                    "id": existing_est["id"],
                    "cid": resolved_client_id,
                    "c_name": customer_name,
                    "c_phone": customer_phone,
                    "c_email": customer_email,
                    "c_addr": customer_address,
                    "total": total_val,
                    "proposal_data": orjson.dumps(proposal_data).decode("utf-8"),
                }
            )
            if total_val > 0:
                await db.execute(
                    text("UPDATE leads SET estimated_value = GREATEST(COALESCE(estimated_value, 0), :total), updated_at = NOW() WHERE id = :lid"),
                    {"total": total_val, "lid": parsed_lead_id},
                )
            if resolved_client_id or existing_est.get("client_id"):
                await recalculate_client_stats(db, int(resolved_client_id or existing_est["client_id"]))
            await db.commit()
            updated_res = await db.execute(text("SELECT * FROM estimates WHERE id = :id"), {"id": existing_est["id"]})
            return {"ok": True, "estimate": dict(updated_res.first()._mapping)}

    estimate_number = await next_document_number(UnitOfWork(db), "estimate")

    access_token = secrets.token_hex(16)
    valid_until = (datetime.now(UTC).replace(tzinfo=None) + timedelta(days=30)).date()

    insert_stmt = text("""
        INSERT INTO estimates (
            lead_id, client_id, estimate_number, status, template_key,
            customer_name, customer_phone, customer_email, customer_address,
            service_type,
            roof_squares, roof_pitch, stories, tearoff_layers, material_type,
            material_cost, labor_cost, addons, subtotal, margin_pct, total,
            valid_until,
            proposal_data, access_token, created_by
        ) VALUES (
            :lead_id, :client_id, :est_num, 'draft', 'two_options_estimate',
            :c_name, :c_phone, :c_email, :c_addr,
            'Roofing',
            0, '4:12', 1, 0, 'N/A',
            0, 0, CAST('[]' AS jsonb), 0, 0, :total,
            :valid_until,
            CAST(:proposal_data AS jsonb), :token, :creator
        ) RETURNING *
    """)

    res = await db.execute(insert_stmt, {
        "lead_id": parsed_lead_id,
        "client_id": resolved_client_id,
        "est_num": estimate_number,
        "c_name": customer_name,
        "c_phone": customer_phone,
        "c_email": customer_email,
        "c_addr": customer_address,
        "total": total_val,
        "valid_until": valid_until,
        "proposal_data": orjson.dumps(proposal_data).decode("utf-8"),
        "token": access_token,
        "creator": user.get("id"),
    })
    new_estimate = dict(res.first()._mapping)

    if parsed_lead_id and total_val > 0:
        await db.execute(
            text("UPDATE leads SET estimated_value = GREATEST(COALESCE(estimated_value, 0), :total), updated_at = NOW() WHERE id = :lid"),
            {"total": total_val, "lid": parsed_lead_id},
        )
    if resolved_client_id:
        await recalculate_client_stats(db, int(resolved_client_id))

    await db.execute(
        text("""
            INSERT INTO activities (entity_type, entity_id, client_id, activity_type, title, description, performed_by)
            VALUES ('estimate', :eid, :cid, 'note', :title, :desc, :pby)
        """),
        {
            "eid": new_estimate["id"],
            "cid": resolved_client_id,
            "title": f"Estimate Created: {estimate_number}",
            "desc": "Created new Two Options Estimate.",
            "pby": user.get("name") or "Staff",
        }
    )

    await db.commit()
    return {"ok": True, "estimate": new_estimate}

@router.patch("/estimates/{estimate_id}/two-options")
async def autosave_two_options_estimate(
    estimate_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db)
):
    existing = (await db.execute(text("SELECT * FROM estimates WHERE id = :id"), {"id": estimate_id})).mappings().first()
    if not existing:
        raise HTTPException(status_code=404, detail="Estimate not found")
    await _assert_estimate_access(db, dict(existing), user, "estimates:create")
    if existing.get("template_key") != "two_options_estimate":
        raise HTTPException(status_code=409, detail="Use the editor for this estimate template")
    payload = await request.json()
    errors = validate_estimate_data(payload)

    # Extract syncable columns from payload
    client = payload.get("client", {}) if isinstance(payload, dict) else {}
    pricing = payload.get("pricing", {}) if isinstance(payload, dict) else {}
    lead_id = client.get("leadId")
    parsed_lead_id = int(lead_id) if lead_id and str(lead_id).isdigit() else None
    raw_client_id = client.get("clientId")
    resolved_client_id = int(raw_client_id) if raw_client_id and str(raw_client_id).isdigit() else None
    raw_name = client.get("name")
    customer_name = format_person_name(raw_name) if raw_name else None
    customer_phone = client.get("phone")
    customer_email = client.get("email")
    raw_addr = client.get("property") or client.get("address")
    parsed_addr = parse_address_components(raw_addr) if raw_addr else None
    customer_address = (parsed_addr["address"] if parsed_addr else None) or raw_addr

    if not resolved_client_id and parsed_lead_id:
        l_row = (await db.execute(text("SELECT client_id FROM leads WHERE id = :lid"), {"lid": parsed_lead_id})).first()
        if l_row and l_row[0]:
            resolved_client_id = int(l_row[0])

    total_val = None
    if pricing.get("total") is not None:
        try:
            total_val = float(pricing.get("total"))
        except Exception:
            pass
    elif payload.get("plans") and len(payload["plans"]) > 0:
        try:
            total_val = float(payload["plans"][0].get("price") or 0)
        except Exception:
            pass

    updates = ["proposal_data = CAST(:proposal_data AS jsonb)", "pdf_url = NULL", "updated_at = NOW()"]
    params = {"id": estimate_id, "proposal_data": orjson.dumps(payload).decode("utf-8")}

    if parsed_lead_id is not None:
        updates.append("lead_id = :lead_id")
        params["lead_id"] = parsed_lead_id
    if resolved_client_id is not None:
        updates.append("client_id = COALESCE(:client_id, client_id)")
        params["client_id"] = resolved_client_id
    if customer_name:
        updates.append("customer_name = :c_name")
        params["c_name"] = customer_name
    if customer_phone is not None:
        updates.append("customer_phone = :c_phone")
        params["c_phone"] = customer_phone
    if customer_email is not None:
        updates.append("customer_email = :c_email")
        params["c_email"] = customer_email
    if customer_address is not None:
        updates.append("customer_address = :c_addr")
        params["c_addr"] = customer_address
    if total_val is not None:
        updates.append("total = :total")
        params["total"] = total_val

    stmt = text(f"UPDATE estimates SET {', '.join(updates)} WHERE id = :id RETURNING *")
    res = await db.execute(stmt, params)

    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")

    updated_est = dict(row._mapping)
    eff_lid = parsed_lead_id or updated_est.get("lead_id")
    eff_cid = resolved_client_id or updated_est.get("client_id")
    if not eff_cid and eff_lid:
        l_row = (await db.execute(text("SELECT client_id FROM leads WHERE id = :lid"), {"lid": int(eff_lid)})).first()
        if l_row and l_row[0]:
            eff_cid = int(l_row[0])
            await db.execute(text("UPDATE estimates SET client_id = :cid WHERE id = :id"), {"cid": eff_cid, "id": estimate_id})

    if eff_lid and total_val is not None and total_val > 0:
        await db.execute(
            text("UPDATE leads SET estimated_value = GREATEST(COALESCE(estimated_value, 0), :total), updated_at = NOW() WHERE id = :lid"),
            {"total": float(total_val), "lid": int(eff_lid)},
        )
    if eff_cid:
        await recalculate_client_stats(db, int(eff_cid))

    await db.commit()
    return {"ok": True, "errors": errors}

@router.get("/estimates/{estimate_id}/render-html")
async def render_html_preview(
    estimate_id: int,
    page: int | None = Query(None),
    user: dict[str, Any] = Depends(require_permission("estimates:view")),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(text("SELECT * FROM estimates WHERE id = :id"), {"id": estimate_id})
    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    est = dict(row._mapping)
    
    from app.services.estimate_rendering import company_settings, render_saved_estimate_html

    await _assert_estimate_access(db, est, user, "estimates:view")
    try:
        html = await render_saved_estimate_html(
            est, await company_settings(db), page, for_preview=True
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return Response(content=html, media_type='text/html')

@router.post("/estimates/{estimate_id}/render-pdf")
async def generate_two_options_pdf(
    estimate_id: int,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(text("SELECT * FROM estimates WHERE id = :id"), {"id": estimate_id})
    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    est = dict(row._mapping)
    
    from app.services.estimate_rendering import company_settings, generate_saved_estimate_pdf

    await _assert_estimate_access(db, est, user, "estimates:create")
    try:
        pdf_bytes = await generate_saved_estimate_pdf(est, await company_settings(db))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    est_num = est.get("estimate_number") or f"EST_{estimate_id}"
    saved_url = save_estimate_pdf_file(est_num, pdf_bytes)
    
    await db.execute(
        text("UPDATE estimates SET pdf_url = :pdf_url, updated_at = NOW() WHERE id = :id"),
        {"id": estimate_id, "pdf_url": saved_url}
    )
    await db.commit()
    
    return {"ok": True, "pdfUrl": saved_url, "url": saved_url, "sizeBytes": len(pdf_bytes)}

@router.post("/estimates/{estimate_id}/send-estimate")
async def send_two_options_estimate(
    estimate_id: int,
    payload: SendTwoOptionsEstimatePayload | None = None,
    user: dict[str, Any] = Depends(require_permission("estimates:create")),
    db: AsyncSession = Depends(get_db)
):
    payload_dict = payload.model_dump(exclude_unset=True) if payload else {}

    res = await db.execute(text("SELECT * FROM estimates WHERE id = :id"), {"id": estimate_id})
    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail="Estimate not found")
    est = dict(row._mapping)
    
    prop_data = est.get("proposal_data") or {}
    if isinstance(prop_data, str):
        try:
            prop_data = orjson.loads(prop_data)
        except Exception:
            prop_data = {}

    from app.services.estimate_rendering import company_settings, generate_saved_estimate_pdf

    await _assert_estimate_access(db, est, user, "estimates:create")
    # Re-render the current saved data; a previously generated PDF may predate recent edits.
    try:
        pdf_bytes = await generate_saved_estimate_pdf(est, await company_settings(db))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    est_num = est.get("estimate_number") or f"EST_{estimate_id}"
    pdf_url = save_estimate_pdf_file(est_num, pdf_bytes)
    await db.execute(
        text("UPDATE estimates SET pdf_url = :url WHERE id = :id"),
        {"id": estimate_id, "url": pdf_url},
    )

    # Send via Resend / email service
    from app.services.email_service import send_estimate_proposal_email
    customer_email = (
        payload_dict.get("customerEmail") 
        or est.get("customer_email") 
        or (prop_data.get("client", {}).get("email") if isinstance(prop_data, dict) else None)
    )
    if not customer_email or not str(customer_email).strip():
        raise HTTPException(
            status_code=400,
            detail="Customer email address is required to send estimate proposal. Please provide an email address."
        )
        
    est_num = est.get("estimate_number") or f"EST-{estimate_id}"
    customer_name = (
        payload_dict.get("customerName") 
        or est.get("customer_name") 
        or (prop_data.get("client", {}).get("name") if isinstance(prop_data, dict) else None)
        or "Valued Homeowner"
    )
    
    clean_email = str(customer_email).strip().lower()
    is_test_email = any(
        clean_email.endswith(d) 
        for d in ("@example.com", "@example.org", "@example.net", "@test.com", "@demo.com", "@dummy.com")
    ) or clean_email in ("client@example.com", "test@example.com", "jane.doe@example.com", "john.doe@example.com")

    is_simulated = False
    if is_test_email:
        is_simulated = True
    else:
        email_res = await send_estimate_proposal_email(
            to_email=customer_email,
            customer_name=customer_name,
            estimate_number=est_num,
            pdf_bytes=pdf_bytes,
            pdf_filename=f"RiseUp_Roofing_Proposal_{est_num}.pdf",
            subject=f"Your Proposal from Rise Up Roofing: {est_num}",
            custom_message="Please find your official proposal attached.",
        )
        
        if not email_res.get("success"):
            if email_res.get("missing_key"):
                is_simulated = True
            else:
                err = email_res.get("error")
                err_msg = err.get("message") if isinstance(err, dict) else str(err)
                if "example.com" in err_msg or "testing email address" in err_msg.lower():
                    is_simulated = True
                else:
                    raise HTTPException(status_code=502, detail=f"Email dispatch error: {err_msg}")

    # Mark as sent and log
    # Add snapshot data to proposal_data for immutability
    if isinstance(prop_data, dict):
        prop_data["data_snapshot"] = True

    await db.execute(
        text("""
            UPDATE estimates
            SET status = 'sent', sent_at = NOW(), updated_at = NOW(), proposal_data = CAST(:pd AS jsonb)
            WHERE id = :id
        """),
        {"id": estimate_id, "pd": orjson.dumps(prop_data).decode("utf-8")}
    )
    
    t_lead_id = est.get("lead_id") or payload_dict.get("leadId") or (prop_data.get("client", {}).get("leadId") if isinstance(prop_data, dict) else None)
    resolved_client_id = est.get("client_id")
    if t_lead_id:
        try:
            lid_int = int(t_lead_id)
            if not resolved_client_id:
                lead_cid_res = await db.execute(text("SELECT client_id FROM leads WHERE id = :lid"), {"lid": lid_int})
                lead_cid_row = lead_cid_res.first()
                if lead_cid_row and lead_cid_row[0]:
                    resolved_client_id = lead_cid_row[0]
            est_total = float(est.get("total") or est.get("total_amount") or 0)
            now_dt = datetime.now(UTC)
            first_due_at = now_dt + timedelta(hours=24)
            await db.execute(
                text("""
                    UPDATE leads 
                    SET pipeline_stage = 'estimate_sent',
                        status = 'estimate_sent',
                        proposal_sent_at = NOW(),
                        stage_entered_at = NOW(),
                        follow_up_at = :due_at,
                        estimated_value = CASE WHEN :total > 0 THEN GREATEST(COALESCE(estimated_value, 0), :total) ELSE estimated_value END,
                        updated_at = NOW()
                    WHERE id = :lid
                """),
                {"lid": lid_int, "due_at": first_due_at, "total": est_total}
            )
            author_id = user.get("id") if isinstance(user, dict) else getattr(user, "id", None)
            author_name = user.get("name") if isinstance(user, dict) else (getattr(user, "name", None) or "Staff")

            await schedule_follow_up_reminder(
                db=db,
                lead_id=lid_int,
                due_at=first_due_at,
                title=f"First Follow-Up: Estimate {est_num}",
                description=f"First follow-up reminder (24h after estimate dispatched). Proposal dispatched to {customer_email}.",
                client_id=resolved_client_id,
                created_by_user_id=author_id
            )
            
            meta_dict = {
                "estimate_number": est_num,
                "customer_email": customer_email,
                "simulated": is_simulated
            }
            await db.execute(
                text("""
                    INSERT INTO activities (entity_type, entity_id, client_id, activity_type, title, description, performed_by, user_id, user_name, metadata, created_at)
                    VALUES ('lead', :lid, :cid, 'estimate_sent', :title, :desc, :pby, :uid, :uname, CAST(:meta AS jsonb), NOW())
                """),
                {
                    "lid": lid_int,
                    "cid": resolved_client_id,
                    "title": f"Estimate Sent: {est_num}",
                    "desc": f"Official proposal {'dispatched' if not is_simulated else 'simulated'} to {customer_email}. First follow-up scheduled for 24h.",
                    "pby": author_name,
                    "uid": author_id,
                    "uname": author_name,
                    "meta": orjson.dumps(meta_dict).decode("utf-8")
                }
            )
        except Exception as ex:
            logger.error(f"Lead sync error: {ex}")

    if resolved_client_id:
        try:
            await recalculate_client_stats(db, int(resolved_client_id))
        except Exception as ex:
            logger.warning(f"Failed to recalculate client stats after sending two-options estimate: {ex}")
        
    await db.commit()
    
    msg = (
        f"Proposal marked as sent! (Simulated delivery for test address '{customer_email}'. Use a real homeowner email for live delivery.)"
        if is_simulated else
        f"Proposal successfully delivered to {customer_email}"
    )
    return {
        "ok": True,
        "simulated": is_simulated,
        "message": msg,
        "pdfUrl": pdf_url,
    }
