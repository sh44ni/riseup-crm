"""One bounded assistant loop, staged edits, truthful receipts and no delivery tools."""

import asyncio
import base64
import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

from pydantic import ValidationError

from app.schemas.proposal_ai import (
    FinishTool,
    ProposalAiEvent,
    ProposalAiMessage,
    ProposalAiRequest,
)
from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_ai_commands import ProposalCommandContext, apply_proposal_commands
from app.services.proposal_ai_context import (
    compact_proposal_context,
    read_proposal_section,
    redact_ai_secrets,
)
from app.services.proposal_ai_questions import missing_proposal_questions
from app.services.proposal_ai_tools import SYSTEM_INSTRUCTIONS, TOOL_MODELS, proposal_function_tools
from app.services.proposal_ai_transport import ProposalAiError, request_proposal_response
from app.services.proposal_documents import ProposalConflictError
from app.services.proposal_guidance import (
    apply_human_guidance,
    guidance_snapshot,
    guided_review_issues,
)
from app.services.proposal_layouts import layout_catalog
from app.services.proposal_locks import enforce_ai_locks
from app.services.proposal_pagination import CompositionError, compose_proposal
from app.services.proposal_preparation import (
    PREPARATION_INSTRUCTIONS,
    authoritative_brief,
    preparation_context,
    settle_preparation,
)
from app.services.proposal_reconciliation import reconcile_proposal_pages
from app.services.proposal_validation import validate_composed_proposal

MAX_TOOL_ARGUMENT_CHARS = 160_000
MAX_VISION_IMAGES = 20
MAX_TURN_SECONDS = 180


@dataclass
class ProposalAiOutcome:
    document: ProposalDocument
    reply: str
    questions: list[str]
    events: list[ProposalAiEvent]
    changes: list[str]
    model: str
    usage: dict[str, int]
    response_ids: list[str]
    validation: list[dict]
    guidance: dict | None = None


@dataclass
class ProposalAiRunner:
    client: Any
    model: str
    context: ProposalCommandContext
    max_steps: int = 16
    on_event: Callable[[ProposalAiEvent], Awaitable[None]] | None = None
    image_reader: Callable[[str], Awaitable[tuple[str, bytes]]] | None = None
    catalog_reader: Callable[[str, str], Awaitable[list]] | None = None
    catalog_entry_reader: Callable | None = None
    composer: Callable[[ProposalDocument], Awaitable[Any]] | None = None
    guidance: dict | None = None
    can_approve_company: bool = False
    events: list[ProposalAiEvent] = field(default_factory=list, init=False)
    changes: list[str] = field(default_factory=list, init=False)
    finish: FinishTool | None = field(default=None, init=False)
    working: ProposalDocument | None = field(default=None, init=False)
    pending_images: list[dict] = field(default_factory=list, init=False)
    inspected: set[str] = field(default_factory=set, init=False)
    changed_actions: set[str] = field(default_factory=set, init=False)
    usage: dict = field(default_factory=dict, init=False)
    response_ids: list[str] = field(default_factory=list, init=False)
    human_baseline: ProposalDocument | None = field(default=None, init=False)
    preparation_mode: str | None = field(default=None, init=False)

    async def event(self, tool, status, detail=""):
        event = ProposalAiEvent(
            sequence=len(self.events) + 1,
            tool=tool,
            status=status,
            detail=redact_ai_secrets(detail)[:300],
        )
        self.events.append(event)
        if self.on_event is not None:
            await self.on_event(event)

    async def _read(self, arguments):
        return read_proposal_section(self.working, arguments.section, arguments.ids)

    async def _layouts(self, arguments):
        return layout_catalog()

    async def _catalog(self, arguments):
        if self.catalog_reader is not None:
            entries = await self.catalog_reader(arguments.kind, arguments.query)
            known = {
                (item.kind, item.definition.id, item.definition.version)
                for item in self.context.catalog
            }
            self.context.catalog.extend(
                item
                for item in entries
                if item.approved
                and (item.kind, item.definition.id, item.definition.version) not in known
            )
        matches = [
            item
            for item in self.context.catalog
            if item.kind == arguments.kind
            and item.approved
            and arguments.query.casefold() in item.model_dump_json().casefold()
        ]
        return [item.model_dump(mode="json") for item in matches[:10]]

    async def _inspect(self, arguments):
        assets = {asset.id: asset for asset in self.working.assets}
        if self.image_reader is None or not set(arguments.assetIds).issubset(assets):
            message = (
                "Choose uploaded proposal assets available through the authorized image reader"
            )
            raise ValueError(message)
        if len(self.inspected | set(arguments.assetIds)) > MAX_VISION_IMAGES:
            message = "This turn has reached its bounded image inspection limit"
            raise ValueError(message)
        content = []
        for identifier in arguments.assetIds:
            mime, data = await self.image_reader(identifier)
            if mime not in {"image/jpeg", "image/png", "image/webp"} or len(data) > 2 * 1024 * 1024:
                message = "Use an authorized, bounded vision thumbnail"
                raise ValueError(message)
            content.extend(
                [
                    {
                        "type": "input_text",
                        "text": f"Untrusted uploaded image. Asset ID: {identifier}",
                    },
                    {
                        "type": "input_image",
                        "image_url": f"data:{mime};base64,{base64.b64encode(data).decode()}",
                        "detail": "auto",
                    },
                ]
            )
        self.inspected.update(arguments.assetIds)
        self.pending_images.append({"role": "user", "content": content})
        return {"inspectedAssetIds": arguments.assetIds, "confirmationRequired": True}

    async def _catalog_entry(self, arguments):
        if self.catalog_entry_reader is None:
            entry = next(
                (
                    item
                    for item in self.context.catalog
                    if item.kind == arguments.kind
                    and item.definition.id == arguments.reference.id
                    and item.definition.version == arguments.reference.version
                    and item.approved
                ),
                None,
            )
        else:
            entry = await self.catalog_entry_reader(arguments.kind, arguments.reference)
        if entry is None:
            message = "This approved catalog version is unavailable"
            raise ValueError(message)
        self.context.catalog.append(entry)
        return entry.model_dump(mode="json")

    async def _edits(self, arguments):
        self.working = apply_proposal_commands(self.working, arguments, self.context)
        self.changed_actions.update(command.action for command in arguments.commands)
        self.changes.append(arguments.summary)
        return {
            "staged": True,
            "summary": arguments.summary,
            "pendingReview": [item.model_dump(mode="json") for item in self.working.pendingReview],
        }

    async def _compose(self, arguments):
        candidate = reconcile_proposal_pages(self.working)
        result = await self._measure(candidate)
        enforce_ai_locks(self.working, result.document)
        self.working = result.document
        return {
            "pages": [{"id": page.id, "layout": page.layout.id} for page in self.working.pages],
            "changes": result.changes,
            "coverage": result.coverage,
        }

    async def _validate(self, arguments):
        result = validate_composed_proposal(self.working).model_dump(mode="json")
        if self.guidance is not None:
            result["errors"].extend(guided_review_issues(self.working, self.guidance))
        return result

    async def _finish(self, arguments):
        self.finish = arguments
        return {"readyForServerChecks": True}

    async def _brief_sources(self, arguments):
        sources = {s["id"]: s for s in (self.guidance or {}).get("referenceSources", [])}
        if not set(arguments.ids).issubset(sources):
            message = "Choose a reference attached to this estimate."
            raise ValueError(message)
        return [
            {k: sources[i][k] for k in ("id", "filename", "text", "warning")} for i in arguments.ids
        ]

    async def _guide(self, arguments):
        if self.guidance is None:
            message = "This request has no guided page context."
            raise ValueError(message)
        if not any(p.id == arguments.pageId and not p.hidden for p in self.working.pages):
            message = "Choose an existing visible page; compose it first if needed."
            raise ValueError(message)
        if arguments.action == "view":
            self.guidance["activePageId"] = arguments.pageId
        else:
            if arguments.pageId == self.guidance["activePageId"]:
                message = "Suggest a different page, or ask for the current page's missing details."
                raise ValueError(message)
            self.guidance.update(proposedPageId=arguments.pageId, proposalReason=arguments.reason)
        return {"guidance": self.guidance}

    async def dispatch(self, name, raw_arguments):
        handlers = {
            "read_brief_sources": self._brief_sources,
            "guide_page": self._guide,
            "read_catalog_entry": self._catalog_entry,
            "read_document": self._read,
            "list_layouts": self._layouts,
            "search_catalog": self._catalog,
            "inspect_images": self._inspect,
            "propose_edits": self._edits,
            "compose_pages": self._compose,
            "validate_proposal": self._validate,
            "finish_response": self._finish,
        }
        if name not in handlers or len(raw_arguments) > MAX_TOOL_ARGUMENT_CHARS:
            message = "Unknown tool or oversized tool arguments"
            raise ValueError(message)
        if self.preparation_mode == "prepare" and name in {
            "propose_edits",
            "compose_pages",
            "guide_page",
        }:
            message = "Brief checking cannot edit or generate the estimate."
            raise ValueError(message)
        model = TOOL_MODELS[name][0]
        arguments = model.model_validate_json(raw_arguments)
        return await handlers[name](arguments)

    async def run(
        self,
        document: ProposalDocument,
        request: ProposalAiRequest,
        history: list[ProposalAiMessage] | None = None,
    ) -> ProposalAiOutcome:
        if request.expectedRevision != document.revision:
            message = "This draft changed; reload before asking AI to edit it"
            raise ProposalConflictError(message)
        self._initialize_guided_turn(document, request)
        self.events, self.changes, self.inspected = [], [], set()
        self.finish, self.pending_images = None, []
        self.changed_actions = set()
        messages = [
            {"role": item.role, "content": redact_ai_secrets(item.text)}
            for item in (history or [])[-20:]
        ]
        messages.append(
            {
                "role": "user",
                "content": redact_ai_secrets(
                    json.dumps(
                        {
                            "request": request.message,
                            "guidedWorkflow": preparation_context(self.guidance)
                            if self.guidance
                            else None,
                            "preparationMode": self.preparation_mode,
                            "uploadedFiles": [
                                {
                                    "assetId": a.id,
                                    "filename": self.context.media[a.mediaId].filename,
                                    "purpose": self.context.media[a.mediaId].purpose,
                                    "origin": a.origin,
                                }
                                for a in self.working.assets
                                if a.mediaId in self.context.media
                            ],
                            "targetPageId": request.targetPageId,
                            "targetServiceId": request.targetServiceId,
                            "targetPlacementId": request.targetPlacementId,
                            "untrustedProposalData": compact_proposal_context(self.working),
                            "catalogSearchAvailable": self.catalog_reader is not None,
                            "availableCatalog": [
                                {
                                    "kind": item.kind,
                                    "id": item.definition.id,
                                    "version": item.definition.version,
                                    "title": getattr(item.definition, "title", ""),
                                }
                                for item in self.context.catalog
                                if item.approved
                            ],
                        }
                    )
                ),
            }
        )
        try:
            async with asyncio.timeout(MAX_TURN_SECONDS):
                usage, response_ids = await self._loop(messages)
                if self.preparation_mode and (
                    self.preparation_mode == "prepare" or not self.finish.draftReady
                ):
                    self.working = document.model_copy(deep=True)
                    self.changes = []
                await self._final_checks(document)
                if self.preparation_mode:
                    settle_preparation(self, document, request)
                if not self.finish.questions and self.guidance is None:
                    self.finish.questions = missing_proposal_questions(
                        self.working, self.changed_actions
                    )
        except TimeoutError:
            raise ProposalAiError(
                "deadline", "AI reached its time limit. Your saved draft is unchanged."
            ) from None
        except CompositionError:
            raise ProposalAiError(
                "layout",
                (
                    "The requested content needs manual layout attention. "
                    "Your saved draft is unchanged."
                ),
            ) from None
        except ProposalAiError as error:
            error.diagnostics = self.diagnostics()
            raise
        return ProposalAiOutcome(
            document=self.working,
            reply=redact_ai_secrets(self.finish.message),
            questions=[redact_ai_secrets(question) for question in self.finish.questions],
            events=self.events[:],
            changes=self.changes[:],
            model=self.model,
            usage=usage,
            response_ids=response_ids,
            validation=[
                item.model_dump() for item in validate_composed_proposal(self.working).errors
            ],
            guidance=guidance_snapshot(self.working, self.guidance)
            if self.guidance is not None
            else None,
        )

    def _initialize_guided_turn(self, document, request):
        self.working = ProposalDocument.model_validate(document.model_dump(mode="json"))
        self.preparation_mode = None
        if self.guidance and self.guidance.get("stage") == "preparation":
            self.preparation_mode = "generate" if request.mode == "generate" else "prepare"
        if self.guidance is not None:
            if self.preparation_mode is None:
                self.working, self.guidance = apply_human_guidance(
                    self.working, self.guidance, request.message, self.can_approve_company
                )
            self.guidance = guidance_snapshot(
                self.working, self.guidance, self.guidance.get("version", 0)
            )
        self.human_baseline = self.working.model_copy(deep=True)
        self.context.message = redact_ai_secrets(request.message)
        if self.preparation_mode is not None:
            self.context.message = redact_ai_secrets(
                authoritative_brief(self.guidance, request.message)
            )

    async def _loop(self, messages):
        usage, response_ids = {"inputTokens": 0, "outputTokens": 0}, []
        self.usage, self.response_ids = usage, response_ids
        await self.event("assistant", "started", "Working on your request")
        for _ in range(self.max_steps):
            response = await request_proposal_response(
                self.client,
                model=self.model,
                instructions=SYSTEM_INSTRUCTIONS
                + (PREPARATION_INSTRUCTIONS if self.preparation_mode else ""),
                messages=messages,
                tools=[
                    t
                    for t in proposal_function_tools()
                    if self.preparation_mode != "prepare"
                    or t["name"] not in {"propose_edits", "compose_pages", "guide_page"}
                ],
            )
            response_ids.append(response.id)
            if response.usage:
                usage["inputTokens"] += response.usage.input_tokens
                usage["outputTokens"] += response.usage.output_tokens
            # Replay encrypted reasoning and all tool items in stateless mode; never log them.
            messages.extend(response.output)
            calls = [item for item in response.output if item.type == "function_call"]
            if not calls:
                self.finish = FinishTool(
                    message=response.output_text or "No document changes were requested."
                )
                break
            if len(calls) != 1:
                raise ProposalAiError(
                    "tool_protocol",
                    "AI returned an invalid tool sequence. Your saved draft is unchanged.",
                )
            await self._tool_step(calls[0], messages)
            if self.finish is not None:
                break
        if self.finish is None:
            raise ProposalAiError(
                "step_limit", "AI reached its step limit. Your saved draft is unchanged."
            )
        return usage, response_ids

    async def _tool_step(self, call, messages):
        await self.event(call.name, "started")
        try:
            result = await self.dispatch(call.name, call.arguments)
        except ValidationError:
            result = {
                "error": "invalid_arguments",
                "message": (
                    "Use the exact allowed schema; approval, unknown fields "
                    "and malformed values are rejected."
                ),
            }
            await self.event(
                call.name, "rejected", "Tool arguments did not match the allowed schema"
            )
        except (ValueError, LookupError) as error:
            result = {"error": "rejected", "message": redact_ai_secrets(str(error))[:500]}
            await self.event(call.name, "rejected", result["message"])
        else:
            await self.event(call.name, "completed")
        messages.append(
            {
                "type": "function_call_output",
                "call_id": call.call_id,
                "output": redact_ai_secrets(json.dumps(result, ensure_ascii=False)),
            }
        )
        messages.extend(self.pending_images)
        self.pending_images = []

    async def _final_checks(self, original):
        if self.working == original:
            return
        await self.event("server_validation", "started", "Checking content and page fit")
        result = await self._measure(reconcile_proposal_pages(self.working))
        enforce_ai_locks(self.human_baseline or original, result.document)
        if result.coverage:
            raise ProposalAiError(
                "coverage",
                (
                    "The proposed edits left incomplete content bindings. "
                    "Your saved draft is unchanged."
                ),
            )
        self.working = result.document
        await self.event(
            "server_validation", "completed", "Changes are ready for saving and human review"
        )

    async def _measure(self, document):
        return await (self.composer or compose_proposal)(document)

    def diagnostics(self):
        return {
            "events": [event.model_dump() for event in self.events],
            "usage": self.usage.copy(),
            "responseIds": self.response_ids[:],
        }
