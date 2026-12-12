"""Explicit publication creates a durable customer link to an immutable PDF/HTML pair."""

import secrets
from uuid import uuid4

from sqlalchemy import select, text

from app.models.proposal_document import ProposalArtifact, ProposalRecord
from app.models.proposal_publication import ProposalAcceptance, ProposalPublication
from app.services.proposal_business import revision_document
from app.services.proposal_documents import ProposalConflictError, ProposalNotFoundError
from app.services.proposal_validation import validate_composed_proposal

MIN_PUBLIC_TOKEN_LENGTH, MAX_PUBLIC_TOKEN_LENGTH = 32, 100


async def publish_proposal(db, document_id, expected_revision, access, actor_id):
    # Serialize publication/acceptance against the existing business record.
    estimate = (
        (
            await db.execute(
                text("SELECT id, status FROM estimates WHERE id=:id FOR UPDATE"),
                {"id": access["estimate_id"]},
            )
        )
        .mappings()
        .one()
    )
    current = await db.scalar(
        select(ProposalRecord.revision).where(ProposalRecord.id == document_id)
    )
    if current != expected_revision:
        message = "The proposal changed. Review the saved revision before sharing"
        raise ProposalConflictError(message)
    existing = await db.scalar(
        select(ProposalPublication).where(
            ProposalPublication.document_id == document_id,
            ProposalPublication.revision == expected_revision,
        )
    )
    if existing is not None:
        return existing
    if estimate["status"] in {"accepted", "approved"}:
        message = (
            "This proposal was already accepted. Retain its issued copy and "
            "create new work separately"
        )
        raise ProposalConflictError(message)
    document, _fingerprint = await revision_document(db, document_id, expected_revision)
    artifact = await db.scalar(
        select(ProposalArtifact).where(
            ProposalArtifact.document_id == document_id,
            ProposalArtifact.revision == expected_revision,
        )
    )
    if artifact is None or validate_composed_proposal(document).errors:
        message = "Create and review the validated PDF before sharing this revision"
        raise ValueError(message)
    publication = ProposalPublication(
        id=uuid4(),
        document_id=document_id,
        revision=expected_revision,
        estimate_id=access["estimate_id"],
        token=secrets.token_urlsafe(32),
        created_by=actor_id,
    )
    db.add(publication)
    await db.flush()
    return publication


async def find_publication(db, token):
    if not MIN_PUBLIC_TOKEN_LENGTH <= len(token) <= MAX_PUBLIC_TOKEN_LENGTH:
        return None
    if await db.scalar(text("SELECT to_regclass('proposal_publications')")) is None:
        return None
    return await db.scalar(select(ProposalPublication).where(ProposalPublication.token == token))


async def publication_context(db, token):
    publication = await find_publication(db, token)
    if publication is None:
        raise ProposalNotFoundError(token)
    document, fingerprint = await revision_document(
        db, publication.document_id, publication.revision
    )
    artifact = await db.scalar(
        select(ProposalArtifact).where(
            ProposalArtifact.document_id == publication.document_id,
            ProposalArtifact.revision == publication.revision,
        )
    )
    latest = await active_publication_revision(db, publication.estimate_id)
    accepted = await db.scalar(
        select(ProposalAcceptance).where(ProposalAcceptance.estimate_id == publication.estimate_id)
    )
    return publication, document, fingerprint, artifact, latest, accepted


async def active_publication_revision(db, estimate_id):
    return await db.scalar(
        text(
            "SELECT p.revision FROM proposal_publications p JOIN estimates e "
            "ON e.id=p.estimate_id AND e.access_token=p.token WHERE e.id=:id"
        ),
        {"id": estimate_id},
    )
