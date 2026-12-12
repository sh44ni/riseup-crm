from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.logger import get_logger
from app.middlewares.rate_limit import rate_limit
from app.services.antispam import coerce_str
from app.services.attribution_service import attach_lead_attribution
from app.services.lead_intake import SubmissionAccepted, enqueue_submission, normalize_contact
from app.services.sync import (
    find_active_lead,
    find_or_create_client,
    merge_inquiry_into_lead,
    parse_address_components,
)

logger = get_logger(__name__)

router = APIRouter(tags=["Public"])


@router.post(
    "/api/contact",
    response_model=SubmissionAccepted,
    dependencies=[Depends(rate_limit("contact-form", 60, 60))],
)
async def submit_contact_form(request: Request, db: AsyncSession = Depends(get_db)):
    return await enqueue_submission(db, request, "contact")


async def persist_contact_submission(
    body: dict, request: Request, db: AsyncSession, *, conversation=None
):
    validation = normalize_contact(body)
    subject = coerce_str(body.get("subject")) or None
    message = coerce_str(body.get("message"))
    raw_address = coerce_str(body.get("address"))
    full_name = validation.full_name
    phone = validation.phone
    email = validation.email

    service_type = coerce_str(body.get("serviceType") or body.get("service_type")) or subject
    lead_source = coerce_str(body.get("leadSource") or body.get("lead_source")) or "website_contact"
    lead_source_detail = (
        coerce_str(body.get("leadSourceDetail") or body.get("lead_source_detail"))
        or "✉️ Website Contact Form"
    )

    # Parse and normalize address components
    parsed_addr = parse_address_components(
        raw_address,
        coerce_str(body.get("city")),
        coerce_str(body.get("zip") or body.get("zipCode")),
    )
    address = parsed_addr["address"]
    city = parsed_addr["city"]
    zip_code = parsed_addr["zip"]

    referer = request.headers.get("referer", "/")
    source_page = referer.split("?")[0] if referer else "/"

    # Link or provision 360 client profile
    client_id = await find_or_create_client(
        db,
        {
            "fullName": full_name,
            "phone": phone,
            "email": email,
            "address": address,
            "city": city,
            "zip": zip_code,
            "leadSource": lead_source,
            "sourceType": "website",
            "leadSourceDetail": lead_source_detail,
            "notes": f"Subject: {subject}" if subject else None,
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
            form_type="contact",
            lead_source=lead_source,
            lead_source_detail=lead_source_detail,
            service_type=service_type,
            subject=subject,
            message=message,
            notes=message,
            address=address,
            city=city,
            zip_code=zip_code,
            source_page=source_page,
        )
    else:
        # Insert lead record
        insert_sql = text("""
            INSERT INTO leads (
                form_type, full_name, phone, email, address, city, zip, service_type,
                subject, message, source_page, status, client_id, source_type,
                lead_source, lead_source_detail, created_at
            ) VALUES (
                'contact', :full_name, :phone, :email, :address, :city, :zip, :service_type,
                :subject, :message, :source_page, 'new', :client_id, 'website',
                :lead_source, :lead_source_detail, NOW()
            ) RETURNING id
        """)

        lead_id = (
            await db.execute(
                insert_sql,
                {
                    "full_name": full_name,
                    "phone": phone,
                    "email": email,
                    "address": address,
                    "city": city,
                    "zip": zip_code,
                    "service_type": service_type,
                    "subject": subject,
                    "message": message,
                    "source_page": source_page,
                    "client_id": client_id,
                    "lead_source": lead_source,
                    "lead_source_detail": lead_source_detail,
                },
            )
        ).scalar_one()

        # Log activity timeline entry
        await db.execute(
            text("""
            INSERT INTO activities (entity_type, entity_id, client_id, activity_type, title, description, performed_by, created_at)
            VALUES ('lead', :lid, :cid, 'form_submission', 'Website Contact Form Received', :desc, 'Website Visitor', NOW())
        """),
            {
                "lid": lead_id,
                "cid": client_id,
                "desc": f"Subject: {subject or 'General Inquiry'}. Message: {message}",
            },
        )

    await attach_lead_attribution(db, lead_id, body, referer=referer)

    return {"ok": True, "leadId": lead_id, "merged": is_merged}
