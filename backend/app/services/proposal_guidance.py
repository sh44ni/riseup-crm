"""Revisable page reviews and conversational confirmation from the current human turn."""

import hashlib
import json
import re

from sqlalchemy import text

from app.services.proposal_documents import ProposalConflictError
from app.services.proposal_locks import _page_projection


def page_fingerprint(document, page_id):
    projection = _page_projection(document, page_id)

    def content_only(value):
        if isinstance(value, dict):
            return {
                key: content_only(item)
                for key, item in value.items()
                if key not in {"confirmed", "approved", "classificationConfirmed", "locked"}
            }
        if isinstance(value, list):
            return [content_only(item) for item in value]
        return value

    projection = content_only(projection)
    if projection is None:
        return None
    return hashlib.sha256(json.dumps(projection, sort_keys=True).encode()).hexdigest()


def initial_guidance(document):
    return {
        "stage": "preparation"
        if not document.title.strip() and not document.services
        else "review",
        "brief": "",
        "answers": [],
        "referenceSources": [],
        "missingQuestions": [],
        "activePageId": next((p.id for p in document.pages if not p.hidden), None),
        "proposedPageId": None,
        "proposalReason": "",
        "reviews": {},
    }


def guidance_snapshot(document, state, version=0):
    result = {**initial_guidance(document), **state, "version": version}
    visible = {p.id for p in document.pages if not p.hidden}
    if result["activePageId"] not in visible:
        result["activePageId"] = next(iter(p.id for p in document.pages if not p.hidden), None)
    if (
        result["proposedPageId"] not in visible
        or result["proposedPageId"] == result["activePageId"]
    ):
        result.update(proposedPageId=None, proposalReason="")
    result["pageReviews"] = {
        p.id: (
            "reviewed"
            if result["reviews"].get(p.id) == page_fingerprint(document, p.id)
            else "changed"
            if p.id in result["reviews"]
            else "draft"
        )
        for p in document.pages
        if not p.hidden
    }
    return result


async def read_guidance(db, document, owner_id, *, for_update=False):
    query = """SELECT state, version FROM proposal_guided_states
        WHERE document_id=:id AND owner_id=:owner"""
    if for_update:
        query = """SELECT state, version FROM proposal_guided_states
            WHERE document_id=:id AND owner_id=:owner FOR UPDATE"""
    row = (
        (
            await db.execute(
                text(query),
                {"id": document.id, "owner": owner_id},
            )
        )
        .mappings()
        .first()
    )
    return guidance_snapshot(document, row["state"] if row else {}, row["version"] if row else 0)


async def save_guidance(db, document, owner_id, state, expected_version):
    state = guidance_snapshot(document, state, expected_version)
    payload = {k: state[k] for k in initial_guidance(document)}
    row = await db.scalar(
        text("""
        INSERT INTO proposal_guided_states(document_id, owner_id, version, state)
        VALUES (:id, :owner, 1, CAST(:state AS jsonb))
        ON CONFLICT (document_id) DO UPDATE
        SET state=EXCLUDED.state, version=proposal_guided_states.version+1
        WHERE proposal_guided_states.owner_id=:owner
          AND proposal_guided_states.version=:expected
        RETURNING version
    """),
        {
            "id": document.id,
            "owner": owner_id,
            "state": json.dumps(payload),
            "expected": expected_version,
        },
    )
    if row is None or (expected_version != 0 and row == 1):
        message = "Page progress changed. Reload before continuing."
        raise ProposalConflictError(message)
    return guidance_snapshot(document, payload, row)


def guided_review_issues(document, state):
    current = guidance_snapshot(document, state, state.get("version", 0))
    return [
        {
            "code": "page_review_needed",
            "path": f"pages.{p.id}",
            "message": f"Review {p.title or p.category} in conversation before finalizing",
        }
        for p in document.pages
        if not p.hidden and current["pageReviews"][p.id] != "reviewed"
    ]


async def require_guided_review(db, document, owner_id):
    state = await read_guidance(db, document, owner_id)
    if state["stage"] == "preparation":
        message = "Prepare the complete first draft before exporting or sharing."
        raise ValueError(message)
    if state["version"] and guided_review_issues(document, state):
        message = "Review each current page in conversation before exporting or sharing."
        raise ValueError(message)


def confirmation_intent(message):
    # Exact, positive commands only. Quoted instructions, negations and mixed edit
    # requests cannot authorize a different operation through a model's interpretation.
    value = re.sub(r"[.!]+$", "", message.strip().casefold())
    if value in {"next", "continue", "looks good, continue", "this page looks good, continue"}:
        return "continue"
    if value in {"confirm this page", "approve this page", "this page looks good"}:
        return "page"
    if value == "confirm company details":
        return "company"
    if value == "unlock this page":
        return "unlock"
    return None


def _page_media(document, page):
    placements = set(page.placementIds) | set(page.serviceImagePlacementIds.values())
    assets = {p.assetId for p in document.placements if p.id in placements}
    for asset in document.assets:
        if asset.id in assets and asset.classification:
            asset.classificationConfirmed = True
    for annotation in document.annotations:
        if annotation.id in page.annotationIds:
            annotation.confirmed = True
    return placements | assets


def _reviewed_pages(document, pages, reviews, current_id):
    return all(
        p.id == current_id or reviews.get(p.id) == page_fingerprint(document, p.id) for p in pages
    )


def _confirm_commercial(document, page, reviews):
    for service in document.services:
        if service.id in page.serviceIds and page.category in {"scope", "appendix"}:
            related = [
                p
                for p in document.pages
                if not p.hidden
                and service.id in p.serviceIds
                and p.category in {"scope", "appendix"}
            ]
            service.confirmed = _reviewed_pages(document, related, reviews, page.id)
    for policy in document.warranties:
        if page.category == "warranty" and (policy.id in page.warrantyIds or not page.warrantyIds):
            related = [p for p in document.pages if not p.hidden and policy.id in p.warrantyIds]
            policy.approved = _reviewed_pages(document, related, reviews, page.id)
    if page.category == "payments" or page.paymentIds:
        related = [
            p for p in document.pages if not p.hidden and (p.category == "payments" or p.paymentIds)
        ]
        document.paymentSchedule.approved = _reviewed_pages(document, related, reviews, page.id)


def _relevant_review(review, page, findings, media, document):
    if review.target in {"project", "identity"}:
        return page.category == "cover"
    if review.target == "service":
        return any(s.id == review.targetId and s.confirmed for s in document.services)
    if review.target == "offer":
        return page.category == "pricing" or review.targetId in page.offerIds
    if review.target == "payments":
        return document.paymentSchedule.approved and bool(
            page.paymentIds or page.category == "payments"
        )
    if review.target == "finding":
        return review.targetId in findings
    return review.target == "media" and review.targetId in media


def confirm_page(document, page_id, reviews=None):
    page = next((p for p in document.pages if p.id == page_id and not p.hidden), None)
    if page is None:
        message = "Choose a visible page to review."
        raise ValueError(message)
    _confirm_commercial(document, page, reviews or {})
    findings = set(page.findingIds)
    if page.category == "inspection" and not findings:
        findings = {f.id for f in document.findings}
    for finding in document.findings:
        if finding.id in findings:
            finding.confirmed = True
    media = _page_media(document, page)
    document.pendingReview = [
        r
        for r in document.pendingReview
        if not _relevant_review(r, page, findings, media, document)
    ]
    # Reviews describe one version, never edit permission.


def apply_human_guidance(document, guidance, message, can_approve_company=False):
    result = document.model_copy(deep=True)
    state = {**guidance, "reviews": dict(guidance.get("reviews", {}))}
    intent = confirmation_intent(message)
    if intent == "unlock":
        page = next(p for p in result.pages if p.id == state["activePageId"])
        page.locked = False
        for service in result.services:
            if service.id in page.serviceIds:
                service.locked = False
    elif intent == "company":
        if not can_approve_company:
            message = "Confirming company details requires settings permission."
            raise ValueError(message)
        result.company.approved = True
    elif intent in {"page", "continue"}:
        identifier = state["activePageId"]
        confirm_page(result, identifier, state["reviews"])
        state["reviews"][identifier] = page_fingerprint(result, identifier)
        if intent == "continue" and state.get("proposedPageId"):
            state["activePageId"] = state["proposedPageId"]
            state.update(proposedPageId=None, proposalReason="")
    return result, state
