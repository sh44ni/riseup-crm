"""Shared authenticated context and transactional editor persistence."""

from contextlib import closing
from functools import lru_cache
from pathlib import Path

import boto3
from fastapi import HTTPException
from fastapi.routing import APIRoute

from app.core.config import settings
from app.core.database import async_session_factory
from app.services.proposal_artifacts import MAX_ARTIFACT_BYTES
from app.services.proposal_catalog_use import validate_catalog_bindings
from app.services.proposal_crm import sync_crm_projection
from app.services.proposal_crm_access import (
    authorized_proposal,
    guard_editor_snapshot,
    human_actor_id,
)
from app.services.proposal_documents import (
    ProposalConflictError,
    ProposalNotFoundError,
    RevisionChange,
    read_proposal,
    save_proposal,
)
from app.services.proposal_guidance import read_guidance
from app.services.proposal_media_store import LocalProposalBlobStore, S3ProposalBlobStore
from app.services.proposal_reference_updates import update_payment_references
from app.services.proposal_studio_rendering import fitted_document, resolved_images
from app.services.proposal_studio_snapshot import document_snapshot


class StudioRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def guarded(request):
            try:
                return await handler(request)
            except ProposalConflictError as error:
                raise HTTPException(409, str(error)) from None
            except ProposalNotFoundError:
                raise HTTPException(404, "Proposal or revision not found") from None
            except ValueError as error:
                raise HTTPException(422, str(error)[:1000]) from None
            except TimeoutError:
                raise HTTPException(
                    503, "Rendering took too long. Your saved draft is unchanged."
                ) from None

        return guarded


@lru_cache
def proposal_store():
    if settings.PROPOSAL_STORAGE_BACKEND == "s3":
        return _private_s3_store()
    if settings.PROPOSAL_STORAGE_BACKEND != "local":
        message = "Choose the local private volume or private S3 proposal storage backend"
        raise ValueError(message)
    root = Path(settings.PROPOSAL_PRIVATE_STORAGE_ROOT)
    if not root.is_absolute():
        root = Path(__file__).resolve().parents[3] / root
    return LocalProposalBlobStore(root)


def proposal_sessions():
    return async_session_factory


@lru_cache
def proposal_artifact_store():
    if settings.PROPOSAL_STORAGE_BACKEND == "s3":
        return _private_s3_store(MAX_ARTIFACT_BYTES)
    return LocalProposalBlobStore(
        proposal_store().root / "artifacts", max_blob_bytes=MAX_ARTIFACT_BYTES
    )


def _private_s3_store(max_blob_bytes=15 * 1024 * 1024):
    bucket = settings.PROPOSAL_PRIVATE_S3_BUCKET
    if not bucket or bucket in {settings.S3_BUCKET_MEDIA, settings.S3_BUCKET_DOCS}:
        message = "Configure a dedicated private proposal bucket, separate from public CRM uploads"
        raise ValueError(message)

    def client():
        return closing(
            boto3.client(
                "s3",
                endpoint_url=settings.S3_ENDPOINT_URL or None,
                aws_access_key_id=settings.S3_ACCESS_KEY,
                aws_secret_access_key=settings.S3_SECRET_KEY,
                region_name=settings.S3_REGION,
            )
        )

    return S3ProposalBlobStore(client, bucket, max_blob_bytes=max_blob_bytes)


async def editor_context(db, document_id, user, permission="estimates:create"):
    access = await authorized_proposal(db, document_id, user, permission)
    return access, await read_proposal(db, document_id, access["owner_id"])


async def persist_editor_document(db, document, expected, user, store, *, change=None):  # noqa: PLR0913 -- explicit persistence/authorization context
    access, current = await editor_context(db, document.id, user)
    if current.revision != expected or document.revision != expected:
        message = "This proposal changed; review the saved revision before saving"
        raise ProposalConflictError(message)
    restoring = change is not None and change.actorKind == "restore"
    guard_editor_snapshot(current, document, user, trusted_revision=restoring)
    if restoring and (document.customer != current.customer or document.company != current.company):
        from app.schemas.proposal_document import ProposalReviewItem

        document.pendingReview = [
            item for item in document.pendingReview if item.id != "restore-identity-review"
        ] + [
            ProposalReviewItem(
                id="restore-identity-review",
                target="identity",
                message=(
                    "Historical customer or company details were restored. "
                    "Review them before sharing this revision."
                ),
            )
        ]
    await validate_catalog_bindings(db, document)
    if change is None or change.actorKind != "restore":
        update_payment_references(
            document, {item.id for item in current.paymentSchedule.milestones}
        )
    images = await resolved_images(db, document, access["owner_id"], store)
    await db.commit()
    fitted = await fitted_document(document, images)
    # Recheck scoped access after the browser work and use optimistic persistence.
    from app.services.proposal_crm_access import refresh_proposal_actor

    user = await refresh_proposal_actor(db, user)
    await authorized_proposal(db, document.id, user, "estimates:create")
    guard_editor_snapshot(current, fitted, user, trusted_revision=restoring)
    saved = await save_proposal(
        db,
        fitted,
        access["owner_id"],
        expected,
        change=change
        or RevisionChange(summary="Manual editor update", actorId=human_actor_id(user)),
    )
    await sync_crm_projection(db, saved)
    await db.commit()
    result = document_snapshot(saved)
    result["guidance"] = await read_guidance(db, saved, access["owner_id"])
    return result
