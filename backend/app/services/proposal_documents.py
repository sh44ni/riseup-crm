"""Internal draft persistence. Public APIs must also enforce CRM record/link permissions.

No routes or delivery paths expose this service until the CRM integration gate. Actor/owner
IDs are trusted authenticated context, never fields accepted from a proposal document.
The caller owns the transaction; nested transactions keep a failed command atomic.
"""

import hashlib
import json
from typing import Literal
from uuid import UUID

from pydantic import Field, model_validator
from sqlalchemy import func, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.proposal_document import ProposalRecord, ProposalRevision
from app.schemas.proposal_document import ProposalDocument, ProposalValue
from app.services.proposal_finance import calculate_proposal
from app.services.proposal_locks import enforce_ai_locks


class ProposalConflictError(ValueError):
    """Reload current state before attempting a stale write."""


class ProposalNotFoundError(LookupError):
    """Missing and inaccessible documents share the same result."""


class RevisionChange(ProposalValue):
    """Server-constructed audit context, never a request-body model."""

    summary: str = Field(min_length=1, max_length=1000, pattern=r"\S")
    actorKind: Literal["manual", "ai", "restore", "sync"] = "manual"
    restoredFrom: int | None = Field(default=None, ge=1)
    actorId: int | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def restore_context(self) -> "RevisionChange":
        if (self.actorKind == "restore") != (self.restoredFrom is not None):
            message = "Restoration requires a source revision and restore actor kind"
            raise ValueError(message)
        return self


def document_fingerprint(document: ProposalDocument) -> str:
    serialized = json.dumps(
        document.model_dump(mode="json"), sort_keys=True, separators=(",", ":"), ensure_ascii=False
    )
    return hashlib.sha256(serialized.encode()).hexdigest()


def _snapshot(
    document: ProposalDocument,
    actor_id: int | None,
    summary: str,
    actor_kind: Literal["manual", "ai", "restore", "sync"],
    restored_from: int | None = None,
) -> ProposalRevision:
    return ProposalRevision(
        document_id=document.id,
        revision=document.revision,
        document=document.model_dump(mode="json"),
        fingerprint=document_fingerprint(document),
        actor_id=actor_id,
        actor_kind=actor_kind,
        summary=summary,
        restored_from=restored_from,
    )


async def _check_links(db: AsyncSession, document: ProposalDocument) -> None:
    client_id, lead_id = document.customer.clientId, document.customer.leadId
    if client_id is not None:
        client = await db.scalar(text("SELECT id FROM clients WHERE id = :id"), {"id": client_id})
        if client is None:
            message = "The selected customer no longer exists"
            raise ValueError(message)
    if lead_id is not None:
        result = await db.execute(
            text("SELECT id, client_id FROM leads WHERE id = :id"), {"id": lead_id}
        )
        lead = result.mappings().first()
        if lead is None or (client_id is not None and lead["client_id"] not in (None, client_id)):
            message = "Lead and customer associations are inconsistent"
            raise ValueError(message)


async def read_proposal(db: AsyncSession, document_id: UUID, owner_id: int) -> ProposalDocument:
    payload = await db.scalar(
        select(ProposalRecord.document).where(
            ProposalRecord.id == document_id, ProposalRecord.owner_id == owner_id
        )
    )
    if payload is None:
        raise ProposalNotFoundError(document_id)
    return ProposalDocument.model_validate(payload)


async def create_proposal(
    db: AsyncSession,
    document: ProposalDocument,
    owner_id: int,
) -> ProposalDocument:
    document = ProposalDocument.model_validate(document.model_dump(mode="json"))
    if document.revision != 1:
        message = "A new proposal starts at revision one"
        raise ValueError(message)
    await _check_links(db, document)
    async with db.begin_nested():
        db.add(
            ProposalRecord(
                id=document.id,
                owner_id=owner_id,
                client_id=document.customer.clientId,
                lead_id=document.customer.leadId,
                revision=1,
                document=document.model_dump(mode="json"),
                selected_total_cents=calculate_proposal(document).totalCents,
            )
        )
        await db.flush()
        db.add(_snapshot(document, owner_id, "Created draft", "manual"))
        await db.flush()
    return document


async def save_proposal(
    db: AsyncSession,
    document: ProposalDocument,
    owner_id: int,
    expected_revision: int,
    *,
    change: RevisionChange,
) -> ProposalDocument:
    if document.revision != expected_revision:
        message = "Payload revision does not match the expected revision"
        raise ProposalConflictError(message)
    current = await read_proposal(db, document.id, owner_id)
    if change.actorKind == "ai":
        enforce_ai_locks(current, document)
    await _check_links(db, document)
    payload = document.model_dump(mode="json")
    payload["revision"] = expected_revision + 1
    updated = ProposalDocument.model_validate(payload)
    async with db.begin_nested():
        result = await db.execute(
            update(ProposalRecord)
            .where(
                ProposalRecord.id == document.id,
                ProposalRecord.owner_id == owner_id,
                ProposalRecord.revision == expected_revision,
            )
            .values(
                revision=updated.revision,
                document=updated.model_dump(mode="json"),
                client_id=updated.customer.clientId,
                lead_id=updated.customer.leadId,
                selected_total_cents=calculate_proposal(updated).totalCents,
                updated_at=func.now(),
            )
            .returning(ProposalRecord.id)
        )
        if result.scalar_one_or_none() is None:
            message = "This proposal changed; reload before saving"
            raise ProposalConflictError(message)
        db.add(
            _snapshot(
                updated,
                change.actorId if change.actorKind == "sync" else change.actorId or owner_id,
                change.summary,
                change.actorKind,
                change.restoredFrom,
            )
        )
        await db.flush()
    return updated


async def restore_proposal(
    db: AsyncSession,
    document_id: UUID,
    owner_id: int,
    source_revision: int,
    expected_revision: int,
) -> ProposalDocument:
    await read_proposal(db, document_id, owner_id)
    payload = await db.scalar(
        select(ProposalRevision.document).where(
            ProposalRevision.document_id == document_id,
            ProposalRevision.revision == source_revision,
        )
    )
    if payload is None:
        raise ProposalNotFoundError(source_revision)
    restored = {**payload, "revision": expected_revision}
    return await save_proposal(
        db,
        ProposalDocument.model_validate(restored),
        owner_id,
        expected_revision,
        change=RevisionChange(
            summary=f"Restored revision {source_revision}",
            actorKind="restore",
            restoredFrom=source_revision,
        ),
    )
