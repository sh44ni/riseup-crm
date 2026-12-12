"""Preserve proposal delivery pipeline, reminders, activities and client statistics."""

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import text

from app.services.proposal_business import selected_business_snapshot
from app.services.proposal_publications import active_publication_revision
from app.services.reminders import schedule_follow_up_reminder
from app.services.sync import recalculate_client_stats


async def mark_proposal_shared(db, publication, document, actor):
    active = await active_publication_revision(db, publication.estimate_id)
    if active is not None and active > publication.revision:
        return
    _selected, business = selected_business_snapshot(document)
    updated = await db.execute(
        text("""
        UPDATE estimates SET status='sent',sent_at=NOW(),viewed_at=NULL,access_token=:token,
            total=:total,version=:revision,updated_at=NOW()
        WHERE id=:id AND status NOT IN ('accepted','approved')
    """),
        {
            "id": publication.estimate_id,
            "token": publication.token,
            "total": Decimal(business["totalCents"]) / 100,
            "revision": document.revision,
        },
    )
    if not updated.rowcount:
        return
    if document.customer.leadId is not None:
        result = await db.execute(
            text("""
            UPDATE leads SET status='estimate_sent',pipeline_stage='estimate_sent',
                proposal_sent_at=NOW(),stage_entered_at=NOW(),estimated_value=:total,
                updated_at=NOW() WHERE id=:id AND status NOT IN ('won','closed_won','completed')
        """),
            {"id": document.customer.leadId, "total": Decimal(business["totalCents"]) / 100},
        )
        if result.rowcount:
            await schedule_follow_up_reminder(
                db,
                lead_id=document.customer.leadId,
                due_at=datetime.now(UTC) + timedelta(hours=24),
                title="Follow up on shared proposal",
                description=f"Review the response to proposal revision {document.revision}.",
                created_by_user_id=actor["id"],
                client_id=document.customer.clientId,
            )
    await db.execute(
        text("""
        INSERT INTO activities (entity_type,entity_id,client_id,activity_type,
            title,description,performed_by)
        VALUES ('estimate',:id,:client,'proposal_shared','Proposal shared',:description,:actor)
    """),
        {
            "id": publication.estimate_id,
            "client": document.customer.clientId,
            "description": (
                f"Customer link created for revision {document.revision}; "
                f"amount ${Decimal(business['totalCents']) / 100:,.2f}."
            ),
            "actor": actor.get("name") or "Staff",
        },
    )
    if document.customer.clientId is not None:
        await recalculate_client_stats(db, document.customer.clientId)


async def record_proposal_acceptance(db, acceptance, job):
    await db.execute(
        text("""
        INSERT INTO activities (entity_type,entity_id,client_id,activity_type,
            title,description,performed_by)
        VALUES ('estimate',:id,:client,'proposal_accepted','Proposal accepted',
            :description,'Customer')
    """),
        {
            "id": acceptance.estimate_id,
            "client": acceptance.client_id,
            "description": (
                f"{acceptance.signature_name} accepted revision {acceptance.revision} "
                f"for ${Decimal(acceptance.total_cents) / 100:,.2f}. Job {job['job_number']}."
            ),
        },
    )
