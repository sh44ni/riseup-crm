"""Scoped AI intake review and idempotent restoration. Existing spam is retained."""
# ruff: noqa: S608, E501
# SQL access clauses below are selected from closed server-side permission branches.
# Request values are always bound parameters. Long SQL literals preserve query layout.

import json
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import text

from app.core.audit import record_audit_log
from app.core.database import get_db
from app.core.permissions import AuthUser, get_permission_scope, require_permission

router = APIRouter(
    prefix="/api/admin/lead-intake", dependencies=[Depends(require_permission("reports.view"))]
)
lead_access = require_permission("leads.view")


def scope_clause(user):
    scope = get_permission_scope(user, "leads.view")
    if scope == "all":
        return "TRUE"
    if scope == "own":
        return "EXISTS (SELECT 1 FROM leads l WHERE l.id=i.lead_id AND l.created_by_user_id=:uid)"
    if scope == "assigned":
        return "EXISTS (SELECT 1 FROM leads l WHERE l.id=i.lead_id AND (l.assigned_to_user_id=:uid OR l.created_by_user_id=:uid))"
    raise HTTPException(403, "Lead access is required.")


class IntakeFilters(BaseModel):
    state: Literal["received", "processing", "review", "leads", "spam"] | None = None
    search: str = Field(default="", max_length=128)
    page: int = Field(default=1, ge=1)
    per_page: int = Field(default=20, ge=1, le=50)


@router.get("")
async def index(
    filters: Annotated[IntakeFilters, Query()],
    user: AuthUser = Depends(lead_access),
    db=Depends(get_db),
):
    state, search, page, per_page = filters.state, filters.search, filters.page, filters.per_page
    clause = scope_clause(user)
    params = {
        "uid": user.id,
        "state": state,
        "search": "%" + search + "%",
        "limit": per_page,
        "offset": (page - 1) * per_page,
    }
    where = f"{clause} AND (CAST(:state AS TEXT) IS NULL OR i.state=:state) AND (i.payload->>'fullName' ILIKE :search OR i.payload->>'phone' ILIKE :search OR COALESCE(i.payload->>'message',i.payload->>'notes','') ILIKE :search)"
    rows = (
        (
            await db.execute(
                text(f"""SELECT i.id,i.state,i.created_at,i.updated_at,i.reason_code,i.reason,i.model,
        i.review_required,i.lead_id,i.is_merged,i.restored_at,i.notification_state,
        i.payload->>'fullName' AS name,i.payload->>'phone' AS phone,
        COALESCE(i.payload->>'message',i.payload->>'notes','') AS message,
        COALESCE(i.payload->>'formType',i.kind) AS form_type FROM lead_intakes i
        WHERE {where} ORDER BY i.created_at DESC LIMIT :limit OFFSET :offset"""),
                params,
            )
        )
        .mappings()
        .all()
    )
    total = await db.scalar(text(f"SELECT COUNT(*) FROM lead_intakes i WHERE {where}"), params)
    counts = (
        (
            await db.execute(
                text(
                    f"SELECT state,COUNT(*) AS count FROM lead_intakes i WHERE {clause} GROUP BY state"
                ),
                {"uid": user.id},
            )
        )
        .mappings()
        .all()
    )
    review = await db.scalar(
        text(
            f"SELECT COUNT(*) FROM lead_intakes i WHERE {clause} AND i.state='review'"
        ),
        {"uid": user.id},
    )
    return {
        "items": [{**dict(row), "message": row["message"][:220]} for row in rows],
        "total": total,
        "page": page,
        "perPage": per_page,
        "counts": {**{r["state"]: r["count"] for r in counts}, "needs_review": review or 0},
    }


@router.get("/{submission_id}")
async def detail(submission_id: UUID, user: AuthUser = Depends(lead_access), db=Depends(get_db)):
    row = (
        (
            await db.execute(
                text(f"SELECT i.* FROM lead_intakes i WHERE i.id=:id AND {scope_clause(user)}"),
                {"id": submission_id, "uid": user.id},
            )
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(404, "Submission not found.")
    # Lease tokens and notification credentials are implementation details.
    return {
        k: v
        for k, v in row.items()
        if k not in ("lease_id", "notification_lease", "notification_payload")
    }


@router.post("/{submission_id}/approve", dependencies=[Depends(require_permission("leads.create"))])
@router.post("/{submission_id}/restore", dependencies=[Depends(require_permission("leads.create"))])
async def approve(
    submission_id: UUID, request: Request, user: AuthUser = Depends(lead_access), db=Depends(get_db)
):
    if get_permission_scope(user, "leads.view") != "all":
        raise HTTPException(403, "Full lead access is required to approve unassigned inquiries.")
    row = (
        (
            await db.execute(
                text("SELECT * FROM lead_intakes WHERE id=:id FOR UPDATE"), {"id": submission_id}
            )
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(404, "Submission not found.")
    if row["restored_at"] or row["state"] == "leads":
        return {
            "ok": True,
            "submissionId": submission_id,
            "state": row["state"],
            "leadId": row["lead_id"],
        }
    if row["state"] not in ("spam", "review"):
        raise HTTPException(409, "Only a spam or needs-review submission can be approved.")
    previous_state = row["state"]
    await db.execute(
        text("""UPDATE lead_intakes SET state='received',review_required=FALSE,
        restored_by_user_id=:uid,restored_at=NOW(),next_attempt_at=NOW(),lease_id=NULL,
        lease_until=NULL,reason_code='manual_restore',
        reason='Approved by the team; waiting for lead creation.',updated_at=NOW() WHERE id=:id"""),
        {"id": submission_id, "uid": user.id},
    )
    if row["conversation_id"]:
        await db.execute(
            text(
                "UPDATE panther_conversations SET lead_outcome='screening_pending' WHERE id=:id AND lead_id IS NULL"
            ),
            {"id": row["conversation_id"]},
        )
    await record_audit_log(
        db,
        "lead_intake.approve",
        "lead_intake",
        str(submission_id),
        user.id,
        user.email,
        user.role,
        {"previousState": previous_state},
        request,
    )
    await db.commit()
    return {"ok": True, "submissionId": submission_id, "state": "received", "leadId": None}


@router.post("/{submission_id}/spam", dependencies=[Depends(require_permission("leads.create"))])
async def mark_spam(
    submission_id: UUID, request: Request, user: AuthUser = Depends(lead_access), db=Depends(get_db)
):
    if get_permission_scope(user, "leads.view") != "all":
        raise HTTPException(403, "Full lead access is required to reject unassigned inquiries.")
    row = (
        (
            await db.execute(
                text("SELECT * FROM lead_intakes WHERE id=:id FOR UPDATE"), {"id": submission_id}
            )
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(404, "Submission not found.")
    if row["state"] == "spam":
        return {
            "ok": True,
            "submissionId": submission_id,
            "state": "spam",
            "spamAttemptId": row["spam_attempt_id"],
        }
    if row["state"] != "review":
        raise HTTPException(409, "Only a needs-review submission can be marked as spam.")
    payload = row["payload"] or {}
    context = row["context"] or {}
    reason = "Marked as spam by the team from AI screening review."
    spam_id = row["spam_attempt_id"]
    if not spam_id:
        spam_id = await db.scalar(
            text("""
                INSERT INTO spam_attempts(block_reason, block_detail, form_type,
                ip_address, user_agent, page_referer, payload_snapshot, submitted_at)
                VALUES('manual_review_spam', :reason, :kind, :ip, :agent, :referer,
                CAST(:payload AS JSONB), NOW()) RETURNING id
            """),
            {
                "reason": reason,
                "kind": str(payload.get("formType", row["kind"]))[:64],
                "ip": context.get("ip"),
                "agent": context.get("userAgent"),
                "referer": context.get("referer"),
                "payload": json.dumps(payload),
            },
        )
    await db.execute(
        text("""UPDATE lead_intakes SET state='spam',review_required=FALSE,spam_attempt_id=:spam,
        reason_code='irrelevant_junk',reason=:reason,lease_id=NULL,lease_until=NULL,
        updated_at=NOW() WHERE id=:id"""),
        {"id": submission_id, "spam": spam_id, "reason": reason},
    )
    if row["conversation_id"]:
        await db.execute(
            text(
                "UPDATE panther_conversations SET lead_outcome='spam_filtered' WHERE id=:id AND lead_id IS NULL"
            ),
            {"id": row["conversation_id"]},
        )
    await record_audit_log(
        db,
        "lead_intake.mark_spam",
        "lead_intake",
        str(submission_id),
        user.id,
        user.email,
        user.role,
        {"previousState": row["state"], "spamAttemptId": spam_id},
        request,
    )
    await db.commit()
    return {"ok": True, "submissionId": submission_id, "state": "spam", "spamAttemptId": spam_id}
