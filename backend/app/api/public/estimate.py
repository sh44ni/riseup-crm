import re

from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.logger import get_logger
from app.middlewares.rate_limit import rate_limit
from app.services.antispam import coerce_str
from app.services.attribution_service import attach_lead_attribution
from app.services.calculator import calculate_lead_estimated_value
from app.services.lead_intake import SubmissionAccepted, enqueue_submission, normalize_contact
from app.services.panther_recording import (
    conversation_has_photos,
    link_captured_lead,
    lock_capture_identity,
)
from app.services.scoring import calculate_lead_score
from app.services.sync import (
    find_active_lead,
    find_or_create_client,
    merge_inquiry_into_lead,
    parse_address_components,
)
from app.utils.spam import _parse_finite_float

logger = get_logger(__name__)

router = APIRouter(tags=["Public"])


@router.post(
    "/api/estimate",
    response_model=SubmissionAccepted,
    dependencies=[Depends(rate_limit("estimate-form", 60, 60))],
)
async def submit_estimate_form(request: Request, db: AsyncSession = Depends(get_db)):
    return await enqueue_submission(db, request, "estimate")


async def persist_estimate_submission(
    body: dict, request: Request, db: AsyncSession, *, conversation=None
):
    validation = normalize_contact(body)
    form_type = coerce_str(body.get("formType") or body.get("form_type")) or "estimate"
    notes = coerce_str(body.get("notes"))
    full_name = validation.full_name
    phone = validation.phone
    if conversation is not None:
        await lock_capture_identity(db, phone)
    email = validation.email

    # Parse and normalize address, city, and zip cleanly
    parsed_addr = parse_address_components(
        coerce_str(body.get("address")),
        coerce_str(body.get("city")),
        coerce_str(body.get("zip") or body.get("zipCode")),
    )
    address = parsed_addr["address"]
    city = parsed_addr["city"]
    zip_code = parsed_addr["zip"]

    service_type = (
        coerce_str(body.get("serviceType") or body.get("service_type")) or "Roof Replacement"
    )
    lead_source = coerce_str(body.get("leadSource") or body.get("lead_source")) or "website"

    # Extract roof size if passed explicitly or embedded in notes
    raw_sqf = body.get("roof_sqf") or body.get("roofSqf") or body.get("sqft")
    parsed_sqf = _parse_finite_float(raw_sqf) if raw_sqf not in (None, "") else None
    if parsed_sqf is None and notes:
        match = re.search(r"(\d[\d,]*)\s*(?:sq\s*ft|sqft|squares)", notes, re.IGNORECASE)
        if match:
            parsed_sqf = _parse_finite_float(match.group(1).replace(",", ""))

    sqft_val = parsed_sqf if (parsed_sqf and parsed_sqf > 0) else 2500.0
    squares_val = round(sqft_val / 100.0, 1)

    # Auto-calculate estimated deal value from global pricing formulas
    val_calc = calculate_lead_estimated_value(
        sqft=sqft_val,
        service_type=service_type,
    )
    raw_est = body.get("estimated_value") or body.get("estimatedValue")
    parsed_est = _parse_finite_float(raw_est) if raw_est not in (None, "") else None
    estimated_value = parsed_est if parsed_est is not None else float(val_calc["estimated_value"])

    vision_analyzed = bool(body.get("visionAnalyzed") or body.get("vision_analyzed"))
    if conversation is not None:
        vision_analyzed = await conversation_has_photos(db, conversation.id)

    # Evaluate lead score & priority
    score, priority, factors = calculate_lead_score(
        {
            "serviceType": service_type,
            "phone": phone,
            "email": email,
            "address": address,
            "zip": zip_code,
            "roofSqf": sqft_val,
            "formType": form_type,
            "leadSource": lead_source,
            "visionAnalyzed": vision_analyzed,
        }
    )

    referer = request.headers.get("referer", "/")
    source_page = referer.split("?")[0] if referer else "/"
    if conversation is not None:
        source_page = conversation.entry_page

    detail = coerce_str(body.get("leadSourceDetail") or body.get("lead_source_detail"))
    if conversation is not None and vision_analyzed:
        detail = "🐾 RiseUp Panther AI (📸 Vision)"
    if not detail:
        if form_type == "ai_panther" or lead_source == "website_ai_panther":
            detail = (
                "🐾 RiseUp Panther AI (📸 Vision)" if vision_analyzed else "🐾 RiseUp Panther AI"
            )
        elif form_type in ("estimator_full", "calculator") or lead_source == "website_estimator":
            detail = "📊 Instant Estimator"
        elif form_type == "storm_promo" or lead_source == "storm_promo_popup":
            detail = "⚡ $1,000 Off Storm Voucher"
        elif "/service-area/" in source_page:
            city_slug = source_page.replace("/service-area/", "").strip("/").capitalize()
            detail = f"📍 Landing ({city_slug})"
        else:
            detail = "Website Free Estimate"

    client_id = await find_or_create_client(
        db,
        {
            "fullName": full_name,
            "phone": phone,
            "email": email,
            "address": address,
            "city": city,
            "zip": zip_code,
            "leadSource": lead_source or "website_estimate",
            "sourceType": "website",
            "leadSourceDetail": detail,
            "notes": notes,
        },
    )

    # Check for existing active lead for this homeowner
    existing_lead = await find_active_lead(db, client_id=client_id, phone=phone, email=email)
    is_merged = False

    if existing_lead:
        is_merged = True
        lead_id = await merge_inquiry_into_lead(
            db,
            existing_lead,
            client_id=client_id,
            form_type=form_type,
            lead_source=lead_source,
            lead_source_detail=detail,
            service_type=service_type,
            notes=notes,
            address=address,
            city=city,
            zip_code=zip_code,
            roof_sqf=sqft_val,
            roof_squares=squares_val,
            roof_type=service_type,
            estimated_value=estimated_value,
            source_page=source_page,
        )
    else:
        insert_sql = text("""
            INSERT INTO leads (
                form_type, full_name, phone, email, address, city, zip, service_type,
                notes, source_page, status, priority, lead_score, lead_source, client_id,
                source_type, lead_source_detail, pipeline_stage, stage_entered_at,
                roof_sqf, roof_squares, roof_type, estimated_value, created_at
            ) VALUES (
                :form_type, :full_name, :phone, :email, :address, :city, :zip, :service_type,
                :notes, :source_page, 'new', :priority, :score, :lead_source, :client_id,
                'website', :detail, 'stage_1_lead_gen', NOW(),
                :roof_sqf, :roof_squares, :roof_type, :estimated_value, NOW()
            ) RETURNING id
        """)

        lead_id = (
            await db.execute(
                insert_sql,
                {
                    "form_type": form_type,
                    "full_name": full_name,
                    "phone": phone,
                    "email": email,
                    "address": address,
                    "city": city,
                    "zip": zip_code,
                    "service_type": service_type,
                    "notes": notes,
                    "source_page": source_page,
                    "priority": priority,
                    "score": score,
                    "lead_source": lead_source,
                    "client_id": client_id,
                    "detail": detail,
                    "roof_sqf": sqft_val,
                    "roof_squares": squares_val,
                    "roof_type": service_type,
                    "estimated_value": estimated_value,
                },
            )
        ).scalar_one()

        # Log activity
        if form_type == "ai_panther" or lead_source == "website_ai_panther":
            title = "🐾 RiseUp Panther AI Lead Captured"
        elif form_type == "storm_promo" or lead_source == "storm_promo_popup":
            title = "⚡ Storm Season Alert $1,000 Off Claimed"
        elif form_type in ("estimator_full", "calculator") or lead_source == "website_estimator":
            title = "📊 Instant Estimator Ballpark Submitted"
        elif "/service-area/" in source_page:
            title = f"📍 Priority Local Roof Inspection ({city or 'Local'})"
        else:
            title = "New Estimate Request"
        await db.execute(
            text("""
            INSERT INTO activities (entity_type, entity_id, client_id, activity_type, title, description, performed_by, created_at)
            VALUES ('lead', :lid, :cid, 'form_submission', :title, :desc, 'Website Visitor', NOW())
        """),
            {
                "lid": lead_id,
                "cid": client_id,
                "title": title,
                "desc": notes
                or f"Inquiry submitted through website portal ({detail}) - ${estimated_value:,.0f} estimated value",
            },
        )

    await attach_lead_attribution(db, lead_id, body, referer=referer)
    link_captured_lead(db, conversation, lead_id, is_merged)

    return {
        "ok": True,
        "leadId": lead_id,
        "estimatedValue": estimated_value,
        "roofSqf": sqft_val,
        "merged": is_merged,
    }
