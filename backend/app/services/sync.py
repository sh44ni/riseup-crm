import json
import re
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.utils.formatting import (
    format_city_name,
    format_person_name,
    format_state_code,
    format_street_address,
    format_zip_code,
)


def normalize_phone(phone: str | None) -> str | None:
    if not phone:
        return None
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 11 and digits.startswith("1"):
        digits = digits[1:]
    return digits if len(digits) == 10 else (digits if digits else None)

def format_phone(phone: str | None) -> str:
    norm = normalize_phone(phone)
    if norm and len(norm) == 10:
        return f"({norm[0:3]}) {norm[3:6]}-{norm[6:10]}"
    return phone or ""

# Well-known cities in San Diego County & Southern California service area
KNOWN_SERVICE_CITIES = {
    "oceanside", "carlsbad", "encinitas", "vista", "san marcos", "escondido",
    "fallbrook", "valley center", "poway", "solana beach", "del mar", "san diego",
    "la jolla", "rancho santa fe", "ramona", "el cajon", "santee", "chula vista",
    "national city", "coronado", "la mesa", "spring valley", "lemon grove",
    "san clemente", "temecula", "murrieta"
}

def parse_address_components(
    raw_address: str | None,
    raw_city: str | None = None,
    raw_zip: str | None = None,
    raw_state: str | None = None,
) -> dict[str, str | None]:
    """
    Parses and normalizes street address, city, state, and ZIP code components.
    - Preserves ZIP formatting (e.g. '92054' or '92054-1234').
    - Extracts ZIP if embedded in the address string.
    - Strips state (e.g. ', CA' or 'CA') from address and city, normalizing state to 2-letter USPS code.
    - If only city/area was entered into address (e.g. 'Carlsbad' or 'Oceanside'), moves it to city.
    - Applies standard USPS street abbreviations, unit numbers, directionals, and title-casing.
    - Normalizes empty/whitespace strings to None.
    """
    addr = (raw_address or "").strip()
    city = (raw_city or "").strip() or None
    zip_code = (raw_zip or "").strip() or None
    state = (raw_state or "").strip() or None

    # 1. Normalize/extract ZIP code (supports 5-digit and 9-digit ZIP+4)
    addr_zip = None
    if addr:
        trailing_zip = re.search(r"(?:^|,|\s)\b(\d{5}(?:-\d{4})?)\b\s*$", addr)
        if trailing_zip:
            addr_zip = trailing_zip.group(1)
            addr = addr[:trailing_zip.start()].rstrip(",").strip()
        elif not zip_code:
            zip_match = re.search(r"\b(\d{5}(?:-\d{4})?)\b", addr)
            if zip_match:
                addr_zip = zip_match.group(1)
                addr = re.sub(r"\b\d{5}(?:-\d{4})?\b", "", addr).strip()
    if zip_code:
        zip_match = re.search(r"\b(\d{5}(?:-\d{4})?)\b", zip_code)
        zip_code = zip_match.group(1) if zip_match else zip_code
    if addr_zip and (not zip_code or (city and city.lower() == "oceanside" and addr_zip != zip_code)):
        zip_code = addr_zip

    # 2. Strip trailing/leading punctuation or state abbreviation from city and addr
    if city:
        city = re.sub(r"(?:,\s*\b(?:CA|California)\b\.?)+", "", city, flags=re.IGNORECASE).strip()
        city = city.rstrip(",").strip() or None
        if city and city.lower() in ("ca", "california"):
            city = None

    if addr:
        # Remove repeated state suffixes (e.g., ', CA', ', CA, CA', or ', California')
        addr = re.sub(r"(?:,?\s*\b(?:CA|California)\b\.?)+$", "", addr, flags=re.IGNORECASE).strip()
        addr = re.sub(r",\s*\b(?:CA|California)\b\.?(?=,|$)", "", addr, flags=re.IGNORECASE).strip()
        addr = addr.rstrip(",").strip()

    # 3. Check if addr is actually just a city name or ends with a known city
    if addr:
        clean_lower = addr.lower()
        if clean_lower in KNOWN_SERVICE_CITIES:
            city = addr.title()
            addr = ""
        elif "," in addr and not city:
            parts = [p.strip() for p in addr.split(",") if p.strip()]
            if len(parts) >= 2:
                possible_city = parts[-1]
                if not re.search(r"\d", possible_city):
                    city = possible_city
                    addr = ", ".join(parts[:-1]).strip()
        elif not city or city.lower() == "oceanside":
            for known_city in sorted(KNOWN_SERVICE_CITIES, key=len, reverse=True):
                m = re.search(rf"(?:,|\s+)\b({re.escape(known_city)})$", addr, flags=re.IGNORECASE)
                if m and addr[:m.start()].strip():
                    prefix = addr[:m.start()].rstrip(",").strip()
                    if re.search(r"\d", prefix):
                        city = known_city.title()
                        addr = prefix
                        break

    # If city is in addr and city was also passed or extracted, remove city from addr
    if addr and city and addr.lower().endswith(city.lower()):
        addr = addr[:-len(city)].rstrip(",").strip()

    # Final normalization & standardization:
    final_addr = format_street_address(addr) if addr and addr.strip() else None
    final_city = format_city_name(city) if city and city.strip() else None
    final_zip = format_zip_code(zip_code) if zip_code and zip_code.strip() else None
    final_state = format_state_code(state) or "CA"

    return {
        "address": final_addr,
        "city": final_city,
        "state": final_state,
        "zip": final_zip,
    }

async def find_or_create_client(db: AsyncSession, data: dict[str, Any] | None = None, **kwargs) -> int:
    """
    Finds existing client by phone_normalized, email, or name+address,
    or creates a new client. Returns client.id.
    """
    input_data = dict(data or {})
    input_data.update(kwargs)
    data = input_data

    raw_name = data.get("fullName") or data.get("full_name") or ""
    full_name = format_person_name(raw_name)
    raw_phone = data.get("phone")
    norm_phone = normalize_phone(raw_phone)
    email = (data.get("email") or "").strip().lower() or None

    parsed_addr = parse_address_components(
        data.get("address"),
        data.get("city"),
        data.get("zip") or data.get("zipCode")
    )
    address = parsed_addr["address"]
    city = parsed_addr["city"]
    zip_code = parsed_addr["zip"]

    # 1. Try matching by phone or email
    existing_id = None
    if norm_phone or email:
        conditions = []
        params = {}
        if norm_phone:
            conditions.append("phone_normalized = :norm_phone")
            params["norm_phone"] = norm_phone
        if email:
            conditions.append("LOWER(email) = :email")
            params["email"] = email

        sql = f"SELECT id FROM clients WHERE {' OR '.join(conditions)} ORDER BY created_at ASC LIMIT 1"
        res = await db.execute(text(sql), params)
        row = res.first()
        if row:
            existing_id = row[0]

    # 2. Fallback: match by name and address
    if not existing_id and full_name and address:
        sql = "SELECT id FROM clients WHERE LOWER(full_name) = LOWER(:name) AND LOWER(COALESCE(address, '')) = LOWER(:addr) ORDER BY created_at ASC LIMIT 1"
        res = await db.execute(text(sql), {"name": full_name, "addr": address})
        row = res.first()
        if row:
            existing_id = row[0]

    # If existing client found, update any blank details without overwriting valid data
    if existing_id:
        update_clauses = []
        u_params = {"id": existing_id}

        if full_name and full_name.strip() and full_name.lower() not in ("homeowner", "", "unknown", "new lead"):
            update_clauses.append("""
                full_name = CASE
                    WHEN full_name IS NULL OR TRIM(full_name) = '' OR LOWER(full_name) IN ('homeowner', 'new lead', 'unknown', 'customer')
                    THEN :full_name
                    ELSE full_name
                END
            """)
            u_params["full_name"] = full_name.strip()
        if address:
            update_clauses.append("address = COALESCE(NULLIF(address, ''), :address)")
            u_params["address"] = address
        if city:
            update_clauses.append("city = COALESCE(NULLIF(city, ''), :city)")
            u_params["city"] = city
        if zip_code:
            update_clauses.append("zip = COALESCE(NULLIF(zip, ''), :zip)")
            u_params["zip"] = zip_code
        if raw_phone and norm_phone:
            update_clauses.append("phone = COALESCE(NULLIF(phone, ''), :phone)")
            update_clauses.append("phone_normalized = COALESCE(NULLIF(phone_normalized, ''), :norm_phone)")
            u_params["phone"] = raw_phone
            u_params["norm_phone"] = norm_phone
        if email:
            update_clauses.append("email = COALESCE(NULLIF(email, ''), :email)")
            u_params["email"] = email
        if data.get("roofType") or data.get("roof_type"):
            update_clauses.append("roof_type = COALESCE(NULLIF(roof_type, ''), :roof_type)")
            u_params["roof_type"] = data.get("roofType") or data.get("roof_type")
        if data.get("roofSqf") or data.get("roof_sqf"):
            update_clauses.append("roof_sqf = COALESCE(roof_sqf, :roof_sqf)")
            u_params["roof_sqf"] = int(data.get("roofSqf") or data.get("roof_sqf"))

        if update_clauses:
            update_sql = f"UPDATE clients SET {', '.join(update_clauses)}, updated_at = NOW() WHERE id = :id"
            await db.execute(text(update_sql), u_params)

        return existing_id

    # Otherwise insert new client record
    source_type = "team_member" if data.get("sourceType") == "team_member" or data.get("acquiredByUserId") else "website"
    source_detail = data.get("leadSourceDetail") or data.get("leadSource") or ("Team Member Attribution" if source_type == "team_member" else "Website Inbound")

    insert_params = {
        "full_name": full_name or "Homeowner",
        "phone": raw_phone,
        "phone_normalized": norm_phone,
        "email": email,
        "address": address,
        "city": city,
        "zip": zip_code,
        "property_type": data.get("propertyType") or "Single Family",
        "roof_type": data.get("roofType"),
        "roof_sqf": int(data.get("roofSqf")) if data.get("roofSqf") is not None else None,
        "stories": int(data.get("stories") or 1),
        "hoa": bool(data.get("hoa")),
        "notes": data.get("notes"),
        "source_type": source_type,
        "source_detail": source_detail,
    }

    # Atomic PostgreSQL UPSERT if email is provided
    if email:
        upsert_sql = text("""
            INSERT INTO clients (
                full_name, phone, phone_normalized, email, address, city, zip,
                property_type, roof_type, roof_sqf, stories, hoa, status,
                client_category, tags, notes, source_type, lead_source_detail, client_since
            ) VALUES (
                :full_name, :phone, :phone_normalized, :email, :address, :city, :zip,
                :property_type, :roof_type, :roof_sqf, :stories, :hoa, 'lead',
                'lead', '{"New Lead"}', :notes, :source_type, :source_detail, NOW()
            )
            ON CONFLICT (email) DO UPDATE SET
                phone = COALESCE(NULLIF(clients.phone, ''), EXCLUDED.phone),
                phone_normalized = COALESCE(NULLIF(clients.phone_normalized, ''), EXCLUDED.phone_normalized),
                address = COALESCE(NULLIF(clients.address, ''), EXCLUDED.address),
                city = COALESCE(NULLIF(clients.city, ''), EXCLUDED.city),
                zip = COALESCE(NULLIF(clients.zip, ''), EXCLUDED.zip),
                updated_at = NOW()
            RETURNING id
        """)
        try:
            async with db.begin_nested():
                res = await db.execute(upsert_sql, insert_params)
                return res.scalar_one()
        except IntegrityError:
            pass  # Fall through to re-select below
        except Exception:
            # Fall back to standard insert if unique constraint not yet applied
            pass

    # Standard insert with graceful IntegrityError handling for race conditions
    insert_sql = text("""
        INSERT INTO clients (
            full_name, phone, phone_normalized, email, address, city, zip,
            property_type, roof_type, roof_sqf, stories, hoa, status,
            client_category, tags, notes, source_type, lead_source_detail, client_since
        ) VALUES (
            :full_name, :phone, :phone_normalized, :email, :address, :city, :zip,
            :property_type, :roof_type, :roof_sqf, :stories, :hoa, 'lead',
            'lead', '{"New Lead"}', :notes, :source_type, :source_detail, NOW()
        ) RETURNING id
    """)

    try:
        async with db.begin_nested():
            res = await db.execute(insert_sql, insert_params)
            return res.scalar_one()
    except IntegrityError:
        # Concurrent insert occurred in another transaction; re-select existing client
        reselect_sql = text("""
            SELECT id FROM clients
            WHERE (email IS NOT NULL AND LOWER(email) = LOWER(:email))
               OR (phone_normalized IS NOT NULL AND phone_normalized = :norm_phone)
            ORDER BY created_at ASC LIMIT 1
        """)
        res = await db.execute(reselect_sql, {"email": email, "norm_phone": norm_phone})
        row = res.first()
        if row:
            return row[0]
        if full_name and address:
            res = await db.execute(
                text("SELECT id FROM clients WHERE LOWER(full_name) = LOWER(:name) AND LOWER(COALESCE(address, '')) = LOWER(:addr) ORDER BY created_at ASC LIMIT 1"),
                {"name": full_name, "addr": address}
            )
            row = res.first()
            if row:
                return row[0]
        raise


async def find_active_lead(
    db: AsyncSession,
    client_id: int | None = None,
    phone: str | None = None,
    email: str | None = None,
) -> dict[str, Any] | None:
    """
    Finds the most relevant active lead for an incoming inquiry.
    Matches primarily by client_id, with fallback to normalized phone or email.
    Excludes leads with status 'lost' or 'cancelled'.
    Prioritizes leads that have already progressed into sales stages over uncontacted leads.
    """
    conditions = []
    params: dict[str, Any] = {}

    if client_id:
        conditions.append("client_id = :client_id")
        params["client_id"] = client_id

    norm_phone = normalize_phone(phone)
    if norm_phone:
        raw_p = (phone or "").strip()
        formatted_p = format_phone(phone)
        conditions.append("""
            (phone IS NOT NULL AND (
                phone = :raw_phone 
                OR phone = :norm_phone 
                OR phone = :formatted_phone 
                OR REGEXP_REPLACE(phone, '\\D', '', 'g') = :norm_phone
            ))
        """)
        params["raw_phone"] = raw_p
        params["norm_phone"] = norm_phone
        params["formatted_phone"] = formatted_p

    clean_email = (email or "").strip().lower()
    if clean_email:
        conditions.append("(email IS NOT NULL AND LOWER(email) = :email)")
        params["email"] = clean_email

    if not conditions:
        return None

    sql = f"""
        SELECT 
            id, client_id, full_name, phone, email, address, city, zip,
            service_type, notes, subject, message, lead_source, source_type,
            lead_source_detail, pipeline_stage, status, priority, lead_score,
            estimated_value, roof_sqf, roof_squares, roof_type, discount_applied,
            created_at, updated_at
        FROM leads
        WHERE ({' OR '.join(conditions)})
          AND (status IS NULL OR status NOT IN ('lost', 'cancelled'))
        ORDER BY
            CASE
                WHEN pipeline_stage IN (
                    'initial_call', 'estimate_scheduled', 'inspection_scheduled',
                    'estimate_sent', 'contract_sent', 'stage_2_site_visit',
                    'stage_3_estimate_drafting', 'stage_4_proposal_review'
                ) THEN 1
                WHEN pipeline_stage = 'stage_1_lead_gen' OR status = 'new' THEN 2
                ELSE 3
            END ASC,
            created_at DESC
        LIMIT 1
    """
    res = await db.execute(text(sql), params)
    row = res.mappings().first()
    return dict(row) if row else None


async def merge_inquiry_into_lead(
    db: AsyncSession,
    existing_lead: dict[str, Any],
    *,
    client_id: int,
    form_type: str,
    lead_source: str | None = None,
    lead_source_detail: str | None = None,
    service_type: str | None = None,
    subject: str | None = None,
    message: str | None = None,
    notes: str | None = None,
    address: str | None = None,
    city: str | None = None,
    zip_code: str | None = None,
    roof_sqf: float | None = None,
    roof_squares: float | None = None,
    roof_type: str | None = None,
    estimated_value: float | None = None,
    source_page: str | None = None,
) -> int:
    """
    Merges an incoming form submission or offer claim into an existing active lead:
      1. Preserves current pipeline stage & assignment (never demotes).
      2. Backfills missing address, city, or zip.
      3. Applies promo / voucher discount if claimed on this submission.
      4. Appends incoming message/notes to lead's notes if new content.
      5. Populates missing roof specs / estimated deal value.
      6. Inserts an activity log record into 'activities' (visible in Lead timeline, Client 360, and Dashboard).
    Returns the lead ID.
    """
    lead_id = existing_lead["id"]
    cid = existing_lead.get("client_id") or client_id

    # Check if incoming request is claiming an offer/voucher
    notes_str = (notes or "").strip()
    msg_str = (message or "").strip()
    is_offer_claim = (
        form_type == "storm_promo"
        or lead_source == "storm_promo_popup"
        or "voucher" in notes_str.lower()
        or "promo" in notes_str.lower()
        or "1,000 off" in notes_str.lower()
        or "$1000 off" in notes_str.lower()
    )

    discount_val = None
    if is_offer_claim:
        discount_val = "$1,000 Off Storm Voucher"

    # Notes reconciliation
    incoming_text = msg_str or notes_str
    existing_notes = (existing_lead.get("notes") or "").strip()
    new_notes = existing_notes

    if incoming_text:
        cleaned_incoming = " ".join(incoming_text.split())
        cleaned_existing = " ".join(existing_notes.split())
        if cleaned_incoming not in cleaned_existing:
            now_str = datetime.now(UTC).strftime("%b %d, %Y • %I:%M %p UTC")
            header = f"[Additional Inquiry ({lead_source_detail or form_type}) — {now_str}]"
            if subject and subject.lower() not in incoming_text.lower():
                block = f"{header}\nSubject: {subject}\n{incoming_text}"
            else:
                block = f"{header}\n{incoming_text}"

            if new_notes:
                new_notes = f"{new_notes}\n\n{block}"
            else:
                new_notes = block

    update_clauses = ["updated_at = NOW()"]
    params: dict[str, Any] = {"lid": lead_id}

    if not existing_lead.get("client_id") and cid:
        update_clauses.append("client_id = :client_id")
        params["client_id"] = cid

    if (not existing_lead.get("address") or not str(existing_lead["address"]).strip()) and address:
        update_clauses.append("address = :address")
        params["address"] = address

    if (not existing_lead.get("city") or not str(existing_lead["city"]).strip()) and city:
        update_clauses.append("city = :city")
        params["city"] = city

    if (not existing_lead.get("zip") or not str(existing_lead["zip"]).strip()) and zip_code:
        update_clauses.append("zip = :zip")
        params["zip"] = zip_code

    if new_notes != existing_notes:
        update_clauses.append("notes = :notes")
        params["notes"] = new_notes

    if (not existing_lead.get("service_type") or not str(existing_lead["service_type"]).strip()) and service_type:
        update_clauses.append("service_type = :service_type")
        params["service_type"] = service_type

    if (not existing_lead.get("roof_type") or not str(existing_lead["roof_type"]).strip()) and (roof_type or service_type):
        update_clauses.append("roof_type = :roof_type")
        params["roof_type"] = roof_type or service_type

    if (not existing_lead.get("roof_sqf") or existing_lead["roof_sqf"] == 0) and roof_sqf:
        update_clauses.append("roof_sqf = :roof_sqf")
        update_clauses.append("roof_squares = :roof_squares")
        params["roof_sqf"] = int(roof_sqf)
        params["roof_squares"] = roof_squares or round(roof_sqf / 100.0, 1)

    if (not existing_lead.get("estimated_value") or float(existing_lead["estimated_value"] or 0) == 0) and estimated_value:
        update_clauses.append("estimated_value = :estimated_value")
        params["estimated_value"] = estimated_value

    if is_offer_claim and not existing_lead.get("discount_applied"):
        update_clauses.append("discount_applied = :discount_applied")
        params["discount_applied"] = discount_val

    if is_offer_claim and "voucher" not in (existing_lead.get("lead_source_detail") or "").lower():
        current_detail = existing_lead.get("lead_source_detail") or existing_lead.get("lead_source") or "Website"
        update_clauses.append("lead_source_detail = :lead_source_detail")
        params["lead_source_detail"] = f"{current_detail} | ⚡ $1,000 Off Storm Voucher"

    if (not existing_lead.get("message") or not str(existing_lead["message"]).strip()) and msg_str:
        update_clauses.append("message = :message")
        params["message"] = msg_str

    if (not existing_lead.get("subject") or not str(existing_lead["subject"]).strip()) and subject:
        update_clauses.append("subject = :subject")
        params["subject"] = subject

    sql_up = f"UPDATE leads SET {', '.join(update_clauses)} WHERE id = :lid"
    await db.execute(text(sql_up), params)

    # Activity Timeline entry
    if form_type == "storm_promo" or lead_source == "storm_promo_popup":
        act_title = "⚡ Additional Inquiry: $1,000 Off Storm Voucher Claimed"
    elif form_type in ("estimator_full", "calculator") or lead_source == "website_estimator":
        act_title = "📊 Additional Inquiry: Instant Estimator Submitted"
    elif form_type == "contact" or lead_source == "website_contact":
        act_title = "✉️ Additional Inquiry: Website Contact Form Received"
    else:
        act_title = f"Additional Inquiry ({lead_source_detail or form_type or 'Website'})"

    desc_parts = []
    if subject:
        desc_parts.append(f"Subject: {subject}")
    if incoming_text:
        desc_parts.append(f"Message: {incoming_text}")
    if roof_sqf:
        desc_parts.append(f"Roof: {roof_sqf:,.0f} sq ft")
    if estimated_value:
        desc_parts.append(f"Est. Value: ${estimated_value:,.0f}")

    act_desc = " | ".join(desc_parts) if desc_parts else f"Homeowner submitted an additional website form ({lead_source_detail or form_type})."

    await db.execute(text("""
        INSERT INTO activities (
            entity_type, entity_id, client_id, activity_type,
            title, description, performed_by, created_at
        ) VALUES (
            'lead', :lid, :cid, 'form_submission',
            :title, :description, 'Website Visitor', NOW()
        )
    """), {
        "lid": lead_id,
        "cid": cid,
        "title": act_title,
        "description": act_desc,
    })

    return lead_id


async def recalculate_client_stats(db: AsyncSession, client_id: int) -> None:
    """
    Computes lifetime revenue, job counts, active state, and 4-tier category.
    """
    # 1. Total revenue from paid invoices, partial completed payments, or completed jobs
    rev_sql = text("""
        SELECT COALESCE(SUM(
            CASE
                WHEN i.status = 'paid' THEN GREATEST(i.amount, COALESCE(p_sum.paid_amt, 0))
                ELSE COALESCE(p_sum.paid_amt, 0)
            END
        ), 0) as total
        FROM invoices i
        LEFT JOIN (
            SELECT invoice_id, SUM(amount) as paid_amt
            FROM payments
            WHERE status = 'completed'
            GROUP BY invoice_id
        ) p_sum ON p_sum.invoice_id = i.id
        WHERE (
            i.job_id IN (SELECT id FROM jobs WHERE client_id = :cid OR lead_id IN (SELECT id FROM leads WHERE client_id = :cid))
            OR i.estimate_id IN (SELECT id FROM estimates WHERE client_id = :cid)
            OR i.client_id = :cid
        )
    """)
    total_rev = float((await db.execute(rev_sql, {"cid": client_id})).scalar_one() or 0)

    if total_rev == 0:
        job_val_sql = text("""
            SELECT COALESCE(SUM(contract_value), 0) as total
            FROM jobs
            WHERE (client_id = :cid OR lead_id IN (SELECT id FROM leads WHERE client_id = :cid))
              AND COALESCE(status, '') != 'cancelled'
        """)
        total_rev = float((await db.execute(job_val_sql, {"cid": client_id})).scalar_one() or 0)

    if total_rev == 0:
        lead_val_sql = text("""
            SELECT COALESCE(MAX(estimated_value), 0) as total
            FROM leads
            WHERE client_id = :cid
              AND status != 'lost'
              AND (
                  status IN ('won', 'closed_won', 'completed')
                  OR contract_signed_at IS NOT NULL
                  OR pipeline_stage IN ('stage_5_completion_followup', 'contract_signed', 'active_jobs', 'job_completed', 'completed', 'closed_won')
              )
        """)
        total_rev = float((await db.execute(lead_val_sql, {"cid": client_id})).scalar_one() or 0)

    # 2. Count jobs
    job_res = (await db.execute(text("""
        SELECT 
            COUNT(*) as total_jobs,
            COUNT(CASE WHEN status NOT IN ('complete', 'completed', 'cancelled') THEN 1 END) as active_jobs
        FROM jobs
        WHERE client_id = :cid OR lead_id IN (SELECT id FROM leads WHERE client_id = :cid)
    """), {"cid": client_id})).mappings().first()

    total_jobs = int(job_res["total_jobs"] or 0)
    has_active_job = int(job_res["active_jobs"] or 0) > 0

    # 3. Check current client state and linked leads
    cur_client = (await db.execute(text("""
        SELECT status, client_category, lost_reason
        FROM clients WHERE id = :cid
    """), {"cid": client_id})).mappings().first()
    cur_status = (cur_client["status"] if cur_client else None) or ""
    cur_cat = (cur_client["client_category"] if cur_client else None) or ""
    cur_lost_reason = cur_client["lost_reason"] if cur_client else None

    lead_res = (await db.execute(text("""
        SELECT 
            COUNT(CASE WHEN status IN ('won', 'closed_won', 'completed') OR contract_signed_at IS NOT NULL OR pipeline_stage IN ('stage_5_completion_followup', 'contract_signed', 'active_jobs', 'job_completed', 'completed', 'closed_won') THEN 1 END) as won_leads,
            COUNT(CASE WHEN pipeline_stage = 'active_jobs' AND status != 'lost' THEN 1 END) as active_stage_leads,
            COUNT(CASE WHEN status = 'lost' THEN 1 END) as lost_leads,
            COUNT(CASE WHEN status != 'lost' THEN 1 END) as active_leads,
            COUNT(CASE WHEN status != 'lost' AND (
                site_visit_scheduled_at IS NOT NULL
                OR status IN ('estimate_scheduled', 'site_visit_scheduled', 'inspected', 'contacted')
                OR pipeline_stage IN (
                    'stage_2_site_visit', 'stage_3_estimate_drafting',
                    'initial_call', 'contacted', 'estimate_scheduled',
                    'inspection_scheduled', 'est_scheduled',
                    'inspection_completed', 'estimate_building'
                )
            ) THEN 1 END) as inspections_count,
            COUNT(CASE WHEN status != 'lost' AND (
                proposal_sent_at IS NOT NULL
                OR status IN ('estimate_sent', 'quoted', 'follow_up', 'contract_sent')
                OR pipeline_stage IN (
                    'stage_4_proposal_review', 'stage_4_closing',
                    'estimate_sent', 'est_sent', 'follow_up', 'contract_sent'
                )
            ) THEN 1 END) as proposals_count
        FROM leads WHERE client_id = :cid
    """), {"cid": client_id})).mappings().first()

    has_won = int(lead_res["won_leads"] or 0) > 0
    has_active_stage = int(lead_res["active_stage_leads"] or 0) > 0
    has_lost = int(lead_res["lost_leads"] or 0) > 0
    has_active_lead = int(lead_res["active_leads"] or 0) > 0
    has_engagement = (int(lead_res["inspections_count"] or 0) > 0) or (int(lead_res["proposals_count"] or 0) > 0)

    # 4. Resolve 4-tier category while preserving reactivated / active_job state
    is_existing = has_active_job or has_active_stage or total_jobs > 0 or total_rev > 0 or has_won

    if is_existing:
        category = "existing_client"
        if has_active_job or has_active_stage or (cur_status == "active_job" and total_jobs == 0):
            status_val = "active_job"
        else:
            status_val = "repeat" if total_jobs > 1 else "completed"
    elif (has_lost and not has_active_lead) or (cur_lost_reason and not has_active_lead):
        category = "lost_lead"
        status_val = "lost"
    elif has_engagement or cur_status in ("active_job", "opportunity") or cur_cat == "new_client":
        category = "new_client"
        status_val = "active_job" if cur_status == "active_job" else "opportunity"
    else:
        category = "lead"
        status_val = "lead"

    await db.execute(text("""
        UPDATE clients
        SET total_revenue = :rev,
            total_jobs_count = :cnt,
            status = :status,
            client_category = :cat,
            updated_at = NOW()
        WHERE id = :cid
    """), {
        "rev": total_rev,
        "cnt": total_jobs,
        "status": status_val,
        "cat": category,
        "cid": client_id
    })
    from app.core.redis import invalidate_dashboard_cache
    await invalidate_dashboard_cache()



async def sync_customer_entity_graph(
    db: AsyncSession,
    *,
    client_id: int | None = None,
    lead_id: int | None = None,
    changes: dict[str, Any] | None = None,
    source: str = "system",
) -> None:
    """
    Bidirectionally propagates customer contact details, property/roof specifications,
    and staff assignment across clients, leads, non-accepted estimates, draft/sent contracts,
    active jobs, and scheduled calendar events.
    """
    if not changes:
        return

    cid = int(client_id) if client_id is not None else None
    lid = int(lead_id) if lead_id is not None else None

    if cid is None and lid is not None:
        row = (await db.execute(text("SELECT client_id FROM leads WHERE id = :lid"), {"lid": lid})).mappings().first()
        if row and row["client_id"] is not None:
            cid = int(row["client_id"])

    if lid is None and cid is not None:
        row = (await db.execute(
            text("SELECT id FROM leads WHERE client_id = :cid ORDER BY updated_at DESC NULLS LAST, id DESC LIMIT 1"),
            {"cid": cid},
        )).mappings().first()
        if row and row["id"] is not None:
            lid = int(row["id"])

    if cid is None and lid is None:
        return

    # 1. Contact & Address synchronization
    raw_name = changes.get("full_name") if "full_name" in changes else changes.get("name")
    raw_phone = changes.get("phone") if "phone" in changes else None
    raw_email = changes.get("email") if "email" in changes else None
    raw_address = changes.get("address") if "address" in changes else None
    raw_city = changes.get("city") if "city" in changes else None
    raw_zip = changes.get("zip") if "zip" in changes else None

    phone_fmt = (format_phone(str(raw_phone)) or str(raw_phone).strip()) if raw_phone is not None and str(raw_phone).strip() else None
    phone_norm = normalize_phone(str(raw_phone)) if raw_phone is not None and str(raw_phone).strip() else None

    # Update clients
    if cid is not None and source != "client":
        c_sets = []
        c_params: dict[str, Any] = {"cid": cid}
        if raw_name is not None and str(raw_name).strip():
            c_sets.append("full_name = :full_name")
            c_params["full_name"] = str(raw_name).strip()
        if phone_fmt is not None:
            c_sets.append("phone = :phone")
            c_params["phone"] = phone_fmt
            if phone_norm:
                c_sets.append("phone_normalized = :phone_norm")
                c_params["phone_norm"] = phone_norm
        if raw_email is not None:
            c_sets.append("email = :email")
            c_params["email"] = str(raw_email).strip()
        if raw_address is not None:
            c_sets.append("address = :address")
            c_params["address"] = str(raw_address).strip()
        if raw_city is not None:
            c_sets.append("city = :city")
            c_params["city"] = str(raw_city).strip()
        if raw_zip is not None:
            c_sets.append("zip = :zip")
            c_params["zip"] = str(raw_zip).strip()
        if c_sets:
            c_sets.append("updated_at = NOW()")
            await db.execute(text(f"UPDATE clients SET {', '.join(c_sets)} WHERE id = :cid"), c_params)

    # Update leads
    l_sets = []
    l_params: dict[str, Any] = {"cid": cid or -1, "lid": lid or -1}
    if raw_name is not None and str(raw_name).strip():
        l_sets.append("full_name = :full_name")
        l_params["full_name"] = str(raw_name).strip()
    if phone_fmt is not None:
        l_sets.append("phone = :phone")
        l_params["phone"] = phone_fmt
    if raw_email is not None:
        l_sets.append("email = :email")
        l_params["email"] = str(raw_email).strip()
    if raw_address is not None:
        l_sets.append("address = :address")
        l_params["address"] = str(raw_address).strip()
    if raw_city is not None:
        l_sets.append("city = :city")
        l_params["city"] = str(raw_city).strip()
    if raw_zip is not None:
        l_sets.append("zip = :zip")
        l_params["zip"] = str(raw_zip).strip()
    if l_sets:
        l_sets.append("updated_at = NOW()")
        await db.execute(
            text(f"UPDATE leads SET {', '.join(l_sets)} WHERE (client_id = :cid OR id = :lid)"),
            l_params,
        )

    # Update non-accepted/non-declined estimates (columns + proposal_data JSONB)
    has_contact_change = any(
        x is not None for x in (raw_name, phone_fmt, raw_email, raw_address, raw_city, raw_zip)
    )
    if has_contact_change:
        from app.services.proposal_contact_sync import sync_proposal_contacts

        await sync_proposal_contacts(db, client_id=cid, lead_id=lid, changes={
            "name": raw_name, "phone": phone_fmt, "email": raw_email,
            "address": raw_address, "city": raw_city, "zip": raw_zip,
        })
        e_sets = []
        e_params: dict[str, Any] = {"cid": cid or -1, "lid": lid or -1}
        if raw_name is not None and str(raw_name).strip():
            e_sets.append("customer_name = :customer_name")
            e_params["customer_name"] = str(raw_name).strip()
        if phone_fmt is not None:
            e_sets.append("customer_phone = :customer_phone")
            e_params["customer_phone"] = phone_fmt
        if raw_email is not None:
            e_sets.append("customer_email = :customer_email")
            e_params["customer_email"] = str(raw_email).strip()
        if raw_address is not None:
            e_sets.append("customer_address = :customer_address")
            e_params["customer_address"] = str(raw_address).strip()
        if raw_city is not None:
            e_sets.append("customer_city = :customer_city")
            e_params["customer_city"] = str(raw_city).strip()
        if raw_zip is not None:
            e_sets.append("customer_zip = :customer_zip")
            e_params["customer_zip"] = str(raw_zip).strip()
        if e_sets:
            e_sets.append("updated_at = NOW()")
            await db.execute(
                text(
                    f"UPDATE estimates SET {', '.join(e_sets)} "
                    "WHERE (client_id = :cid OR lead_id = :lid) "
                    "AND COALESCE(template_key, '') <> 'proposal_studio' "
                    "AND COALESCE(status, 'draft') NOT IN ('accepted', 'approved', 'declined')"
                ),
                e_params,
            )

        est_rows = (await db.execute(
            text(
                "SELECT id, proposal_data FROM estimates "
                "WHERE (client_id = :cid OR lead_id = :lid) "
                "AND COALESCE(template_key, '') <> 'proposal_studio' "
                "AND COALESCE(status, 'draft') NOT IN ('accepted', 'approved', 'declined')"
            ),
            {"cid": cid or -1, "lid": lid or -1},
        )).mappings().all()
        for erow in est_rows:
            pdata = erow["proposal_data"]
            if isinstance(pdata, str):
                try:
                    pdata = json.loads(pdata)
                except ValueError:
                    pdata = None
            if isinstance(pdata, dict):
                pdata_copy = dict(pdata)
                modified = False
                if isinstance(pdata_copy.get("client"), dict):
                    c_obj = dict(pdata_copy["client"])
                    if raw_name is not None and str(raw_name).strip():
                        c_obj["name"] = str(raw_name).strip()
                        modified = True
                    if phone_fmt is not None:
                        c_obj["phone"] = phone_fmt
                        modified = True
                    if raw_email is not None:
                        c_obj["email"] = str(raw_email).strip()
                        modified = True
                    if raw_address is not None:
                        c_obj["address"] = str(raw_address).strip()
                        modified = True
                    if raw_city is not None:
                        c_obj["city"] = str(raw_city).strip()
                        modified = True
                    if raw_zip is not None:
                        c_obj["zip"] = str(raw_zip).strip()
                        modified = True
                    pdata_copy["client"] = c_obj
                name_clean = str(raw_name).strip() if raw_name is not None and str(raw_name).strip() else None
                email_clean = str(raw_email).strip() if raw_email is not None else None
                addr_clean = str(raw_address).strip() if raw_address is not None else None
                city_clean = str(raw_city).strip() if raw_city is not None else None
                zip_clean = str(raw_zip).strip() if raw_zip is not None else None
                for k_map, val in (
                    ("customer_name", name_clean),
                    ("customerName", name_clean),
                    ("customer_phone", phone_fmt),
                    ("customerPhone", phone_fmt),
                    ("customer_email", email_clean),
                    ("customerEmail", email_clean),
                    ("customer_address", addr_clean),
                    ("customerAddress", addr_clean),
                    ("propertyAddress", addr_clean),
                    ("customer_city", city_clean),
                    ("customerCity", city_clean),
                    ("customer_zip", zip_clean),
                    ("customerZip", zip_clean),
                ):
                    if val is not None and k_map in pdata_copy:
                        pdata_copy[k_map] = val
                        modified = True
                if modified:
                    await db.execute(
                        text("UPDATE estimates SET proposal_data = CAST(:pdata AS jsonb), updated_at = NOW() WHERE id = :id"),
                        {"pdata": json.dumps(pdata_copy), "id": erow["id"]},
                    )

        # Update draft/sent/viewed contracts contract_data JSONB
        contract_rows = (await db.execute(
            text(
                "SELECT id, contract_data FROM contracts "
                "WHERE (client_id = :cid OR lead_id = :lid) "
                "AND COALESCE(status, 'draft') IN ('draft', 'sent', 'viewed', 'action_required')"
            ),
            {"cid": cid or -1, "lid": lid or -1},
        )).mappings().all()
        for crow in contract_rows:
            cdata = crow["contract_data"]
            if isinstance(cdata, str):
                try:
                    cdata = json.loads(cdata)
                except ValueError:
                    cdata = {}
            if isinstance(cdata, dict):
                cdata_copy = dict(cdata)
                c_mod = False
                if raw_name is not None and str(raw_name).strip():
                    cdata_copy["client_name"] = str(raw_name).strip()
                    if "clientName" in cdata_copy:
                        cdata_copy["clientName"] = str(raw_name).strip()
                    c_mod = True
                if phone_fmt is not None:
                    cdata_copy["client_phone"] = phone_fmt
                    if "clientPhone" in cdata_copy:
                        cdata_copy["clientPhone"] = phone_fmt
                    c_mod = True
                if raw_email is not None:
                    cdata_copy["client_email"] = str(raw_email).strip()
                    if "clientEmail" in cdata_copy:
                        cdata_copy["clientEmail"] = str(raw_email).strip()
                    c_mod = True
                if raw_address is not None or raw_city is not None or raw_zip is not None:
                    # Fetch latest address/city/zip from client or lead to form complete project_address
                    addr_val = str(raw_address).strip() if raw_address is not None else ""
                    city_val = str(raw_city).strip() if raw_city is not None else ""
                    zip_val = str(raw_zip).strip() if raw_zip is not None else ""
                    if cid is not None and (not addr_val or not city_val):
                        crow_addr = (await db.execute(
                            text("SELECT address, city, zip FROM clients WHERE id = :cid"),
                            {"cid": cid},
                        )).mappings().first()
                        if crow_addr:
                            addr_val = addr_val or (crow_addr["address"] or "")
                            city_val = city_val or (crow_addr["city"] or "")
                            zip_val = zip_val or (crow_addr["zip"] or "")
                    parts = [p for p in [addr_val, city_val, f"CA {zip_val}".strip() if zip_val else ""] if p]
                    if parts:
                        full_proj_addr = ", ".join(parts)
                        cdata_copy["project_address"] = full_proj_addr
                        if "property_address" in cdata_copy:
                            cdata_copy["property_address"] = addr_val or full_proj_addr
                        c_mod = True
                if c_mod:
                    await db.execute(
                        text("UPDATE contracts SET contract_data = CAST(:cdata AS jsonb), updated_at = NOW() WHERE id = :id"),
                        {"cdata": json.dumps(cdata_copy), "id": crow["id"]},
                    )

        # Update active jobs customer contact & address/city/zip
        j_sets = []
        j_params: dict[str, Any] = {"cid": cid or -1, "lid": lid or -1}
        if raw_name is not None and str(raw_name).strip():
            j_sets.append("customer_name = :customer_name")
            j_params["customer_name"] = str(raw_name).strip()
        if phone_fmt is not None:
            j_sets.append("customer_phone = :customer_phone")
            j_params["customer_phone"] = phone_fmt
        if raw_email is not None:
            j_sets.append("customer_email = :customer_email")
            j_params["customer_email"] = str(raw_email).strip()
        if raw_address is not None:
            j_sets.append("address = :address")
            j_params["address"] = str(raw_address).strip()
        if raw_city is not None:
            j_sets.append("city = :city")
            j_params["city"] = str(raw_city).strip()
        if raw_zip is not None:
            j_sets.append("zip = :zip")
            j_params["zip"] = str(raw_zip).strip()
        if j_sets:
            j_sets.append("updated_at = NOW()")
            await db.execute(
                text(
                    f"UPDATE jobs SET {', '.join(j_sets)} "
                    "WHERE (client_id = :cid OR lead_id = :lid) "
                    "AND COALESCE(status, '') NOT IN ('complete', 'completed', 'cancelled')"
                ),
                j_params,
            )

        # Update scheduled crm_calendar_events
        cal_sets = []
        cal_params: dict[str, Any] = {
            "cid": cid or -1,
            "lid": lid or -1,
            "lead_visit_id": f"lead-visit-{lid}" if lid else "",
        }
        if raw_name is not None and str(raw_name).strip():
            cal_sets.append("customer_name = :customer_name")
            cal_params["customer_name"] = str(raw_name).strip()
        if phone_fmt is not None:
            cal_sets.append("phone = :phone")
            cal_params["phone"] = phone_fmt
        if raw_email is not None:
            cal_sets.append("email = :email")
            cal_params["email"] = str(raw_email).strip()
        if raw_address is not None:
            cal_sets.append("address = :address")
            cal_params["address"] = str(raw_address).strip()
        if raw_city is not None:
            cal_sets.append("city = :city")
            cal_params["city"] = str(raw_city).strip()
        if cal_sets:
            cal_sets.append("updated_at = NOW()")
            async with db.begin_nested():
                await db.execute(
                    text(
                        f"UPDATE crm_calendar_events SET {', '.join(cal_sets)} "
                        "WHERE status != 'cancelled' AND ("
                        "  id = :lead_visit_id "
                        "  OR job_code IN (SELECT job_number FROM jobs WHERE client_id = :cid OR lead_id = :lid)"
                        ")"
                    ),
                    cal_params,
                )

    # 2. Roof & Property Specifications synchronization
    roof_sqf = changes.get("roof_sqf")
    roof_squares = changes.get("roof_squares")
    if roof_sqf is not None and roof_squares is None:
        try:
            roof_squares = round(float(roof_sqf) / 100.0, 2)
        except (ValueError, TypeError):
            roof_squares = None
    elif roof_squares is not None and roof_sqf is None:
        try:
            roof_sqf = round(float(roof_squares) * 100.0, 2)
        except (ValueError, TypeError):
            roof_sqf = None

    roof_type = changes.get("roof_type")
    roof_pitch = changes.get("roof_pitch")
    stories = changes.get("stories")
    hoa = changes.get("hoa")
    property_type = changes.get("property_type")

    stories_int: int | None = None
    if stories is not None and stories != "":
        if isinstance(stories, str):
            raw_st_clean = stories.strip()
            if raw_st_clean and not raw_st_clean.isdigit() and property_type is None:
                property_type = raw_st_clean
            m_st = re.match(r"^(\d+)", raw_st_clean)
            stories_int = int(m_st.group(1)) if m_st else 1
        else:
            try:
                stories_int = int(stories)
            except (ValueError, TypeError):
                stories_int = 1

    hoa_bool: bool | None = None
    if hoa is not None:
        if isinstance(hoa, str):
            hoa_bool = hoa.strip().lower() in ("true", "1", "yes", "hoa", "yes (hoa)")
        else:
            hoa_bool = bool(hoa)

    if cid is not None and source != "client":
        rc_sets = []
        rc_params: dict[str, Any] = {"cid": cid}
        if roof_sqf is not None:
            rc_sets.append("roof_sqf = :roof_sqf")
            rc_params["roof_sqf"] = int(round(float(roof_sqf)))
        if roof_type is not None:
            rc_sets.append("roof_type = :roof_type")
            rc_params["roof_type"] = str(roof_type)
        if stories_int is not None:
            rc_sets.append("stories = :stories")
            rc_params["stories"] = stories_int
        if hoa_bool is not None:
            rc_sets.append("hoa = :hoa")
            rc_params["hoa"] = hoa_bool
        if property_type is not None:
            rc_sets.append("property_type = :property_type")
            rc_params["property_type"] = str(property_type)
        if rc_sets:
            rc_sets.append("updated_at = NOW()")
            await db.execute(text(f"UPDATE clients SET {', '.join(rc_sets)} WHERE id = :cid"), rc_params)

    rl_sets = []
    rl_params: dict[str, Any] = {"cid": cid or -1, "lid": lid or -1}
    if roof_sqf is not None:
        rl_sets.append("roof_sqf = :roof_sqf")
        rl_params["roof_sqf"] = int(round(float(roof_sqf)))
    if roof_squares is not None:
        rl_sets.append("roof_squares = :roof_squares")
        rl_params["roof_squares"] = float(roof_squares)
    if roof_type is not None:
        rl_sets.append("roof_type = :roof_type")
        rl_params["roof_type"] = str(roof_type)
    if roof_pitch is not None:
        rl_sets.append("roof_pitch = :roof_pitch")
        rl_params["roof_pitch"] = str(roof_pitch)
    if stories_int is not None:
        rl_sets.append("stories = :stories")
        rl_params["stories"] = stories_int
    if rl_sets:
        rl_sets.append("updated_at = NOW()")
        await db.execute(
            text(f"UPDATE leads SET {', '.join(rl_sets)} WHERE (client_id = :cid OR id = :lid)"),
            rl_params,
        )

    re_sets = []
    re_params: dict[str, Any] = {"cid": cid or -1, "lid": lid or -1}
    if roof_squares is not None:
        re_sets.append("roof_squares = :roof_squares")
        re_params["roof_squares"] = float(roof_squares)
    if roof_type is not None:
        re_sets.append("material_type = :material_type")
        re_params["material_type"] = str(roof_type)
    if roof_pitch is not None:
        re_sets.append("roof_pitch = :roof_pitch")
        re_params["roof_pitch"] = str(roof_pitch)
    if stories_int is not None:
        re_sets.append("stories = :stories")
        re_params["stories"] = stories_int
    if re_sets:
        re_sets.append("updated_at = NOW()")
        await db.execute(
            text(
                f"UPDATE estimates SET {', '.join(re_sets)} "
                "WHERE (client_id = :cid OR lead_id = :lid) AND COALESCE(status, 'draft') = 'draft'"
            ),
            re_params,
        )

    # 3. Staff Assignment synchronization
    if "assigned_to_user_id" in changes or "assigned_to" in changes:
        uid = changes.get("assigned_to_user_id")
        uname = changes.get("assigned_to")
        if uid is not None and not uname:
            u_row = (await db.execute(text("SELECT name FROM users WHERE id = :uid"), {"uid": int(uid)})).mappings().first()
            if u_row:
                uname = u_row["name"]
        elif uname and uid is None:
            u_row = (await db.execute(
                text("SELECT id, name FROM users WHERE LOWER(name) = LOWER(:uname) LIMIT 1"),
                {"uname": str(uname).strip()},
            )).mappings().first()
            if u_row:
                uid = int(u_row["id"])
                uname = u_row["name"]

        if cid is not None and source != "client" and "assigned_to_user_id" in changes:
            await db.execute(
                text("UPDATE clients SET assigned_to_user_id = :uid, updated_at = NOW() WHERE id = :cid"),
                {"uid": int(uid) if uid is not None else None, "cid": cid},
            )
        await db.execute(
            text(
                "UPDATE leads SET assigned_to_user_id = :uid, assigned_to = :uname, updated_at = NOW() "
                "WHERE (client_id = :cid OR id = :lid)"
            ),
            {
                "uid": int(uid) if uid is not None else None,
                "uname": str(uname) if uname else None,
                "cid": cid or -1,
                "lid": lid or -1,
            },
        )
        await db.execute(
            text(
                "UPDATE jobs SET assigned_to_user_id = :uid, assigned_to = COALESCE(:uname, assigned_to), updated_at = NOW() "
                "WHERE (client_id = :cid OR lead_id = :lid) "
                "AND COALESCE(status, '') NOT IN ('complete', 'completed', 'cancelled')"
            ),
            {
                "uid": int(uid) if uid is not None else None,
                "uname": str(uname) if uname else None,
                "cid": cid or -1,
                "lid": lid or -1,
            },
        )


async def bulk_recalculate_all_client_stats(db: AsyncSession) -> int:
    """
    Computes lifetime revenue, job counts, active state, and 4-tier category
    for ALL clients in a single high-performance bulk update query.
    Replaces serial O(N) client iteration with an optimized single bulk statement.
    """
    bulk_sql = text("""
        WITH client_rev AS (
            SELECT 
                c.id as client_id,
                COALESCE(
                    NULLIF(
                        (
                            SELECT COALESCE(SUM(
                                CASE
                                    WHEN i.status = 'paid' THEN GREATEST(i.amount, COALESCE(p_sum.paid_amt, 0))
                                    ELSE COALESCE(p_sum.paid_amt, 0)
                                END
                            ), 0)
                            FROM invoices i
                            LEFT JOIN (
                                SELECT invoice_id, SUM(amount) as paid_amt
                                FROM payments
                                WHERE status = 'completed'
                                GROUP BY invoice_id
                            ) p_sum ON p_sum.invoice_id = i.id
                            WHERE (
                                i.job_id IN (SELECT j.id FROM jobs j WHERE j.client_id = c.id OR j.lead_id IN (SELECT l.id FROM leads l WHERE l.client_id = c.id))
                                OR i.estimate_id IN (SELECT e.id FROM estimates e WHERE e.client_id = c.id)
                                OR i.client_id = c.id
                            )
                        ), 0
                    ),
                    NULLIF(
                        (
                            SELECT COALESCE(SUM(j.contract_value), 0)
                            FROM jobs j
                            WHERE (j.client_id = c.id OR j.lead_id IN (SELECT l.id FROM leads l WHERE l.client_id = c.id))
                              AND COALESCE(j.status, '') != 'cancelled'
                        ), 0
                    ),
                    (
                        SELECT COALESCE(MAX(l.estimated_value), 0)
                        FROM leads l
                        WHERE l.client_id = c.id
                          AND l.status != 'lost'
                          AND (
                              l.status IN ('won', 'closed_won', 'completed')
                              OR l.contract_signed_at IS NOT NULL
                              OR l.pipeline_stage IN ('stage_5_completion_followup', 'contract_signed', 'active_jobs', 'job_completed', 'completed', 'closed_won')
                          )
                    ),
                    0
                ) as total_rev
            FROM clients c
        ),
        client_jobs AS (
            SELECT 
                c.id as client_id,
                COUNT(j.id) as total_jobs,
                COUNT(CASE WHEN j.status NOT IN ('complete', 'completed', 'cancelled') THEN 1 END) as active_jobs
            FROM clients c
            LEFT JOIN jobs j ON (j.client_id = c.id OR j.lead_id IN (SELECT l.id FROM leads l WHERE l.client_id = c.id))
            GROUP BY c.id
        ),
        client_leads AS (
            SELECT 
                c.id as client_id,
                COUNT(CASE WHEN l.status IN ('won', 'closed_won', 'completed') OR l.contract_signed_at IS NOT NULL OR l.pipeline_stage IN ('stage_5_completion_followup', 'contract_signed', 'active_jobs', 'job_completed', 'completed', 'closed_won') THEN 1 END) as won_leads,
                COUNT(CASE WHEN l.pipeline_stage = 'active_jobs' AND l.status != 'lost' THEN 1 END) as active_stage_leads,
                COUNT(CASE WHEN l.status = 'lost' THEN 1 END) as lost_leads,
                COUNT(CASE WHEN l.status != 'lost' THEN 1 END) as active_leads,
                COUNT(CASE WHEN l.status != 'lost' AND (
                    l.site_visit_scheduled_at IS NOT NULL
                    OR l.status IN ('estimate_scheduled', 'site_visit_scheduled', 'inspected', 'contacted')
                    OR l.pipeline_stage IN (
                        'stage_2_site_visit', 'stage_3_estimate_drafting',
                        'initial_call', 'contacted', 'estimate_scheduled',
                        'inspection_scheduled', 'est_scheduled',
                        'inspection_completed', 'estimate_building'
                    )
                ) THEN 1 END) as inspections_count,
                COUNT(CASE WHEN l.status != 'lost' AND (
                    l.proposal_sent_at IS NOT NULL
                    OR l.status IN ('estimate_sent', 'quoted', 'follow_up', 'contract_sent')
                    OR l.pipeline_stage IN (
                        'stage_4_proposal_review', 'stage_4_closing',
                        'estimate_sent', 'est_sent', 'follow_up', 'contract_sent'
                    )
                ) THEN 1 END) as proposals_count
            FROM clients c
            LEFT JOIN leads l ON l.client_id = c.id
            GROUP BY c.id
        )
        UPDATE clients c
        SET 
            total_revenue = cr.total_rev,
            total_jobs_count = cj.total_jobs,
            updated_at = NOW(),
            client_category = CASE
                WHEN (cj.active_jobs > 0 OR cl.active_stage_leads > 0 OR cj.total_jobs > 0 OR cr.total_rev > 0 OR cl.won_leads > 0) THEN 'existing_client'
                WHEN (cl.lost_leads > 0 AND cl.active_leads = 0) OR (c.lost_reason IS NOT NULL AND cl.active_leads = 0) THEN 'lost_lead'
                WHEN (cl.inspections_count > 0 OR cl.proposals_count > 0 OR c.status IN ('active_job', 'opportunity') OR c.client_category = 'new_client') THEN 'new_client'
                ELSE 'lead'
            END,
            status = CASE
                WHEN (cj.active_jobs > 0 OR cl.active_stage_leads > 0 OR cj.total_jobs > 0 OR cr.total_rev > 0 OR cl.won_leads > 0) THEN 
                    CASE WHEN (cj.active_jobs > 0 OR cl.active_stage_leads > 0 OR (c.status = 'active_job' AND cj.total_jobs = 0)) THEN 'active_job' WHEN cj.total_jobs > 1 THEN 'repeat' ELSE 'completed' END
                WHEN (cl.lost_leads > 0 AND cl.active_leads = 0) OR (c.lost_reason IS NOT NULL AND cl.active_leads = 0) THEN 'lost'
                WHEN (cl.inspections_count > 0 OR cl.proposals_count > 0 OR c.status IN ('active_job', 'opportunity') OR c.client_category = 'new_client') THEN
                    CASE WHEN c.status = 'active_job' THEN 'active_job' ELSE 'opportunity' END
                ELSE 'lead'
            END
        FROM client_rev cr, client_jobs cj, client_leads cl
        WHERE c.id = cr.client_id AND c.id = cj.client_id AND c.id = cl.client_id
    """)
    res = await db.execute(bulk_sql)
    return res.rowcount or 0

async def auto_heal_dataflow_sync(db: AsyncSession) -> dict[str, Any]:
    """
    Automated system integrity scan and repair routine.
    """
    # 1. Link unlinked leads
    unlinked_leads = (await db.execute(text("""
        SELECT id, full_name, phone, email, address, city, zip, service_type, notes
        FROM leads WHERE client_id IS NULL AND (phone IS NOT NULL OR email IS NOT NULL)
    """))).mappings().all()

    leads_healed = 0
    for l in unlinked_leads:
        cid = await find_or_create_client(db, dict(l))
        await db.execute(text("UPDATE leads SET client_id = :cid WHERE id = :lid"), {"cid": cid, "lid": l["id"]})
        leads_healed += 1

    # 2. Link jobs client_id via lead_id
    await db.execute(text("""
        UPDATE jobs j
        SET client_id = l.client_id
        FROM leads l
        WHERE j.lead_id = l.id AND j.client_id IS NULL AND l.client_id IS NOT NULL
    """))

    # 3. Link estimates client_id
    await db.execute(text("""
        UPDATE estimates e
        SET client_id = COALESCE(
            (SELECT client_id FROM leads l WHERE l.id = e.lead_id),
            (SELECT client_id FROM jobs j WHERE j.estimate_id = e.id)
        )
        WHERE e.client_id IS NULL
    """))

    # 4. Link invoices client_id
    await db.execute(text("""
        UPDATE invoices i
        SET client_id = (SELECT client_id FROM jobs j WHERE j.id = i.job_id)
        WHERE i.client_id IS NULL AND i.job_id IS NOT NULL
    """))

    # 5. Link warranties client_id
    await db.execute(text("""
        UPDATE warranties w
        SET client_id = COALESCE(
            (SELECT client_id FROM jobs j WHERE j.id = w.job_id),
            (SELECT client_id FROM leads l WHERE l.id = w.lead_id)
        )
        WHERE w.client_id IS NULL
    """))

    # 6. Align pipeline stage 5 for completed jobs
    await db.execute(text("""
        UPDATE leads l
        SET pipeline_stage = 'stage_5_completion_followup',
            status = 'won',
            job_completed_at = COALESCE(l.job_completed_at, j.updated_at, NOW())
        FROM jobs j
        WHERE j.lead_id = l.id AND j.status IN ('complete', 'completed') AND (l.pipeline_stage != 'stage_5_completion_followup' OR l.status != 'won')
    """))

    # 7. Recalculate stats for all clients in single bulk query
    updated_clients = await bulk_recalculate_all_client_stats(db)

    return {
        "leads_healed": leads_healed,
        "clients_recalculated": updated_clients,
        "status": "healthy"
    }

