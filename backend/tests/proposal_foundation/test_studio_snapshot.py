from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select

from app.models.proposal_document import ProposalAiRun
from app.schemas.proposal_ai import ProposalAiRequest
from app.services.proposal_composition import plan_pages
from app.services.proposal_documents import ProposalNotFoundError, create_proposal
from app.services.proposal_studio_snapshot import studio_snapshot
from tests.proposal_foundation.test_ai_persistence import repository
from tests.proposal_foundation.test_composition import composition_document


@pytest.mark.asyncio
async def test_reconnect_recovers_the_exact_pending_selection_and_transcript(ai_db, tmp_path):
    document = await create_proposal(ai_db, plan_pages(composition_document()), 1)
    repo, _ = repository(ai_db, tmp_path)
    request = ProposalAiRequest(
        message="Change this service only",
        expectedRevision=1,
        targetServiceId="repair",
        targetPageId=document.pages[1].id,
    )
    await repo.reserve(document, request, "synthetic-model")
    result = await studio_snapshot(ai_db, document.id, 1)
    assert result["document"]["revision"] == 1
    assert result["resume"]["request"] == request.model_dump(mode="json")
    assert result["resume"]["receipt"]["status"] == "pending"
    assert result["conversation"] == [
        {
            "id": str(request.turnId),
            "role": "user",
            "text": request.message,
        }
    ]
    with pytest.raises(ProposalNotFoundError):
        await studio_snapshot(ai_db, document.id, 2)


@pytest.mark.asyncio
async def test_reconnect_expires_an_interrupted_run_without_changing_the_draft(ai_db):
    document = await create_proposal(ai_db, plan_pages(composition_document()), 1)
    ai_db.add(
        ProposalAiRun(
            id=uuid4(),
            document_id=document.id,
            owner_id=1,
            actor_id=1,
            request_token=uuid4(),
            expected_revision=1,
            status="pending",
            model="synthetic",
            user_message="An interrupted request",
            created_at=datetime.now(UTC) - timedelta(minutes=6),
        )
    )
    await ai_db.flush()
    result = await studio_snapshot(ai_db, document.id, 1)
    assert result["resume"] is None
    assert result["document"] == document.model_dump(mode="json")
    assert "interrupted" in result["conversation"][-1]["text"]
    assert await ai_db.scalar(select(ProposalAiRun.status)) == "failed"
