import json
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import DBAPIError

from app.models.proposal_document import ProposalAiRun, ProposalRevision
from app.schemas.proposal_ai import ProposalAiEvent, ProposalAiRequest
from app.services.proposal_ai_repository import ProposalAiRepository
from app.services.proposal_ai_service import ProposalAiOptions, execute_proposal_ai
from app.services.proposal_ai_transport import ProposalAiError
from app.services.proposal_composition import plan_pages
from app.services.proposal_documents import (
    ProposalConflictError,
    ProposalNotFoundError,
    create_proposal,
    read_proposal,
)
from app.services.proposal_media_store import LocalProposalBlobStore
from tests.proposal_foundation.test_ai_runner import FakeResponses, call, response
from tests.proposal_foundation.test_composition import composition_document


def repository(db, tmp_path, *, owner=1, actor=2):
    state = {"sessions": 0}

    @asynccontextmanager
    async def sessions():
        state["sessions"] += 1
        try:
            yield db
        finally:
            state["sessions"] -= 1

    return ProposalAiRepository(
        sessions, owner_id=owner, actor_id=actor, media_store=LocalProposalBlobStore(tmp_path)
    ), state


@pytest.mark.asyncio
async def test_reservation_rejects_reused_nonce_with_different_context(ai_db, tmp_path):
    document = await create_proposal(ai_db, plan_pages(composition_document()), 1)
    repo, _state = repository(ai_db, tmp_path)
    request = ProposalAiRequest(message="Review this estimate", expectedRevision=1)
    assert await repo.reserve(document, request, "synthetic-model")
    assert not await repo.reserve(document, request, "synthetic-model")
    different = request.model_copy(update={"targetServiceId": "repair"})
    with pytest.raises(ProposalConflictError, match="different instructions"):
        await repo.reserve(document, different, "synthetic-model")


@pytest.mark.asyncio
async def test_accidentally_pasted_api_credential_is_redacted_before_audit_and_model_calls(
    ai_db, tmp_path
):
    document = await create_proposal(ai_db, plan_pages(composition_document()), 1)
    repo, _state = repository(ai_db, tmp_path)
    credential = "sk-" + "synthetic_credential" * 3
    request = ProposalAiRequest(
        message="Keep this draft. Credential: " + credential, expectedRevision=1
    )
    responses = FakeResponses(
        [response(call("finish_response", {"message": "Draft retained.", "questions": []}))]
    )
    result = await execute_proposal_ai(
        repo,
        document.id,
        request,
        SimpleNamespace(responses=responses),
        ProposalAiOptions(model="synthetic-model"),
    )
    assert result["status"] == "completed"
    message = await ai_db.scalar(select(ProposalAiRun.user_message))
    assert credential not in message
    assert "[redacted API key]" in message
    assert credential not in str(responses.requests)


@pytest.mark.asyncio
async def test_reserved_turn_saves_once_with_actual_actor_and_releases_sessions_during_model_calls(
    ai_db, tmp_path
):
    document = await create_proposal(ai_db, plan_pages(composition_document()), 1)
    repo, state = repository(ai_db, tmp_path)

    class SessionCheckingResponses(FakeResponses):
        async def create(self, **request):
            assert state["sessions"] == 0
            return await super().create(**request)

    responses = SessionCheckingResponses(
        [
            response(
                call(
                    "propose_edits",
                    {
                        "commands": [
                            {
                                "action": "service_price",
                                "serviceId": "repair",
                                "pricingModel": "fixed",
                                "amountCents": 75000,
                                "evidence": "Change repair to $750",
                            }
                        ],
                        "summary": "Changed repair price",
                    },
                )
            ),
            response(
                call("finish_response", {"message": "Price updated for review.", "questions": []})
            ),
        ]
    )
    request = ProposalAiRequest(
        message="Change repair to $750",
        expectedRevision=1,
        targetServiceId="repair",
        targetPageId=document.pages[1].id,
    )
    result = await execute_proposal_ai(
        repo,
        document.id,
        request,
        SimpleNamespace(responses=responses),
        ProposalAiOptions(model="synthetic-model"),
    )
    assert result["status"] == "completed"
    assert result["revision"] == 2
    assert result["document"]["services"][0]["fixedPriceCents"] == 75000
    context = await ai_db.scalar(select(ProposalAiRun.request_context))
    assert context["targetServiceId"] == "repair"
    assert context["targetPageId"] == document.pages[1].id
    again = await execute_proposal_ai(
        repo,
        document.id,
        request,
        SimpleNamespace(responses=responses),
        ProposalAiOptions(model="synthetic-model"),
    )
    assert again == result
    assert len(responses.requests) == 2
    assert (
        await ai_db.scalar(
            select(ProposalRevision.actor_id).where(
                ProposalRevision.document_id == document.id, ProposalRevision.revision == 2
            )
        )
        == 2
    )
    assert await ai_db.scalar(select(func.count()).select_from(ProposalAiRun)) == 1
    for statement in (
        "UPDATE proposal_ai_runs SET reply = 'changed'",
        "DELETE FROM proposal_ai_runs",
        "TRUNCATE proposal_ai_runs",
    ):
        with pytest.raises(DBAPIError, match="immutable"):
            async with ai_db.begin_nested():
                await ai_db.execute(text(statement))


@pytest.mark.asyncio
async def test_duplicate_pending_requests_do_not_call_model_and_other_owner_cannot_read(
    ai_db, tmp_path
):
    document = await create_proposal(ai_db, composition_document(), 1)
    repo, _ = repository(ai_db, tmp_path)
    request = ProposalAiRequest(message="Review this draft", expectedRevision=1)
    assert await repo.reserve(document, request, "synthetic-model")
    responses = FakeResponses([])
    result = await execute_proposal_ai(
        repo,
        document.id,
        request,
        SimpleNamespace(responses=responses),
        ProposalAiOptions(model="synthetic-model"),
    )
    assert result["status"] == "pending"
    assert not responses.requests
    with pytest.raises(ProposalConflictError, match="already working"):
        await repo.reserve(
            document,
            ProposalAiRequest(message="Another request", expectedRevision=1),
            "synthetic-model",
        )
    foreign, _ = repository(ai_db, tmp_path, owner=2)
    assert await foreign.receipt(document.id, request.turnId) is None
    with pytest.raises(ProposalNotFoundError):
        await execute_proposal_ai(
            foreign,
            document.id,
            request,
            SimpleNamespace(responses=responses),
            ProposalAiOptions(model="synthetic-model"),
        )


@pytest.mark.asyncio
async def test_exhausted_turn_records_safe_failure_without_saving_partial_changes(ai_db, tmp_path):
    document = await create_proposal(ai_db, composition_document(), 1)
    repo, _ = repository(ai_db, tmp_path)
    responses = FakeResponses(
        [
            response(
                call(
                    "propose_edits",
                    {
                        "commands": [
                            {"action": "project_text", "title": "Unfinished staged title"}
                        ],
                        "summary": "Staged a title",
                    },
                )
            )
        ]
    )
    request = ProposalAiRequest(message="Update the title", expectedRevision=1)
    result = await execute_proposal_ai(
        repo,
        document.id,
        request,
        SimpleNamespace(responses=responses),
        ProposalAiOptions(model="synthetic-model", max_steps=1),
    )
    assert result["status"] == "failed"
    assert result["errorCode"] == "step_limit"
    assert (await read_proposal(ai_db, document.id, 1)) == document
    assert await ai_db.scalar(select(func.count()).select_from(ProposalRevision)) == 1


@pytest.mark.asyncio
async def test_interrupted_reservation_expires_and_canceled_receipt_cannot_save_changes(
    ai_db, tmp_path
):
    document = await create_proposal(ai_db, composition_document(), 1)
    repo, _ = repository(ai_db, tmp_path)
    previous = ProposalAiRun(
        id=uuid4(),
        document_id=document.id,
        owner_id=1,
        actor_id=1,
        request_token=uuid4(),
        expected_revision=1,
        status="pending",
        model="synthetic-model",
        user_message="Interrupted request",
        created_at=datetime.now(UTC) - timedelta(minutes=6),
    )
    ai_db.add(previous)
    await ai_db.flush()
    request = ProposalAiRequest(message="Replacement request", expectedRevision=1)
    assert await repo.reserve(document, request, "synthetic-model")
    await ai_db.refresh(previous)
    assert previous.status == "failed"
    assert previous.error_code == "interrupted"
    with pytest.raises(DBAPIError, match="immutable"):
        async with ai_db.begin_nested():
            await ai_db.execute(
                text("UPDATE proposal_ai_runs SET user_message='forged' WHERE status='pending'")
            )
    await repo.fail(
        document.id, request, ProposalAiError("canceled", "AI was canceled."), {"events": []}
    )
    changed = document.model_copy(update={"title": "Must not be saved"}, deep=True)
    with pytest.raises(ProposalConflictError, match="canceled"):
        await repo.finish(document, request, SimpleNamespace(document=changed))
    assert await read_proposal(ai_db, document.id, 1) == document


@pytest.mark.asyncio
async def test_pending_progress_is_append_only_ordered_and_immutable_after_completion(
    ai_db, tmp_path
):
    document = await create_proposal(ai_db, composition_document(), 1)
    repo, _ = repository(ai_db, tmp_path)
    request = ProposalAiRequest(message="Review the draft", expectedRevision=1)
    await repo.reserve(document, request, "synthetic-model")
    event = ProposalAiEvent(sequence=1, tool="read_document", status="started")
    assert await repo.append_event(document.id, request, event)
    assert not await repo.append_event(document.id, request, event)
    assert (await repo.receipt(document.id, request.turnId))["events"] == [event.model_dump()]
    with pytest.raises(DBAPIError, match="immutable"):
        async with ai_db.begin_nested():
            await ai_db.execute(
                text("UPDATE proposal_ai_runs SET trace=CAST(:trace AS jsonb)"),
                {"trace": json.dumps([{"sequence": 1, "detail": "forged"}, {"sequence": 2}])},
            )
    await repo.fail(
        document.id,
        request,
        ProposalAiError("canceled", "Canceled by operator."),
        {"events": [event.model_dump()], "usage": {"inputTokens": 12}},
    )
    assert not await repo.append_event(
        document.id, request, ProposalAiEvent(sequence=2, tool="read_document", status="completed")
    )
