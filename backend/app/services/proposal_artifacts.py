# ruff: noqa: PLR0913, PLR0917 -- Export receives explicit authenticated revision and private storage contexts.
"""Render once per immutable revision; subsequent exports return the original bytes."""

import asyncio
import hashlib
import importlib.metadata
import io
import json
from pathlib import Path

from pypdf import PdfReader
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.models.proposal_document import ProposalArtifact, ProposalRevision
from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_brand import STATIC_ROOT
from app.services.proposal_design import TEMPLATE_ROOT
from app.services.proposal_documents import (
    ProposalNotFoundError,
    document_fingerprint,
    read_proposal,
)
from app.services.proposal_media_context import proposal_image_context
from app.services.proposal_render_check import measure_document, proposal_browser
from app.services.proposal_renderer import render_composed_proposal
from app.services.proposal_studio_rendering import resolved_images
from app.services.proposal_validation import validate_composed_proposal

LETTER_WIDTH_PT, LETTER_HEIGHT_PT = 612, 792
MAX_ARTIFACT_BYTES = 128 * 1024 * 1024
_exports = asyncio.Semaphore(2)


def renderer_profile():
    root = Path(__file__).resolve().parents[2]
    files = list(TEMPLATE_ROOT.rglob("*"))
    files += [
        STATIC_ROOT / "fonts" / name
        for name in (
            "reference-Montserrat-latin.woff2",
            "reference-RobotoCondensed-latin.woff2",
        )
    ]
    files += list(Path(__file__).parent.glob("proposal_*.py"))
    files += list((root / "app/schemas").glob("proposal_*.py"))
    hashes = {
        str(path.relative_to(root)).replace("\\", "/"): hashlib.sha256(
            path.read_bytes()
        ).hexdigest()
        for path in sorted(files)
        if path.is_file()
    }
    versions = {
        name: importlib.metadata.version(name)
        for name in ("playwright", "Pillow", "Jinja2", "pydantic", "pypdf")
    }
    manifest = {
        "files": hashes,
        "packages": versions,
        "page": {"widthPt": 612, "heightPt": 792},
        "bodyFontPt": 10.5,
    }
    fingerprint = hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()
    return fingerprint, manifest


async def artifact_for_revision(db, document_id, owner_id, revision):
    await read_proposal(db, document_id, owner_id)
    return await db.scalar(
        select(ProposalArtifact).where(
            ProposalArtifact.document_id == document_id, ProposalArtifact.revision == revision
        )
    )


async def artifact_bytes(store, artifact, kind):
    content = await store.read(getattr(artifact, kind + "_key"))
    if len(content) != getattr(artifact, kind + "_size") or hashlib.sha256(
        content
    ).hexdigest() != getattr(artifact, kind + "_sha256"):
        message = "Stored proposal artifact no longer matches its immutable fingerprint"
        raise ValueError(message)
    return content


async def _render(document, images):
    fingerprint, manifest = await asyncio.to_thread(renderer_profile)
    async with asyncio.timeout(80), _exports, proposal_browser() as page:
        with proposal_image_context(images):
            measurements = await measure_document(page, document)
            if any(item["problems"] for item in measurements):
                message = (
                    "The saved revision no longer fits its pages; "
                    "save a reviewed revision before export"
                )
                raise ValueError(message)
            html = render_composed_proposal(document).encode("utf-8")
        pdf = await page.pdf(format="Letter", print_background=True, prefer_css_page_size=True)
        manifest["engine"] = page.context.browser.version
    after, _ = await asyncio.to_thread(renderer_profile)
    if after != fingerprint:
        message = "Renderer files changed during export; retry after the update finishes"
        raise ValueError(message)
    reader = PdfReader(io.BytesIO(pdf))
    count = sum(not page.hidden for page in document.pages)
    if len(reader.pages) != count or any(
        float(page.mediabox.width) != LETTER_WIDTH_PT
        or float(page.mediabox.height) != LETTER_HEIGHT_PT
        for page in reader.pages
    ):
        message = "PDF page geometry differs from the reviewed Letter document"
        raise ValueError(message)
    if any(len(content) > MAX_ARTIFACT_BYTES for content in (html, pdf)):
        message = "Proposal export exceeds the supported artifact size"
        raise ValueError(message)
    profile_fingerprint = hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()
    return profile_fingerprint, manifest, html, pdf, count


async def ensure_proposal_artifact(
    sessions, document_id, owner_id, revision, media_store, artifact_store
):  # noqa: PLR0913, PLR0917 -- explicit private stores and authenticated revision context
    async with sessions() as db:
        artifact = await artifact_for_revision(db, document_id, owner_id, revision)
        if artifact is not None:
            return artifact
        payload = await db.scalar(
            select(ProposalRevision.document).where(
                ProposalRevision.document_id == document_id, ProposalRevision.revision == revision
            )
        )
        if payload is None:
            raise ProposalNotFoundError(revision)
        document = ProposalDocument.model_validate(payload)
        from app.services.proposal_guidance import require_guided_review

        await require_guided_review(db, document, owner_id)
        if validate_composed_proposal(document).errors:
            message = "Complete all proposal review checks before exporting or sharing"
            raise ValueError(message)
        images = await resolved_images(db, document, owner_id, media_store)
    fingerprint, manifest, html, pdf, count = await _render(document, images)
    values = {
        "document_id": document_id,
        "revision": revision,
        "source_fingerprint": document_fingerprint(document),
        "renderer_fingerprint": fingerprint,
        "renderer_manifest": manifest,
        "page_count": count,
    }
    for kind, content, mime in (("html", html, "text/html"), ("pdf", pdf, "application/pdf")):
        digest = hashlib.sha256(content).hexdigest()
        key = f"proposals/{document_id.hex}/{revision}/{digest}.{kind}"
        await artifact_store.put(key, content, mime)
        values.update({kind + "_key": key, kind + "_sha256": digest, kind + "_size": len(content)})
    async with sessions() as db:
        await read_proposal(db, document_id, owner_id)
        await db.execute(insert(ProposalArtifact).values(**values).on_conflict_do_nothing())
        await db.commit()
        return await artifact_for_revision(db, document_id, owner_id, revision)


def artifact_page(html, document, page_id):
    if not any(page.id == page_id and not page.hidden for page in document.pages):
        message = "Choose an existing visible proposal page"
        raise ValueError(message)
    # page_id has the canonical StableId alphabet, which excludes quotes and CSS escapes.
    style = (
        f"<style>.sheet{{display:none!important}}"
        f'.sheet[data-page-id="{page_id}"]{{display:block!important}}</style>'
    )
    return html.replace("</head>", style + "</head>", 1)
