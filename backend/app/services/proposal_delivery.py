"""Durable idempotent email attempts. Database sessions close before provider I/O."""

import base64
import hashlib
import json
from datetime import UTC, datetime, timedelta
from html import escape
from uuid import uuid4

import httpx
from sqlalchemy import select, text

from app.core.config import settings
from app.models.proposal_publication import ProposalDelivery
from app.services.proposal_documents import ProposalConflictError

PROVIDER_ERROR_STATUS = 500
UNCERTAIN_PROVIDER_STATUS = {408, 409, 425}


def delivery_message(request, document, publication, artifact):
    url = settings.PUBLIC_WEBSITE_URL.rstrip("/") + "/proposal/" + publication.token
    company = escape(document.company.name)
    message = escape(request.message).replace("\n", "<br>")
    return {
        "from": settings.RESEND_FROM_EMAIL,
        "to": [request.recipient],
        "subject": request.subject or f"{document.company.name}: {document.title}",
        "html": (
            f"<h1>{escape(document.title)}</h1><p>Hello {escape(document.customer.name)},</p>"
            f"<p>{message}</p><p>Your proposal from {company} is attached.</p>"
            f'<p><a href="{escape(url, quote=True)}">Review your proposal and options</a></p>'
            f"<p>Proposal revision {publication.revision}. {company}</p>"
        ),
        "pdfSha256": artifact.pdf_sha256,
        "filename": f"RiseUp_Proposal_r{publication.revision}.pdf",
    }


def delivery_fingerprint(publication_id, request):
    value = {
        "publicationId": str(publication_id),
        "recipient": request.recipient,
        "subject": request.subject,
        "message": request.message,
    }
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


async def reserve_delivery(db, publication, request, actor_id, message):
    await db.execute(
        text("SELECT pg_advisory_xact_lock(1718815610,hashtext(:key))"),
        {"key": f"{actor_id}/{request.requestId}"},
    )
    previous = await db.scalar(
        select(ProposalDelivery)
        .where(
            ProposalDelivery.owner_id == actor_id,
            ProposalDelivery.request_token == request.requestId,
        )
        .with_for_update()
    )
    fingerprint = delivery_fingerprint(publication.id, request)
    now = datetime.now(UTC)
    if previous is not None:
        if previous.fingerprint != fingerprint:
            message = "This send token already identifies a different message"
            raise ProposalConflictError(message)
        if previous.status == "sent":
            return previous, False
        if now - previous.created_at >= timedelta(hours=24):
            message = (
                "Check provider delivery history before sending again; the retry window expired"
            )
            raise ProposalConflictError(message)
        if previous.status == "pending" and now - previous.attempted_at < timedelta(seconds=60):
            return previous, False
        previous.status, previous.error_code, previous.attempted_at = "pending", None, now
        await db.flush()
        return previous, True
    row = ProposalDelivery(
        id=uuid4(),
        publication_id=publication.id,
        owner_id=actor_id,
        request_token=request.requestId,
        fingerprint=fingerprint,
        message=message,
        status="pending",
        attempted_at=now,
    )
    db.add(row)
    await db.flush()
    return row, True


async def send_proposal_message(identifier, message, pdf):
    if not settings.RESEND_API_KEY:
        return "failed", None, "provider_not_configured"
    if hashlib.sha256(pdf).hexdigest() != message["pdfSha256"]:
        return "failed", None, "attachment_fingerprint_mismatch"
    payload = {name: message[name] for name in ("from", "to", "subject", "html")}
    payload["attachments"] = [
        {"filename": message["filename"], "content": base64.b64encode(pdf).decode("ascii")}
    ]
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                "https://api.resend.com/emails",
                json=payload,
                headers={
                    "Authorization": f"Bearer {settings.RESEND_API_KEY}",
                    "Idempotency-Key": f"proposal/{identifier}",
                },
            )
    except (httpx.HTTPError, ValueError):
        return "unknown", None, "provider_response_uncertain"
    try:
        provider_id = response.json().get("id")
    except (ValueError, AttributeError):
        provider_id = None
    if response.is_success and isinstance(provider_id, str):
        return "sent", provider_id, None
    # A malformed successful response is uncertain; do not offer a fresh-send reset.
    uncertain = (
        response.is_success
        or response.status_code >= PROVIDER_ERROR_STATUS
        or response.status_code in UNCERTAIN_PROVIDER_STATUS
    )
    status = "unknown" if uncertain else "failed"
    return status, None, f"provider_http_{response.status_code}"


def delivery_receipt(row):
    return {
        "id": str(row.id),
        "status": row.status,
        "providerId": row.provider_id,
        "errorCode": row.error_code,
        "revisionPublicationId": str(row.publication_id),
    }
