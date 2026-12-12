"""Complete-first-draft intake: saved ingredients, read-only checks and atomic generation."""

import io
import json
from uuid import uuid4

import pytest
from pypdf import PdfWriter

from app.schemas.proposal_ai import ProposalAiRequest
from app.schemas.proposal_document import PaymentSchedule
from app.services.proposal_composition import plan_pages
from app.services.proposal_guidance import initial_guidance
from app.services.proposal_preparation import reference_text
from tests.proposal_foundation.test_ai_runner import call, response, runner
from tests.proposal_foundation.test_composition import composition_document
from tests.proposal_foundation.test_crm_integration import (  # noqa: F401
    PREFIX,
    create,
    crm_db,
    staff,
    studio_api,
)


def empty_document():
    document = composition_document()
    document.title = ""
    document.services = []
    document.offers = []
    document.paymentSchedule = PaymentSchedule()
    return plan_pages(document)


def finish(**values):
    return response(
        call("finish_response", {"message": "Ready for review.", "questions": [], **values})
    )


@pytest.mark.asyncio
async def test_check_cannot_edit_or_approve_and_retains_human_answers():
    document = empty_document()
    state = initial_guidance(document)
    state["brief"] = "Repair the flashing."
    agent, provider = runner(
        [
            response(
                call(
                    "propose_edits",
                    {
                        "summary": "Forbidden partial cover",
                        "commands": [{"action": "project_text", "title": "Premature cover"}],
                    },
                )
            ),
            finish(questions=["What price should I use?"], draftReady=True),
        ],
        guidance=state,
    )
    outcome = await agent.run(
        document, ProposalAiRequest(message="continue", mode="prepare", expectedRevision=1)
    )
    assert outcome.document == document
    assert not outcome.changes
    assert outcome.guidance["stage"] == "preparation"
    assert outcome.guidance["answers"] == ["continue"]
    assert outcome.guidance["missingQuestions"] == ["What price should I use?"]
    assert not outcome.guidance["reviews"]
    assert any(e.tool == "propose_edits" and e.status == "rejected" for e in outcome.events)
    assert "propose_edits" not in {t["name"] for t in provider.requests[0]["tools"]}


@pytest.mark.asyncio
async def test_generate_builds_whole_estimate_using_saved_human_brief():
    document = empty_document()
    state = initial_guidance(document)
    state["brief"] = "Repair flashing for $750. No warranty. Full balance after completion."
    commands = [
        {
            "action": "project_text",
            "title": "Flashing repair",
            "summary": "Repair the roof flashing.",
        },
        {
            "action": "service_text",
            "serviceId": "repair",
            "title": "Flashing repair",
            "scope": [{"id": "repair-1", "text": "Repair the roof flashing."}],
        },
        {
            "action": "service_price",
            "serviceId": "repair",
            "pricingModel": "fixed",
            "amountCents": 75000,
            "evidence": "Repair flashing for $750",
        },
        {
            "action": "service_warranty",
            "serviceId": "repair",
            "noWarranty": True,
            "evidence": "No warranty",
        },
        {
            "action": "offer",
            "offer": {"id": "one", "title": "Flashing repair", "serviceIds": ["repair"]},
        },
        {"action": "select_offer", "offerId": "one"},
        {
            "action": "payments",
            "milestones": [
                {
                    "id": "completion",
                    "title": "Completion",
                    "trigger": "After completion",
                    "kind": "balance",
                }
            ],
            "evidence": "Full balance after completion",
        },
    ]
    agent, _ = runner(
        [
            response(
                call(
                    "propose_edits", {"commands": commands, "summary": "Prepared complete estimate"}
                )
            ),
            response(call("compose_pages", {})),
            finish(draftReady=True),
        ],
        guidance=state,
    )
    outcome = await agent.run(
        document,
        ProposalAiRequest(message="Create first draft", mode="generate", expectedRevision=1),
    )
    assert outcome.guidance["stage"] == "review"
    assert outcome.document.services[0].fixedPriceCents == 75000
    assert outcome.document.paymentSchedule.milestones[0].kind == "balance"
    assert {p.category for p in outcome.document.pages} >= {"cover", "scope", "pricing", "payments"}
    assert not outcome.guidance["reviews"]
    assert outcome.document.pendingReview
    assert not any(p.locked for p in outcome.document.pages)
    assert not document.services


@pytest.mark.asyncio
async def test_cover_only_generation_is_discarded_and_references_are_not_price_authority():
    document = empty_document()
    state = initial_guidance(document)
    state["referenceSources"] = [
        {
            "id": "source-one",
            "filename": "notes.txt",
            "text": "Repair price $750",
            "warning": "",
            "storageKey": "private/secret",
        }
    ]
    agent, provider = runner(
        [
            response(call("read_brief_sources", {"ids": ["source-one"]})),
            response(
                call(
                    "propose_edits",
                    {
                        "commands": [{"action": "project_text", "title": "Cover only"}],
                        "summary": "Cover",
                    },
                )
            ),
            finish(draftReady=True),
        ],
        guidance=state,
    )
    outcome = await agent.run(
        document,
        ProposalAiRequest(message="Create first draft", mode="generate", expectedRevision=1),
    )
    assert outcome.document == document
    assert outcome.guidance["stage"] == "preparation"
    assert outcome.questions
    assert not outcome.changes
    assert "Repair price $750" not in agent.context.message
    initial = json.loads(provider.requests[0]["input"][0]["content"])
    assert "storageKey" not in initial["guidedWorkflow"]["referenceSources"][0]


def test_reference_extraction_reports_scanned_pdf_and_redacts_secrets():
    writer = PdfWriter()
    writer.add_blank_page(width=100, height=100)
    stream = io.BytesIO()
    writer.write(stream)
    text, mime, warning = reference_text(stream.getvalue(), "scan.pdf")
    assert not text
    assert mime == "application/pdf"
    assert "images" in warning
    secret = "sk-" + "x" * 50
    assert secret not in reference_text(("Job notes " + secret).encode(), "notes.md")[0]
    with pytest.raises(ValueError, match="PDF"):
        reference_text(b"notes", "notes.exe")


@pytest.mark.asyncio
async def test_saved_brief_and_reference_survive_reload_and_enforce_version(studio_api):  # noqa: F811 -- imported fixture
    client, _, _db = studio_api
    initial = await create(client, customer={"clientId": 10})
    identifier = initial["document"]["id"]
    revision = initial["document"]["revision"]
    payload = {
        "brief": "Repair flashing; use the map.",
        "expectedRevision": revision,
        "expectedVersion": 0,
    }
    saved = await client.put(f"{PREFIX}/{identifier}/brief", json=payload)
    assert saved.status_code == 200, saved.text
    snapshot = saved.json()
    assert snapshot["guidance"]["stage"] == "preparation"
    assert snapshot["document"] == initial["document"]
    assert (await client.put(f"{PREFIX}/{identifier}/brief", json=payload)).status_code == 409
    token = str(uuid4())
    uploaded = await client.post(
        f"{PREFIX}/{identifier}/brief/references",
        data={
            "token": token,
            "expectedRevision": revision,
            "expectedVersion": snapshot["guidance"]["version"],
        },
        files={"file": ("job-notes.txt", b"Keep the existing copper flashing.", "text/plain")},
    )
    assert uploaded.status_code == 200, uploaded.text
    snapshot = (await client.get(f"{PREFIX}/{identifier}")).json()
    assert snapshot["guidance"]["brief"] == payload["brief"]
    assert (
        snapshot["guidance"]["referenceSources"][0]["text"] == "Keep the existing copper flashing."
    )
    removed = await client.post(
        f"{PREFIX}/{identifier}/brief/references/{token}/remove",
        json={"expectedRevision": revision, "expectedVersion": snapshot["guidance"]["version"]},
    )
    assert removed.status_code == 200, removed.text
    assert removed.json()["guidance"]["referenceSources"] == []
    malformed = await client.post(
        f"{PREFIX}/{identifier}/brief/references",
        data={
            "token": str(uuid4()),
            "expectedRevision": revision,
            "expectedVersion": removed.json()["guidance"]["version"],
        },
        files={"file": ("broken.pdf", b"not a PDF", "application/pdf")},
    )
    assert malformed.status_code == 422


@pytest.mark.asyncio
async def test_brief_scope_pending_request_and_generation_nonce_are_enforced(studio_api, tmp_path):  # noqa: F811 -- imported fixture
    from app.schemas.proposal_document import ProposalDocument
    from app.services.proposal_documents import ProposalConflictError
    from tests.proposal_foundation.test_ai_persistence import repository

    client, state, db = studio_api
    snapshot = await create(client, customer={"clientId": 10})
    document = ProposalDocument.model_validate(snapshot["document"])
    path = f"{PREFIX}/{document.id}/brief"
    payload = {"brief": "My instructions", "expectedRevision": 1, "expectedVersion": 0}
    state.user = staff(2)
    assert (await client.put(path, json=payload)).status_code == 404
    state.user = staff()
    repo, _ = repository(db, tmp_path)
    request = ProposalAiRequest(
        message="Check the brief", mode="prepare", expectedRevision=1, guidedVersion=0
    )
    assert await repo.reserve(document, request, "synthetic-model")
    assert (await client.put(path, json=payload)).status_code == 409
    with pytest.raises(ProposalConflictError, match="different instructions"):
        await repo.reserve(
            document, request.model_copy(update={"mode": "generate"}), "synthetic-model"
        )
