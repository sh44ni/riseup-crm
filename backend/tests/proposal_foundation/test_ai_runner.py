import json
from types import SimpleNamespace

import httpx2
import pytest
from openai import AuthenticationError

from app.schemas.proposal_ai import ProposalAiRequest
from app.services.proposal_ai_commands import ProposalCommandContext
from app.services.proposal_ai_runner import ProposalAiRunner
from app.services.proposal_ai_tools import proposal_function_tools
from app.services.proposal_ai_transport import ProposalAiError
from app.services.proposal_composition import plan_pages
from app.services.proposal_documents import ProposalConflictError
from tests.proposal_foundation.test_composition import composition_document


def call(name, arguments):
    return SimpleNamespace(
        type="function_call", name=name, call_id="call-" + name, arguments=json.dumps(arguments)
    )


def response(item=None):
    return SimpleNamespace(
        status="completed",
        id="synthetic-response",
        output=[item] if item else [],
        output_text="No changes requested.",
        usage=SimpleNamespace(input_tokens=10, output_tokens=5),
    )


class FakeResponses:
    def __init__(self, steps):
        self.steps, self.requests = list(steps), []

    async def create(self, **request):
        self.requests.append(request)
        if not self.steps:
            message = "Unexpected extra API call"
            raise AssertionError(message)
        step = self.steps.pop(0)
        if isinstance(step, Exception):
            raise step
        return step


def runner(steps, message="Change repair to $750", **kwargs):
    responses = FakeResponses(steps)
    return ProposalAiRunner(
        client=SimpleNamespace(responses=responses),
        model="configured-test-model",
        context=ProposalCommandContext(message=message),
        **kwargs,
    ), responses


def test_all_function_schemas_are_closed_and_strict():
    def check(node):
        if isinstance(node, list):
            for item in node:
                check(item)
        elif isinstance(node, dict):
            if node.get("type") == "object":
                assert node.get("additionalProperties") is False
                assert set(node.get("required", [])) == set(node.get("properties", {}))
            assert "oneOf" not in node
            for value in node.values():
                check(value)

    for tool in proposal_function_tools():
        assert tool["strict"] is True
        check(tool["parameters"])


@pytest.mark.asyncio
async def test_real_tool_loop_stages_price_only_and_checks_actual_page_fit_before_returning():
    document = plan_pages(composition_document())
    agent, responses = runner(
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
                        "summary": "Updated repair price",
                    },
                )
            ),
            response(
                call(
                    "finish_response",
                    {"message": "Repair price updated for review.", "questions": []},
                )
            ),
        ]
    )
    result = await agent.run(
        document, ProposalAiRequest(message="Change repair to $750", expectedRevision=1)
    )
    assert result.document.services[0].fixedPriceCents == 75000
    assert result.document.services[0].scope == document.services[0].scope
    assert result.document.revision == 1
    assert document.services[0].fixedPriceCents == 120000
    assert result.events[-1].tool == "server_validation"
    assert result.events[-1].status == "completed"
    assert all(
        request["store"] is False and request["parallel_tool_calls"] is False
        for request in responses.requests
    )
    assert result.validation


@pytest.mark.asyncio
async def test_unknown_execution_tool_is_rejected_without_document_changes():
    document = plan_pages(composition_document())
    agent, _ = runner(
        [
            response(call("execute_sql", {"sql": "DELETE FROM estimates"})),
            response(
                call(
                    "finish_response",
                    {"message": "That operation is unavailable.", "questions": []},
                )
            ),
        ]
    )
    result = await agent.run(
        document, ProposalAiRequest(message="Do the requested edit", expectedRevision=1)
    )
    assert result.document == document
    assert any(
        event.status == "rejected" and event.tool == "execute_sql" for event in result.events
    )


@pytest.mark.asyncio
async def test_stale_revision_does_not_call_the_api():
    agent, responses = runner([])
    with pytest.raises(ProposalConflictError, match="changed"):
        await agent.run(
            composition_document(), ProposalAiRequest(message="Change a title", expectedRevision=2)
        )
    assert not responses.requests


@pytest.mark.asyncio
async def test_authentication_failure_after_staging_never_changes_source_or_exposes_secret():
    document = composition_document()
    sensitive = "sk-" + "x" * 50
    error = AuthenticationError(
        "Incorrect key: " + sensitive,
        response=httpx2.Response(
            401, request=httpx2.Request("POST", "https://api.openai.com/v1/responses")
        ),
        body={},
    )
    agent, _ = runner(
        [
            response(
                call(
                    "propose_edits",
                    {
                        "commands": [{"action": "project_text", "title": "Staged title"}],
                        "summary": "Changed title",
                    },
                )
            ),
            error,
        ]
    )
    with pytest.raises(ProposalAiError) as caught:
        await agent.run(document, ProposalAiRequest(message="Change the title", expectedRevision=1))
    assert caught.value.code == "authentication"
    assert sensitive not in str(caught.value)
    assert document.title == "Roof repair & maintenance"


@pytest.mark.asyncio
async def test_prompt_keys_are_redacted_and_step_budget_stops_repeated_tools():
    sensitive = "sk-" + "x" * 50
    agent, responses = runner(
        [response(call("read_document", {"section": "project", "ids": []}))], max_steps=1
    )
    with pytest.raises(ProposalAiError) as caught:
        await agent.run(
            composition_document(),
            ProposalAiRequest(message="Use this key " + sensitive, expectedRevision=1),
        )
    assert caught.value.code == "step_limit"
    assert sensitive not in responses.requests[0]["input"][0]["content"]
