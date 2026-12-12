"""Coherent editor snapshots, transcript recovery and interrupted-turn expiry."""

from types import SimpleNamespace

from sqlalchemy import func, select, text, update

from app.models.proposal_document import ProposalAiRun, ProposalMediaRecord
from app.schemas.proposal_ai import ProposalAiRequest
from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_ai_repository import _run_receipt
from app.services.proposal_documents import ProposalNotFoundError
from app.services.proposal_guidance import read_guidance
from app.services.proposal_validation import validate_composed_proposal


def document_snapshot(document):
    return {
        "document": document.model_dump(mode="json"),
        "evaluation": validate_composed_proposal(document).model_dump(mode="json"),
    }


async def expire_interrupted_turns(db, document_id, owner_id):
    await db.execute(
        update(ProposalAiRun)
        .where(
            ProposalAiRun.document_id == document_id,
            ProposalAiRun.owner_id == owner_id,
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


async def studio_snapshot(db, document_id, owner_id):
    await expire_interrupted_turns(db, document_id, owner_id)
    # One statement observes document and runs at the same MVCC snapshot. No
    # render/model call or lock is held across a second read or network request.
    row = (
        (
            await db.execute(
                text("""
        SELECT d.document, COALESCE((
            SELECT jsonb_agg(r ORDER BY r.created_at)
            FROM (
                SELECT request_token, status, expected_revision, resulting_revision,
                       user_message, reply, questions, trace, usage, model, error_code,
                       request_context, created_at
                FROM proposal_ai_runs
                WHERE document_id = d.id AND owner_id = d.owner_id
                ORDER BY created_at DESC LIMIT 20
            ) r
        ), '[]'::jsonb) AS runs
        FROM proposal_documents d WHERE d.id = :id AND d.owner_id = :owner
    """),
                {"id": document_id, "owner": owner_id},
            )
        )
        .mappings()
        .first()
    )
    if row is None:
        raise ProposalNotFoundError(document_id)
    payload, runs = row["document"], [SimpleNamespace(**value) for value in row["runs"]]
    result = document_snapshot(ProposalDocument.model_validate(payload))
    result["guidance"] = await read_guidance(db, ProposalDocument.model_validate(payload), owner_id)
    manifests = await db.scalars(
        select(ProposalMediaRecord.manifest).where(
            ProposalMediaRecord.document_id == document_id, ProposalMediaRecord.owner_id == owner_id
        )
    )
    result["sourceFiles"] = [
        {
            "assetId": "media-" + str(m["id"]).replace("-", ""),
            "filename": m["filename"],
            "purpose": m["purpose"],
            "origin": m["origin"],
        }
        for m in manifests
    ]
    result["conversation"] = []
    result["resume"] = None
    for run in runs:
        token = str(run.request_token)
        result["conversation"].append({"id": token, "role": "user", "text": run.user_message})
        if run.reply:
            result["conversation"].append(
                {
                    "id": token + ":assistant",
                    "role": "assistant",
                    "text": "\n\n".join([run.reply, *run.questions]),
                }
            )
        if run.status == "pending":
            request = ProposalAiRequest(
                turnId=run.request_token,
                message=run.user_message,
                expectedRevision=run.expected_revision,
                **run.request_context,
            )
            result["resume"] = {
                "request": request.model_dump(mode="json"),
                "receipt": _run_receipt(run),
            }
    return result
