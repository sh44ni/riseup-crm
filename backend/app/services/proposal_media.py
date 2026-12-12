"""Owner-scoped uploads and media resolution. Delivery routes are integrated at Gate 08."""

import asyncio
import hashlib
from contextlib import asynccontextmanager
from uuid import UUID, uuid5

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.proposal_document import ProposalMediaRecord
from app.schemas.proposal_document import ProposalDocument
from app.schemas.proposal_media import MediaBlob, ProposalMediaManifest, ProposalMediaUpload
from app.services.proposal_documents import ProposalNotFoundError, read_proposal
from app.services.proposal_image_processing import prepare_proposal_image
from app.services.proposal_media_context import proposal_image_context
from app.services.proposal_media_store import ProposalBlobStore


def _same_upload(manifest, upload, digest):
    if (
        manifest.original.sha256 != digest
        or manifest.origin != upload.origin
        or manifest.purpose != upload.purpose
    ):
        message = "This upload token was already used for different content or image options"
        raise ValueError(message)
    return manifest


async def upload_proposal_media(
    db: AsyncSession,
    owner_id: int,
    upload: ProposalMediaUpload,
    content: bytes,
    store: ProposalBlobStore,
) -> ProposalMediaManifest:
    await read_proposal(db, upload.documentId, owner_id)
    digest = hashlib.sha256(content).hexdigest()
    media_id = uuid5(upload.documentId, str(upload.token))
    existing = await db.scalar(
        select(ProposalMediaRecord.manifest).where(ProposalMediaRecord.id == media_id)
    )
    if existing is not None:
        return _same_upload(ProposalMediaManifest.model_validate(existing), upload, digest)
    prepared = await asyncio.to_thread(prepare_proposal_image, content, upload, media_id)
    for variant in (
        prepared.manifest.original,
        prepared.manifest.printImage,
        prepared.manifest.thumbnail,
    ):
        await store.put(variant.storageKey, prepared.blobs[variant.storageKey], variant.contentType)
    async with db.begin_nested():
        await db.execute(
            insert(ProposalMediaRecord)
            .values(
                id=media_id,
                document_id=upload.documentId,
                owner_id=owner_id,
                upload_token=upload.token,
                original_sha256=digest,
                manifest=prepared.manifest.model_dump(mode="json"),
            )
            .on_conflict_do_nothing(index_elements=["document_id", "upload_token"])
        )
        payload = await db.scalar(
            select(ProposalMediaRecord.manifest).where(ProposalMediaRecord.id == media_id)
        )
        return _same_upload(ProposalMediaManifest.model_validate(payload), upload, digest)


async def read_media_manifest(
    db: AsyncSession, document_id: UUID, owner_id: int, media_id: UUID
) -> ProposalMediaManifest:
    payload = await db.scalar(
        select(ProposalMediaRecord.manifest).where(
            ProposalMediaRecord.id == media_id,
            ProposalMediaRecord.document_id == document_id,
            ProposalMediaRecord.owner_id == owner_id,
        )
    )
    if payload is None:
        raise ProposalNotFoundError(media_id)
    return ProposalMediaManifest.model_validate(payload)


async def read_verified_blob(store: ProposalBlobStore, blob: MediaBlob) -> bytes:
    content = await store.read(blob.storageKey)
    if len(content) != blob.size or hashlib.sha256(content).hexdigest() != blob.sha256:
        message = "Stored image bytes no longer match the immutable media manifest"
        raise ValueError(message)
    return content


@asynccontextmanager
async def resolved_proposal_media(
    db: AsyncSession, document: ProposalDocument, owner_id: int, store: ProposalBlobStore
):
    await read_proposal(db, document.id, owner_id)
    images, total = {}, 0
    placement_ids = {
        identifier for page in document.pages if not page.hidden for identifier in page.placementIds
    }
    needed = {
        placement.assetId for placement in document.placements if placement.id in placement_ids
    }
    for asset in document.assets:
        if asset.mediaId is None:
            message = "Customer proposal images require an authorized private media record"
            raise ValueError(message)
        manifest = await read_media_manifest(db, document.id, owner_id, asset.mediaId)
        expected = manifest.asset()
        if any(
            getattr(asset, field) != getattr(expected, field)
            for field in ("storageKey", "sha256", "width", "height", "origin")
        ):
            message = "Image binding differs from its authorized media record"
            raise ValueError(message)
        if asset.id in needed and asset.storageKey not in images:
            total += manifest.printImage.size
            if total > 64 * 1024 * 1024:
                message = "Proposal print images exceed the rendering memory limit"
                raise ValueError(message)
            images[asset.storageKey] = await read_verified_blob(store, manifest.printImage)
    with proposal_image_context(images):
        yield
