import pytest

from app.schemas.proposal_ai import ProposalAiRequest
from app.services.proposal_composition import plan_pages
from app.services.proposal_guidance import (
    apply_human_guidance,
    guidance_snapshot,
    initial_guidance,
)
from tests.proposal_foundation.test_ai_runner import call, response, runner
from tests.proposal_foundation.test_composition import composition_document


def test_service_continuations_must_each_be_reviewed_before_scope_confirmation():
    document = plan_pages(composition_document())
    scope = next(p for p in document.pages if p.category == "scope")
    continuation = scope.model_copy(
        deep=True, update={"id": "scope-continuation", "title": "Continued scope"}
    )
    document.pages.insert(document.pages.index(scope) + 1, continuation)
    document.services[0].confirmed = False
    state = initial_guidance(document)
    state["activePageId"] = scope.id
    document, state = apply_human_guidance(document, state, "confirm this page")
    assert not document.services[0].confirmed
    state["activePageId"] = continuation.id
    document, state = apply_human_guidance(document, state, "confirm this page")
    assert document.services[0].confirmed
    assert guidance_snapshot(document, state)["pageReviews"][scope.id] == "reviewed"


@pytest.mark.asyncio
async def test_explicit_human_unlock_allows_revision_without_creating_new_review_locks():
    document = plan_pages(composition_document())
    document.pages[0].locked = True
    agent, _ = runner(
        [
            response(
                call(
                    "propose_edits",
                    {
                        "summary": "Revise cover heading",
                        "commands": [
                            {
                                "action": "page_text",
                                "pageId": document.pages[0].id,
                                "title": "Revised cover",
                            },
                        ],
                    },
                )
            ),
            response(
                call(
                    "finish_response", {"message": "I updated the cover heading.", "questions": []}
                )
            ),
        ],
        guidance=initial_guidance(document),
    )
    outcome = await agent.run(
        document, ProposalAiRequest(message="unlock this page", expectedRevision=1, guidedVersion=0)
    )
    assert not outcome.document.pages[0].locked
    assert outcome.document.pages[0].title == "Revised cover"
