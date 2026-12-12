"""Short owner-scoped transactions; no database connection is held during model calls."""

from uuid import uuid5

from sqlalchemy import func, select, text, update
from sqlalchemy.dialects.postgresql import insert

from app.models.proposal_document import (
    ProposalAiRun,
    ProposalCatalogVersion,
    ProposalMediaRecord,
    ProposalRevision,
)
from app.schemas.proposal_ai import ProposalAiMessage
from app.schemas.proposal_catalog import CATALOG_ADAPTER, PaymentCatalogEntry, WarrantyCatalogEntry
from app.schemas.proposal_document import ProposalDocument
from app.schemas.proposal_media import ProposalMediaManifest
from app.services.proposal_ai_context import redact_ai_secrets
from app.services.proposal_catalog import read_catalog_version
from app.services.proposal_documents import (
    ProposalConflictError,
    ProposalNotFoundError,
    RevisionChange,
    read_proposal,
    save_proposal,
)
from app.services.proposal_guidance import read_guidance, save_guidance
from app.services.proposal_media import (
    read_media_manifest,
    read_verified_blob,
    resolved_proposal_media,
)
from app.services.proposal_media_context import authorized_images, proposal_image_context
from app.services.proposal_pagination import compose_proposal
from app.services.proposal_validation import validate_composed_proposal

MAX_HISTORY_CHARS = 40_000


def _run_receipt(run):
    return {
        "turnId": str(run.request_token),
        "status": run.status,
        "expectedRevision": run.expected_revision,
        "revision": run.resulting_revision,
        "reply": run.reply,
        "questions": run.questions,
        "events": run.trace,
        "usage": run.usage,
        "model": run.model,
        "errorCode": run.error_code,
    }


class ProposalAiRepository:
    """Construct with authenticated actor/authorized owner context, never request-body IDs."""

    def __init__(  # noqa: PLR0913 -- Optional authorization and projection hooks share one atomic save.
        self,
        session_factory,
        *,
        owner_id: int,
        actor_id: int,
        media_store,
        authorize=None,
        on_save=None,
    ):
        self.sessions, self.owner_id, self.actor_id = session_factory, owner_id, actor_id
        self.media_store = media_store
        self.authorize, self.on_save = authorize, on_save

    async def current(self, document_id):
        async with self.sessions() as db:
            return await read_proposal(db, document_id, self.owner_id)

    async def guided_context(self, document, request):
        if request.guidedVersion is None:
            return None, False
        async with self.sessions() as db:
            state = await read_guidance(db, document, self.owner_id)
            if state["version"] != request.guidedVersion:
                message = "Page progress changed. Reload before continuing."
                raise ProposalConflictError(message)
            if state.get("stage") != "preparation" and request.mode != "edit":
                message = "The first draft is ready. Continue in estimate review."
                raise ValueError(message)
            actor = await self.authorize(db, document.id) if self.authorize else None
            from app.core.permissions import has_permission

            return state, bool(actor and has_permission(actor, "settings:edit"))

    async def receipt(self, document_id, token):
        async with self.sessions() as db:
            run = await db.scalar(
                select(ProposalAiRun).where(
                    ProposalAiRun.document_id == document_id,
                    ProposalAiRun.owner_id == self.owner_id,
                    ProposalAiRun.request_token == token,
                )
            )
            if run is None:
                return None
            result = _run_receipt(run)
            if run.resulting_revision is not None:
                payload = await db.scalar(
                    select(ProposalRevision.document).where(
                        ProposalRevision.document_id == document_id,
                        ProposalRevision.revision == run.resulting_revision,
                    )
                )
                document = ProposalDocument.model_validate(payload)
                result["document"] = document.model_dump(mode="json")
                result["validation"] = [
                    item.model_dump() for item in validate_composed_proposal(document).errors
                ]
            return result

    async def reserve(self, document, request, model):
        async with self.sessions() as db:
            current = await read_proposal(db, document.id, self.owner_id)
            if current.revision != request.expectedRevision:
                message = "This draft changed; reload before asking AI to edit it"
                raise ProposalConflictError(message)
            await db.execute(
                update(ProposalAiRun)
                .where(
                    ProposalAiRun.document_id == document.id,
                    ProposalAiRun.owner_id == self.owner_id,
                    ProposalAiRun.status == "pending",
                    ProposalAiRun.created_at < func.now() - text("interval '5 minutes'"),
                )
                .values(
                    status="failed",
                    error_code="interrupted",
                    finished_at=func.now(),
                    reply="The previous AI request was interrupted. Your saved draft is unchanged.",
                )
            )
            inserted = await db.scalar(
                insert(ProposalAiRun)
                .values(
                    id=uuid5(document.id, str(request.turnId)),
                    document_id=document.id,
                    owner_id=self.owner_id,
                    actor_id=self.actor_id,
                    request_token=request.turnId,
                    expected_revision=request.expectedRevision,
                    status="pending",
                    model=model,
                    user_message=redact_ai_secrets(request.message),
                    request_context=request.model_dump(
                        mode="json",
                        include={
                            "targetPageId",
                            "targetServiceId",
                            "targetPlacementId",
                            "guidedVersion",
                            "mode",
                        },
                    ),
                    reply="",
                    questions=[],
                    trace=[],
                    usage={},
                    response_ids=[],
                )
                .on_conflict_do_nothing()
                .returning(ProposalAiRun.id)
            )
            if inserted is None:
                existing = await db.scalar(
                    select(ProposalAiRun).where(
                        ProposalAiRun.document_id == document.id,
                        ProposalAiRun.request_token == request.turnId,
                        ProposalAiRun.owner_id == self.owner_id,
                    )
                )
                if existing is None:
                    message = (
                        "AI is already working on this proposal. "
                        "Continue manually or wait for that request"
                    )
                    raise ProposalConflictError(message)
                context = request.model_dump(
                    mode="json",
                    include={
                        "targetPageId",
                        "targetServiceId",
                        "targetPlacementId",
                        "guidedVersion",
                        "mode",
                    },
                )
                previous_context = {
                    name: existing.request_context.get(name, "edit" if name == "mode" else None)
                    for name in context
                }
                if (
                    existing.user_message != redact_ai_secrets(request.message)
                    or existing.expected_revision != request.expectedRevision
                    or previous_context != context
                ):
                    message = "This assistant request ID identifies different instructions"
                    raise ProposalConflictError(message)
            await db.commit()
            return inserted is not None

    async def history(self, document_id):
        async with self.sessions() as db:
            rows = list(
                (
                    await db.scalars(
                        select(ProposalAiRun)
                        .where(
                            ProposalAiRun.document_id == document_id,
                            ProposalAiRun.owner_id == self.owner_id,
                            ProposalAiRun.status.in_(["completed", "needs_input"]),
                        )
                        .order_by(ProposalAiRun.created_at.desc())
                        .limit(10)
                    )
                ).all()
            )
            messages, size = [], 0
            for row in rows:
                size += len(row.user_message) + len(row.reply)
                if size > MAX_HISTORY_CHARS:
                    break
                messages[0:0] = [
                    ProposalAiMessage(role="user", text=row.user_message),
                    ProposalAiMessage(role="assistant", text=row.reply),
                ]
            return messages

    async def catalog(self, kind, query=""):
        async with self.sessions() as db:
            payloads = (
                await db.scalars(
                    select(ProposalCatalogVersion.definition)
                    .where(
                        ProposalCatalogVersion.kind == kind,
                        ProposalCatalogVersion.approved.is_(True),
                    )
                    .distinct(ProposalCatalogVersion.kind, ProposalCatalogVersion.id)
                    .order_by(
                        ProposalCatalogVersion.kind,
                        ProposalCatalogVersion.id,
                        ProposalCatalogVersion.version.desc(),
                    )
                    .limit(250)
                )
            ).all()
            entries = [CATALOG_ADAPTER.validate_python(payload) for payload in payloads]
            return [
                entry for entry in entries if query.casefold() in entry.model_dump_json().casefold()
            ][:10]

    async def media(self, document_id):
        async with self.sessions() as db:
            payloads = (
                await db.scalars(
                    select(ProposalMediaRecord.manifest).where(
                        ProposalMediaRecord.document_id == document_id,
                        ProposalMediaRecord.owner_id == self.owner_id,
                    )
                )
            ).all()
            manifests = [ProposalMediaManifest.model_validate(payload) for payload in payloads]
            return {manifest.id: manifest for manifest in manifests}

    async def catalog_entry(self, kind, reference):
        async with self.sessions() as db:
            entry = await read_catalog_version(db, kind, reference.id, reference.version)
            if entry is None or not entry.approved:
                message = "Choose an approved catalog entry at its exact version"
                raise ValueError(message)
            return entry

    async def thumbnail(self, document, asset_id):
        asset = next((item for item in document.assets if item.id == asset_id), None)
        if asset is None or asset.mediaId is None:
            raise ProposalNotFoundError(asset_id)
        async with self.sessions() as db:
            manifest = await read_media_manifest(db, document.id, self.owner_id, asset.mediaId)
        if manifest.printImage.sha256 != asset.sha256 or manifest.origin != asset.origin:
            message = "Image binding differs from its authorized media record"
            raise ValueError(message)
        return manifest.thumbnail.contentType, await read_verified_blob(
            self.media_store, manifest.thumbnail
        )

    async def compose(self, document):
        async with (
            self.sessions() as db,
            resolved_proposal_media(db, document, self.owner_id, self.media_store),
        ):
            images = dict(authorized_images())
        # Database session is closed before Chromium starts.
        with proposal_image_context(images):
            return await compose_proposal(document)

    async def finish(self, original, request, outcome):
        async with self.sessions() as db:
            if self.authorize is not None:
                actor = await self.authorize(db, original.id)
                if actor is not None:
                    from app.services.proposal_crm_access import guard_editor_snapshot

                    guard_editor_snapshot(original, outcome.document, actor)
            run = await db.scalar(
                select(ProposalAiRun)
                .where(
                    ProposalAiRun.document_id == original.id,
                    ProposalAiRun.owner_id == self.owner_id,
                    ProposalAiRun.request_token == request.turnId,
                )
                .with_for_update()
            )
            if run is None or run.status != "pending":
                message = "This AI request was canceled or already finished"
                raise ProposalConflictError(message)
            document = outcome.document
            current = await read_proposal(db, original.id, self.owner_id)
            if current.revision != request.expectedRevision:
                message = "This draft changed while the assistant was working. Reload to continue."
                raise ProposalConflictError(message)
            if document != original:
                document = await save_proposal(
                    db,
                    document,
                    self.owner_id,
                    request.expectedRevision,
                    change=RevisionChange(
                        actorKind="ai",
                        actorId=self.actor_id,
                        summary=("AI: " + "; ".join(outcome.changes or ["Updated proposal"]))[
                            :1000
                        ],
                    ),
                )
                if self.on_save is not None:
                    await self.on_save(db, document)
            if outcome.guidance is not None:
                await save_guidance(
                    db, document, self.owner_id, outcome.guidance, request.guidedVersion
                )
            await db.execute(
                update(ProposalAiRun)
                .where(ProposalAiRun.id == run.id)
                .values(
                    status="needs_input" if outcome.questions else "completed",
                    resulting_revision=document.revision,
                    reply=outcome.reply,
                    questions=outcome.questions,
                    trace=[event.model_dump() for event in outcome.events],
                    usage=outcome.usage,
                    response_ids=outcome.response_ids,
                    finished_at=func.now(),
                )
            )
            await db.commit()

    async def append_event(self, document_id, request, event):
        async with self.sessions() as db:
            identifier = await db.scalar(
                update(ProposalAiRun)
                .where(
                    ProposalAiRun.document_id == document_id,
                    ProposalAiRun.owner_id == self.owner_id,
                    ProposalAiRun.request_token == request.turnId,
                    ProposalAiRun.status == "pending",
                    func.jsonb_array_length(ProposalAiRun.trace) == event.sequence - 1,
                )
                .values(trace=ProposalAiRun.trace.op("||")([event.model_dump()]))
                .returning(ProposalAiRun.id)
            )
            await db.commit()
            return identifier is not None

    async def fail(self, document_id, request, error, diagnostics):
        async with self.sessions() as db:
            await db.execute(
                update(ProposalAiRun)
                .where(
                    ProposalAiRun.document_id == document_id,
                    ProposalAiRun.owner_id == self.owner_id,
                    ProposalAiRun.request_token == request.turnId,
                    ProposalAiRun.status == "pending",
                )
                .values(
                    status="failed",
                    error_code=error.code,
                    reply=str(error),
                    trace=diagnostics.get("events", []),
                    usage=diagnostics.get("usage", {}),
                    response_ids=diagnostics.get("responseIds", []),
                    finished_at=func.now(),
                )
            )
            await db.commit()


def pinned_catalog_entries(document):
    entries = [
        WarrantyCatalogEntry(definition=policy, approved=True)
        for policy in document.warranties
        if policy.approved
    ]
    schedule = document.paymentSchedule
    if schedule.approved and schedule.policy is not None:
        entries.append(
            PaymentCatalogEntry(
                approved=True,
                definition={
                    **schedule.policy.model_dump(),
                    "title": "Current confirmed payment policy",
                    "schedule": schedule.model_dump(mode="json"),
                },
            )
        )
    return entries
