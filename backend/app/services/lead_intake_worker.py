"""Database-backed queue with renewable ownership, atomic promotion, and notification outbox."""

import asyncio
import json
import os
from uuid import uuid4

from sqlalchemy import select, text
from starlette.requests import Request

from app.core.database import async_session_factory
from app.core.logger import get_logger
from app.models.panther import PantherConversation, PantherTurn
from app.services.lead_classifier import MODEL, Decision, classify
from app.services.lead_signals import RULES_MODEL, deterministic_decision
from app.services.panther_recording import add_event, lock_capture_identity

logger = get_logger(__name__)
MAX_CLASSIFICATION_ATTEMPTS = 2


async def claim_one(factory=async_session_factory):
    lease = uuid4()
    async with factory() as db:
        row = (
            (
                await db.execute(
                    text("""WITH candidate AS (
            SELECT id FROM lead_intakes WHERE
              (state='received' AND next_attempt_at<=NOW()) OR
              (state='processing' AND lease_until<NOW())
            ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
            UPDATE lead_intakes SET state='processing',lease_id=:lease,
              lease_until=NOW()+INTERVAL '90 seconds',attempts=attempts+1,updated_at=NOW()
            WHERE id=(SELECT id FROM candidate) RETURNING *"""),
                    {"lease": lease},
                )
            )
            .mappings()
            .first()
        )
        await db.commit()
        return dict(row) if row else None


def synthetic_request(context):
    headers = [
        (b"referer", context.get("referer", "/").encode("latin-1", "replace")),
        (b"user-agent", context.get("userAgent", "").encode("latin-1", "replace")),
    ]
    return Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/internal/intake",
            "headers": headers,
            "client": (context.get("ip") or "127.0.0.1", 0),
            "scheme": "https",
            "server": ("riseuprac.com", 443),
            "query_string": b"",
        }
    )


async def _resolve_decision(row, context, classifier, factory) -> tuple[Decision, str]:
    if row["conversation_id"]:
        async with factory() as db:
            turns = (
                await db.scalars(
                    select(PantherTurn)
                    .where(PantherTurn.conversation_id == row["conversation_id"])
                    .order_by(PantherTurn.created_at.desc())
                    .limit(12)
                )
            ).all()
            context["conversation"] = [
                {"visitor": t.user_text[:2000], "assistant": (t.assistant_text or "")[:1000]}
                for t in reversed(turns)
            ]
    if row.get("restored_at"):
        return (
            Decision(
                route="lead", reason_code="service_request", reason="Approved to Leads by the team."
            ),
            MODEL,
        )
    rule_decision = deterministic_decision(row["payload"], context)
    if rule_decision is not None:
        return rule_decision, RULES_MODEL
    return await classifier(row["payload"], context), MODEL


async def _record_spam(db, row, conversation, decision, model):
    context = row["context"]
    spam_id = await db.scalar(
        text("""
            INSERT INTO spam_attempts(block_reason, block_detail, form_type,
            ip_address, user_agent, page_referer, payload_snapshot, submitted_at)
            VALUES('ai_screening', :reason, :kind, :ip, :agent, :referer,
            CAST(:payload AS JSONB), NOW()) RETURNING id
        """),
        {
            "reason": decision.reason,
            "kind": str(row["payload"].get("formType", row["kind"]))[:64],
            "ip": context.get("ip"),
            "agent": context.get("userAgent"),
            "referer": context.get("referer"),
            "payload": json.dumps(row["payload"]),
        },
    )
    await db.execute(
        text("""
            UPDATE lead_intakes SET state='spam', spam_attempt_id=:spam,
            review_required=FALSE, reason_code=:code, reason=:reason, model=:model,
            lease_id=NULL, lease_until=NULL, updated_at=NOW() WHERE id=:id
        """),
        {
            "id": row["id"],
            "spam": spam_id,
            "code": decision.reason_code,
            "reason": decision.reason,
            "model": model,
        },
    )
    if conversation and not conversation.lead_id:
        conversation.lead_outcome = "spam_filtered"
        conversation.capture_failed_at = None
        add_event(db, conversation, "spam_filtered")


async def _record_review(db, row, conversation, decision, model):
    await db.execute(
        text("""
            UPDATE lead_intakes SET state='review', review_required=TRUE,
            reason_code=:code, reason=:reason, model=:model, lease_id=NULL,
            lease_until=NULL, updated_at=NOW() WHERE id=:id
        """),
        {
            "id": row["id"],
            "code": decision.reason_code,
            "reason": decision.reason,
            "model": model,
        },
    )
    if conversation and not conversation.lead_id:
        conversation.lead_outcome = "review_required"
        conversation.capture_failed_at = None
        add_event(db, conversation, "screening_review")


async def _promote_lead(db, row, conversation, decision, model):
    from app.api.public.contact import persist_contact_submission
    from app.api.public.estimate import persist_estimate_submission

    context = row["context"]
    await lock_capture_identity(db, row["payload"]["phone"])
    persist = (
        persist_contact_submission
        if row["kind"] == "contact"
        else persist_estimate_submission
    )
    receipt = await persist(
        row["payload"], synthetic_request(context), db, conversation=conversation
    )
    lead_id = receipt["leadId"]
    if not receipt.get("merged"):
        from urllib.parse import urlsplit

        from app.models.analytics import AnalyticsEvent

        attribution = row["payload"].get("attribution", {})
        touch = attribution.get("lastTouch") or attribution.get("firstTouch") or {}
        db.add(
            AnalyticsEvent(
                session_id=attribution.get("sessionId") or "intake:" + str(row["id"]),
                event_type="ai_lead_captured"
                if conversation
                else "contact_submit"
                if row["kind"] == "contact"
                else "estimate_submit",
                page_path=urlsplit(context.get("referer", "/")).path or "/",
                element="approved_lead_intake",
                label=str(row["id"]),
                utm_source=touch.get("utmSource"),
                utm_medium=touch.get("utmMedium"),
                utm_campaign=touch.get("utmCampaign"),
                utm_content=(touch.get("utmContent") or "")[:128] or None,
                utm_term=(touch.get("utmTerm") or "")[:128] or None,
                landing_page=(touch.get("landingPage") or "")[:512] or None,
            )
        )
    await db.execute(
        text(
            """UPDATE leads SET ai_review_status=:status, ai_review_reason=:reason
            WHERE id=:id"""
        ),
        {"id": lead_id, "status": "verified", "reason": decision.reason},
    )
    notification = {
        **row["payload"],
        "leadId": lead_id,
        "merged": receipt.get("merged", False),
        "estimatedValue": receipt.get("estimatedValue"),
    }
    await db.execute(
        text("""
            UPDATE lead_intakes SET state='leads', lead_id=:lead, is_merged=:merged,
            review_required=FALSE, reason_code=:code, reason=:reason, model=:model,
            lease_id=NULL, lease_until=NULL, updated_at=NOW(),
            notification_state='pending', notification_payload=CAST(:notification AS
            JSONB) WHERE id=:id
        """),
        {
            "id": row["id"],
            "lead": lead_id,
            "merged": receipt.get("merged", False),
            "code": decision.reason_code,
            "reason": decision.reason,
            "model": model,
            "notification": json.dumps(notification),
        },
    )


async def process_one(row, *, classifier=classify, factory=async_session_factory):
    context = dict(row["context"])
    decision, decision_model = await _resolve_decision(row, context, classifier, factory)
    async with factory() as db:
        current = (
            (
                await db.execute(
                    text("SELECT * FROM lead_intakes WHERE id=:id FOR UPDATE"), {"id": row["id"]}
                )
            )
            .mappings()
            .one()
        )
        if current["state"] != "processing" or current["lease_id"] != row["lease_id"]:
            return False
        if (
            decision.reason_code == "ai_unavailable"
            and current["attempts"] < MAX_CLASSIFICATION_ATTEMPTS
        ):
            await db.execute(
                text(
                    """
                    UPDATE lead_intakes SET state='received', reason_code='ai_unavailable',
                    reason=:reason, lease_id=NULL, lease_until=NULL,
                    next_attempt_at=NOW()+INTERVAL '5 seconds', updated_at=NOW() WHERE id=:id
                """
                ),
                {"id": row["id"], "reason": decision.reason},
            )
            await db.commit()
            return False
        conversation = (
            await db.scalar(
                select(PantherConversation)
                .where(PantherConversation.id == row["conversation_id"])
                .with_for_update()
            )
            if row["conversation_id"]
            else None
        )
        if decision.route == "spam":
            await _record_spam(db, row, conversation, decision, decision_model)
        elif decision.route == "review":
            await _record_review(db, row, conversation, decision, decision_model)
        else:
            await _promote_lead(db, row, conversation, decision, decision_model)
        await db.commit()
    # Cache failure must not turn an already committed promotion into a failed intake.
    try:
        from app.core.redis import invalidate_dashboard_cache

        await asyncio.wait_for(invalidate_dashboard_cache(), timeout=2)
    except (TimeoutError, RuntimeError):
        logger.debug("Dashboard cache refresh deferred")
    return True


async def notify_one(factory=async_session_factory):
    lease = uuid4()
    async with factory() as db:
        row = (
            (
                await db.execute(
                    text("""
                        WITH candidate AS ( SELECT id FROM lead_intakes WHERE state='leads'
                        AND notification_attempts<6 AND notification_retry_at<=NOW() AND
                        (notification_state='pending' OR (notification_state='sending' AND
                        notification_until<NOW())) ORDER BY created_at FOR UPDATE SKIP LOCKED
                        LIMIT 1) UPDATE lead_intakes SET notification_state='sending',
                        notification_lease=:lease, notification_until=NOW()+INTERVAL '90
                        seconds', notification_attempts=notification_attempts+1 WHERE
                        id=(SELECT id FROM candidate) RETURNING id, notification_payload
                    """),
                    {"lease": lease},
                )
            )
            .mappings()
            .first()
        )
        await db.commit()
    if not row:
        return False
    from app.services.email_service import (
        send_customer_welcome_inquiry_email,
        send_internal_lead_alert_email,
    )

    p = row["notification_payload"]
    identifier = str(row["id"])
    service = p.get("serviceType") or p.get("service_type") or p.get("subject") or "Roofing inquiry"
    notes = p.get("notes") or p.get("message") or ""
    ok = True
    if os.environ.get("LEAD_INTAKE_NOTIFICATIONS_ENABLED", "true").lower() == "false":
        ok = True
    else:
        if p.get("email"):
            response = await send_customer_welcome_inquiry_email(
                to_email=p["email"],
                customer_name=p["fullName"],
                service_type=service,
                city_or_address=", ".join(v for v in [p.get("address"), p.get("city")] if v)
                or "San Diego County",
                custom_message=notes,
                form_type=p.get("formType", "contact"),
                idempotency_key="intake-" + identifier + "-customer",
            )
            ok = bool(response.get("success"))
        response = await send_internal_lead_alert_email(
            lead_id=p["leadId"],
            customer_name=p["fullName"],
            phone=p["phone"],
            email=p.get("email"),
            address=p.get("address"),
            city=p.get("city"),
            service_type=service,
            notes=notes,
            estimated_value=p.get("estimatedValue"),
            source_detail=p.get("leadSourceDetail")
            or "Website inquiry" + (" (additional inquiry)" if p.get("merged") else ""),
            idempotency_key="intake-" + identifier + "-team",
        )
        ok = ok and bool(response.get("success"))
    async with factory() as db:
        await db.execute(
            text("""
                UPDATE lead_intakes SET notification_state=:state,notification_until=NULL,
                notification_retry_at=NOW()+INTERVAL '5 minutes' WHERE id=:id AND
                notification_lease=:lease
            """),
            {"id": row["id"], "lease": lease, "state": "sent" if ok else "pending"},
        )
        await db.commit()
    return True


async def run_worker():
    while True:
        row = None
        try:
            row = await claim_one()
            if row:
                await process_one(row)
            await notify_one()
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001 — durable jobs must survive operational failures
            logger.warning("Lead intake worker will retry (%s)", type(exc).__name__)
            if row:
                async with async_session_factory() as db:
                    await db.execute(
                        text("""
                            UPDATE lead_intakes SET state='received',
                            reason_code='processing_delayed', reason='Processing delayed;
                            submission retained.', next_attempt_at=NOW()+INTERVAL '30
                            seconds', lease_id=NULL, lease_until=NULL WHERE id=:id AND
                            lease_id=:lease AND state='processing'
                        """),
                        {"id": row["id"], "lease": row["lease_id"]},
                    )
                    await db.commit()
        await asyncio.sleep(2)
