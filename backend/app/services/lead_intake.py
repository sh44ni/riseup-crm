"""Durable intake receipts, independently of classification or lead creation."""

import hashlib
import json
import re
import time
from dataclasses import dataclass
from typing import Literal
from uuid import UUID, uuid4

from fastapi import HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import text

from app.core.audit import get_client_ip
from app.utils.formatting import format_person_name
from app.utils.phone import format_us_phone

MAX_NAME_LENGTH = 200
PHONE_WITH_COUNTRY_LENGTH = 11
MAX_EMAIL_LENGTH = 254
MAX_SUBMISSION_BYTES = 65536


class SubmissionAccepted(BaseModel):
    ok: bool = True
    submissionId: UUID
    status: Literal["received"] = "received"


@dataclass
class ContactFields:
    full_name: str
    phone: str
    email: str | None


def normalize_contact(body: dict) -> ContactFields:
    name = body.get("fullName") or body.get("name")
    phone = body.get("phone")
    if not isinstance(name, str) or not name.strip() or len(name) > MAX_NAME_LENGTH:
        raise HTTPException(422, "Please enter your name.")
    digits = re.sub(r"\D", "", phone) if isinstance(phone, str) else ""
    if len(digits) == PHONE_WITH_COUNTRY_LENGTH and digits.startswith("1"):
        digits = digits[1:]
    if not re.fullmatch(r"[2-9]\d{2}[2-9]\d{6}", digits):
        raise HTTPException(422, "Please enter a valid 10-digit phone number, including area code.")
    email = body.get("email")
    if email is not None and not isinstance(email, str):
        raise HTTPException(422, "Please enter a valid email address.")
    email = (email or "").strip().lower() or None
    if email and (
        len(email) > MAX_EMAIL_LENGTH or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email)
    ):
        raise HTTPException(422, "Please enter a valid email address.")
    return ContactFields(format_person_name(name.strip()), format_us_phone(digits), email)


TEXT_FIELDS = (
    "address",
    "city",
    "state",
    "zip",
    "zipCode",
    "serviceType",
    "service_type",
    "subject",
    "message",
    "notes",
    "formType",
    "form_type",
    "leadSource",
    "lead_source",
    "leadSourceDetail",
    "lead_source_detail",
)
NUMBER_FIELDS = (
    "estimated_value",
    "estimatedValue",
    "roofSqf",
    "roof_sqf",
    "sqft",
    "low",
    "high",
    "monthly",
)


def clean_payload(body: dict) -> dict:
    fields = normalize_contact(body)
    result = {"fullName": fields.full_name, "phone": fields.phone, "email": fields.email}
    for key in TEXT_FIELDS:
        value = body.get(key)
        if isinstance(value, str):
            result[key] = value.strip() if key in ("message", "notes") else value.strip()[:512]
    for key in NUMBER_FIELDS:
        value = body.get(key)
        if isinstance(value, (int, float)) and not isinstance(value, bool):
            result[key] = value
    attribution = body.get("attribution")
    if isinstance(attribution, dict):
        # Preserve the existing first/last-touch structure, with bounded scalar data.
        result["attribution"] = {
            k: {str(a)[:64]: str(b)[:512] for a, b in v.items() if isinstance(b, (str, int, float))}
            for k, v in attribution.items()
            if k in ("firstTouch", "lastTouch") and isinstance(v, dict)
        }
        for key in ("sessionId", "visitorId"):
            if isinstance(attribution.get(key), str):
                result["attribution"][key] = attribution[key][:128]
    try:
        json.dumps(result, allow_nan=False)
    except ValueError as exc:
        raise HTTPException(422, "Please check the submitted values.") from exc
    return result


async def enqueue_submission(db, request: Request, kind: str):
    raw = await request.body()
    if len(raw) > MAX_SUBMISSION_BYTES:
        raise HTTPException(413, "The inquiry is too long. Please shorten the message.")
    try:
        body = json.loads(raw)
    except (ValueError, UnicodeDecodeError) as exc:
        raise HTTPException(400, "Invalid request.") from exc
    if not isinstance(body, dict):
        raise HTTPException(400, "Invalid request.")
    payload = clean_payload(body)
    from app.services.lead_signals import extract_signals
    from app.services.panther_recording import add_event, capture_conversation

    conversation = await capture_conversation(db, body)
    context = {
        "ip": get_client_ip(request),
        "userAgent": request.headers.get("user-agent", "")[:500],
        "referer": request.headers.get("referer", "/")[:1024],
        "signals": extract_signals(body, payload),
    }
    conversation_id = conversation.id if conversation else None
    fingerprint = hashlib.sha256(
        json.dumps(
            {"kind": kind, "payload": payload, "conversation": str(conversation_id)}, sort_keys=True
        ).encode()
    ).hexdigest()
    supplied = body.get("submissionKey")
    try:
        key = str(UUID(supplied)) if isinstance(supplied, str) else None
    except ValueError as exc:
        raise HTTPException(422, "Invalid submission reference.") from exc
    key = (
        ("panther:" + str(conversation_id))
        if conversation
        else (
            "form:" + key if key else "legacy:" + fingerprint + ":" + str(int(time.time() // 900))
        )
    )
    await db.execute(
        text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": "intake-key:" + key}
    )
    await db.execute(
        text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": "intake:" + fingerprint}
    )
    existing = (
        (
            await db.execute(
                text("SELECT id,request_hash FROM lead_intakes WHERE submission_key=:key"),
                {"key": key},
            )
        )
        .mappings()
        .first()
    )
    if existing:
        if existing["request_hash"] != fingerprint and not conversation:
            raise HTTPException(
                409, "This submission reference was already used. Please reopen the form."
            )
        return SubmissionAccepted(submissionId=existing["id"])
    # Missing or reset browser state must not duplicate a saved submission on retry.
    existing = await db.scalar(
        text(
            """
            SELECT id FROM lead_intakes WHERE request_hash=:hash AND created_at>NOW()-INTERVAL
            '15 minutes' ORDER BY created_at DESC LIMIT 1
        """
        ),
        {"hash": fingerprint},
    )
    if existing:
        return SubmissionAccepted(submissionId=existing)
    identifier = uuid4()
    await db.execute(
        text("""
            INSERT INTO
            lead_intakes(id,submission_key,request_hash,kind,payload,context,conversation_id)
            VALUES(:id,:key,:hash,:kind,CAST(:payload AS JSONB),CAST(:context AS
            JSONB),:conversation)
        """),
        {
            "id": identifier,
            "key": key,
            "hash": fingerprint,
            "kind": kind,
            "payload": json.dumps(payload),
            "context": json.dumps(context),
            "conversation": conversation_id,
        },
    )
    if conversation and not conversation.lead_id:
        conversation.lead_outcome = "screening_pending"
        conversation.capture_failed_at = None
        add_event(db, conversation, "submission_received")
    await db.commit()
    return SubmissionAccepted(submissionId=identifier)


async def request_received(db, conversation_id):
    row = (
        await db.execute(
            text(
                """SELECT id FROM lead_intakes WHERE conversation_id=:id
                ORDER BY created_at DESC LIMIT 1"""
            ),
            {"id": conversation_id},
        )
    ).first()
    return {"submissionId": str(row.id)} if row else None
