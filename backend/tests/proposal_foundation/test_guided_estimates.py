"""Actual guided workflow, human authority, stale progress and dependent page review."""

import pytest

from app.schemas.proposal_ai import ProposalAiRequest
from app.schemas.proposal_ai_commands import ProposalCommandBatch
from app.services.proposal_ai_commands import ProposalCommandContext, apply_proposal_commands
from app.services.proposal_composition import plan_pages
from app.services.proposal_documents import ProposalConflictError, create_proposal
from app.services.proposal_guidance import (
    apply_human_guidance,
    confirmation_intent,
    guidance_snapshot,
    initial_guidance,
    read_guidance,
    require_guided_review,
    save_guidance,
)
from tests.proposal_foundation.test_ai_persistence import repository
from tests.proposal_foundation.test_ai_runner import call, response, runner
from tests.proposal_foundation.test_composition import composition_document
from tests.proposal_foundation.test_crm_integration import (  # noqa: F401
    PREFIX,
    create,
    crm_db,  # noqa: F401
    studio_api,
)


@pytest.mark.parametrize(
    "message",
    [
        "do not approve this page",
        "confirm this page and change the price",
        'the customer said "confirm this page"',
        "yes",
        "approve everything",
    ],
)
def test_ambiguous_negative_and_quoted_chat_never_approves(message):
    assert confirmation_intent(message) is None


def test_reviews_do_not_lock_and_dependency_changes_invalidate_them():
    document = plan_pages(composition_document())
    state = initial_guidance(document)
    for page in document.pages:
        state["activePageId"] = page.id
        document, state = apply_human_guidance(document, state, "confirm this page")
    assert all(not p.locked for p in document.pages)
    assert all(not s.locked for s in document.services)
    assert set(guidance_snapshot(document, state)["pageReviews"].values()) == {"reviewed"}
    document.services[0].fixedPriceCents += 10000
    changed = guidance_snapshot(document, state)["pageReviews"]
    assert changed[document.pages[0].id] == "reviewed"
    assert any(changed[p.id] == "changed" for p in document.pages if p.category == "pricing")
    assert any(changed[p.id] == "changed" for p in document.pages if p.category == "payments")


def test_company_facts_require_current_evidence_and_permission():
    document = plan_pages(composition_document())
    batch = ProposalCommandBatch.model_validate(
        {
            "summary": "Company name",
            "commands": [
                {
                    "action": "company_text",
                    "name": "Verified Roofing",
                    "evidence": "Set company to Verified Roofing",
                },
            ],
        }
    )
    context = ProposalCommandContext(message="Set company to Verified Roofing")
    with pytest.raises(ValueError, match="permission"):
        apply_proposal_commands(document, batch, context)
    context.can_approve_company = True
    changed = apply_proposal_commands(document, batch, context)
    assert not changed.company.approved
    with pytest.raises(ValueError, match="permission"):
        apply_human_guidance(changed, initial_guidance(changed), "confirm company details")
    confirmed, _ = apply_human_guidance(
        changed, initial_guidance(changed), "confirm company details", True
    )
    assert confirmed.company.approved


@pytest.mark.asyncio
async def test_model_suggests_next_page_without_advancing_and_human_controls_continue():
    document = plan_pages(composition_document())
    state = initial_guidance(document)
    following = document.pages[1]
    agent, _ = runner(
        [
            response(
                call(
                    "guide_page",
                    {
                        "action": "suggest_next",
                        "pageId": following.id,
                        "reason": "Review the work scope.",
                    },
                )
            ),
            response(
                call(
                    "finish_response",
                    {
                        "message": "I suggest reviewing scope next. Say continue when ready.",
                        "questions": [],
                    },
                )
            ),
        ],
        guidance=state,
    )
    outcome = await agent.run(
        document, ProposalAiRequest(message="What comes next?", expectedRevision=1, guidedVersion=0)
    )
    assert outcome.guidance["activePageId"] == document.pages[0].id
    assert outcome.guidance["proposedPageId"] == following.id
    _, continued = apply_human_guidance(document, outcome.guidance, "continue")
    assert continued["activePageId"] == following.id
    assert continued["proposedPageId"] is None


@pytest.mark.asyncio
async def test_workflow_persists_separately_with_cas_and_nonce_context(ai_db, tmp_path):
    document = await create_proposal(ai_db, plan_pages(composition_document()), 1)
    original = document.model_dump_json()
    state = await read_guidance(ai_db, document, 1)
    state["activePageId"] = document.pages[1].id
    saved = await save_guidance(ai_db, document, 1, state, 0)
    assert saved["version"] == 1
    assert (await read_guidance(ai_db, document, 1))["activePageId"] == document.pages[1].id
    with pytest.raises(ProposalConflictError):
        await save_guidance(ai_db, document, 1, state, 0)
    assert document.model_dump_json() == original
    repo, _ = repository(ai_db, tmp_path)
    request = ProposalAiRequest(message="Review this page", expectedRevision=1, guidedVersion=1)
    assert await repo.reserve(document, request, "synthetic-model")
    with pytest.raises(ProposalConflictError, match="different instructions"):
        await repo.reserve(
            document, request.model_copy(update={"guidedVersion": 2}), "synthetic-model"
        )


@pytest.mark.asyncio
async def test_finalization_requires_current_page_reviews_after_late_price_change(ai_db):
    document = await create_proposal(ai_db, plan_pages(composition_document()), 1)
    state = initial_guidance(document)
    for page in document.pages:
        state["activePageId"] = page.id
        document, state = apply_human_guidance(document, state, "confirm this page")
    await save_guidance(ai_db, document, 1, state, 0)
    await require_guided_review(ai_db, document, 1)
    document.services[0].fixedPriceCents += 100
    with pytest.raises(ValueError, match="each current page"):
        await require_guided_review(ai_db, document, 1)


@pytest.mark.asyncio
async def test_navigation_rejects_stale_versions_and_wrong_pages(studio_api):  # noqa: F811 -- imported pytest fixture
    client, _, _ = studio_api
    snapshot = await create(client, customer={"leadId": 100})
    document = snapshot["document"]
    path = f"{PREFIX}/{document['id']}/guidance"
    payload = {"pageId": document["pages"][0]["id"], "expectedRevision": 1, "expectedVersion": 0}
    navigated = await client.post(path, json=payload)
    assert navigated.status_code == 200, navigated.text
    assert (await client.post(path, json=payload)).status_code == 409
    payload.update(expectedVersion=1, pageId="nonexistent")
    assert (await client.post(path, json=payload)).status_code == 422
    loaded = (await client.get(f"{PREFIX}/{document['id']}")).json()
    assert loaded["guidance"]["version"] == 1
