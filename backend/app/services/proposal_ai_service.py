"""Reserve once, release database sessions, run AI, then atomically save its audited result."""

import asyncio
from dataclasses import dataclass

from app.services.proposal_ai_commands import ProposalCommandContext
from app.services.proposal_ai_context import redact_ai_secrets
from app.services.proposal_ai_repository import pinned_catalog_entries
from app.services.proposal_ai_runner import ProposalAiRunner
from app.services.proposal_ai_transport import ProposalAiError
from app.services.proposal_documents import ProposalConflictError


@dataclass(frozen=True)
class ProposalAiOptions:
    model: str
    max_steps: int = 16
    on_event: object = None


def _progress_callback(repository, document_id, request, callback):
    async def event_sink(event):
        if not await repository.append_event(document_id, request, event):
            raise asyncio.CancelledError
        if callback is not None:
            await callback(event)

    return event_sink


async def _guided_context(agent, repository, original, request):
    if request.guidedVersion is not None:
        agent.guidance, agent.can_approve_company = await repository.guided_context(
            original, request
        )
        agent.context.can_approve_company = agent.can_approve_company


async def execute_proposal_ai(repository, document_id, request, client, options: ProposalAiOptions):
    request = request.model_copy(update={"message": redact_ai_secrets(request.message)})
    original = await repository.current(document_id)
    previous = await repository.receipt(document_id, request.turnId)
    if previous is not None:
        return previous
    _validate_selection(original, request)
    try:
        reserved = await repository.reserve(original, request, options.model)
    except ProposalConflictError:
        previous = await repository.receipt(document_id, request.turnId)
        if previous is not None:
            return previous
        raise
    if not reserved:
        return await repository.receipt(document_id, request.turnId)
    context = ProposalCommandContext(
        message=request.message,
        catalog=pinned_catalog_entries(original),
        media={},
    )

    agent = ProposalAiRunner(
        client=client,
        model=options.model,
        context=context,
        max_steps=options.max_steps,
        on_event=_progress_callback(repository, document_id, request, options.on_event),
        catalog_reader=repository.catalog,
        catalog_entry_reader=repository.catalog_entry,
        composer=repository.compose,
    )

    async def image_reader(identifier):
        return await repository.thumbnail(agent.working, identifier)

    agent.image_reader = image_reader
    try:
        await _guided_context(agent, repository, original, request)
        agent.context.media = await repository.media(document_id)
        outcome = await agent.run(original, request, await repository.history(document_id))
        await repository.finish(original, request, outcome)
    except asyncio.CancelledError:
        error = ProposalAiError("canceled", "AI was canceled. Your saved draft is unchanged.")
        await asyncio.shield(repository.fail(document_id, request, error, agent.diagnostics()))
        raise
    except ProposalAiError as error:
        await repository.fail(document_id, request, error, agent.diagnostics())
    except ProposalConflictError:
        error = ProposalAiError(
            "stale_revision",
            "This draft changed while AI was working. Reload to see the latest version.",
        )
        await repository.fail(document_id, request, error, agent.diagnostics())
    except (ValueError, LookupError):
        error = ProposalAiError(
            "invalid_result",
            "AI could not apply these changes. Your saved draft is unchanged; "
            "try a more specific request.",
        )
        await repository.fail(document_id, request, error, agent.diagnostics())
    return await repository.receipt(document_id, request.turnId)


def _validate_selection(document, request):
    for identifier, items in (
        (request.targetPageId, document.pages),
        (request.targetServiceId, document.services),
        (request.targetPlacementId, document.placements),
    ):
        if identifier is not None and not any(item.id == identifier for item in items):
            message = "Choose an existing proposal page, service or image before asking AI"
            raise ValueError(message)
