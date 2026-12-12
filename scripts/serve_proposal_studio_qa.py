"""Loopback-only, synthetic in-memory editor harness. Never imports the CRM app/database.

Run with backend/.venv/Scripts/python.exe scripts/serve_proposal_studio_qa.py.
No model calls, emails, customer reads, or customer database writes are possible here.
"""

import asyncio
import hashlib
import io
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from uuid import UUID, uuid5

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

import uvicorn  # noqa: E402
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import JSONResponse, Response  # noqa: E402

from app.schemas.proposal_document import ProposalDocument  # noqa: E402
from app.schemas.proposal_media import MediaAttachment, ProposalMediaUpload  # noqa: E402
from app.schemas.proposal_manual import ProposalManualRequest  # noqa: E402
from app.services.proposal_image_processing import prepare_proposal_image  # noqa: E402
from app.services.proposal_documents import document_fingerprint  # noqa: E402
from app.services.proposal_layouts import layout_catalog  # noqa: E402
from app.services.proposal_composition import plan_pages  # noqa: E402
from app.services.proposal_media_context import proposal_image_context  # noqa: E402
from app.services.proposal_media_edits import attach_media, replace_placement  # noqa: E402
from app.services.proposal_manual import apply_manual_proposal_command  # noqa: E402
from app.services.proposal_reference_updates import update_payment_references  # noqa: E402
from app.services.proposal_pagination import compose_proposal  # noqa: E402
from app.services.proposal_reconciliation import reconcile_proposal_pages  # noqa: E402
from app.services.proposal_render_check import proposal_browser  # noqa: E402
from app.services.proposal_renderer import render_composed_proposal  # noqa: E402
from app.services.proposal_validation import validate_composed_proposal  # noqa: E402

app = FastAPI(title="Synthetic Proposal Studio QA — no CRM database")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
initial = ProposalDocument.model_validate_json((ROOT / "qa/proposal-studio/phase-06/live-intake-document.json").read_text())
current = initial.model_copy(deep=True)
versions = {current.revision: current.model_copy(deep=True)}
history = [{"revision": current.revision, "summary": "Synthetic intake fixture", "actorKind": "manual", "createdAt": datetime.now(UTC).isoformat()}]
blobs, manifests, uploads = {}, {}, {}
thumbnails = {}
mutex = asyncio.Lock()
render_slots = asyncio.Semaphore(1)
PREFIX = "/api/proposal-studio"


def snapshot(document):
    return {"document": document.model_dump(mode="json"), "evaluation": validate_composed_proposal(document).model_dump(mode="json")}


def check_id(identifier):
    if identifier != str(current.id):
        raise HTTPException(404, "Synthetic draft not found")


async def fitted(document):
    with proposal_image_context(blobs):
        async with render_slots:
            result = await compose_proposal(reconcile_proposal_pages(document))
    if result.coverage:
        raise ValueError("Some source content has no page")
    return result.document


async def commit(document, expected, summary, kind="manual"):
    global current
    if expected != current.revision or document.id != current.id:
        raise HTTPException(409, "A newer revision exists. Your edits are preserved; reload before saving.")
    if kind == "manual":
        update_payment_references(document, {item.id for item in current.paymentSchedule.milestones})
    value = await fitted(document)
    value.revision = current.revision + 1
    current = value
    versions[value.revision] = value.model_copy(deep=True)
    history.insert(0, {"revision": value.revision, "summary": summary, "actorKind": kind, "createdAt": datetime.now(UTC).isoformat()})
    return snapshot(value)


@app.exception_handler(ValueError)
async def invalid(_request: Request, error: ValueError):
    return JSONResponse(status_code=422, content={"detail": str(error)[:1000]})


@app.get(PREFIX + "/fixture")
async def fixture():
    return snapshot(current)


@app.post(PREFIX + "/fixture/reset")
async def reset_fixture(request: Request):
    global current, versions, history
    body = await request.json()
    async with mutex:
        current = plan_pages(ProposalDocument(brand=initial.brand)) if body.get("mode") == "blank" else initial.model_copy(deep=True)
        versions = {current.revision: current.model_copy(deep=True)}
        history = [{"revision": current.revision, "summary": "Blank synthetic draft" if body.get("mode") == "blank" else "Synthetic intake fixture", "actorKind": "manual", "createdAt": datetime.now(UTC).isoformat()}]
        return snapshot(current)


@app.get(PREFIX + "/layouts")
async def layouts():
    return layout_catalog()


@app.get(PREFIX + "/{identifier}")
async def load(identifier: str):
    check_id(identifier)
    return snapshot(current)


@app.put(PREFIX + "/{identifier}")
async def save(identifier: str, request: Request):
    check_id(identifier)
    body = await request.json()
    async with mutex:
        return await commit(ProposalDocument.model_validate(body["document"]), body["expectedRevision"], "Manual editor update")


@app.post(PREFIX + "/{identifier}/preview")
async def preview(identifier: str, request: Request):
    check_id(identifier)
    body = await request.json()
    document = ProposalDocument.model_validate(body["document"])
    with proposal_image_context(blobs):
        return render_composed_proposal(document, body["pageId"])


@app.get(PREFIX + "/{identifier}/revisions")
async def revisions(identifier: str):
    check_id(identifier)
    return history


@app.post(PREFIX + "/{identifier}/thumbnail")
async def thumbnail(identifier: str, request: Request):
    check_id(identifier)
    body = await request.json()
    document = ProposalDocument.model_validate(body["document"])
    key = (document_fingerprint(document), body["pageId"])
    if key in thumbnails:
        return Response(thumbnails[key], media_type="image/png")
    with proposal_image_context(blobs):
        async with render_slots, proposal_browser() as page:
            await page.set_content(render_composed_proposal(document, body["pageId"]), wait_until="load")
            await page.evaluate("document.fonts.ready")
            await page.evaluate("Promise.all(Array.from(document.images).map(image => image.decode()))")
            content = await page.locator(".sheet").screenshot(type="png", scale="css")
    with Image.open(io.BytesIO(content)) as image:
        image.thumbnail((180, 240))
        buffer = io.BytesIO()
        image.save(buffer, "PNG")
        content = buffer.getvalue()
    if len(thumbnails) >= 80:
        thumbnails.pop(next(iter(thumbnails)))
    thumbnails[key] = content
    return Response(content, media_type="image/png")


@app.post(PREFIX + "/{identifier}/restore")
async def restore(identifier: str, request: Request):
    check_id(identifier)
    body = await request.json()
    async with mutex:
        return await commit(versions[body["revision"]].model_copy(deep=True), body["expectedRevision"], f"Restored revision {body['revision']}", "restore")


@app.post(PREFIX + "/{identifier}/media")
async def upload(identifier: str, file: UploadFile = File(...), purpose: str = Form(...), origin: str = Form(...), token: UUID = Form(...), expectedRevision: int = Form(...), replacePlacementId: str | None = Form(default=None)):
    check_id(identifier)
    content = await file.read(15 * 1024 * 1024 + 1)
    upload = ProposalMediaUpload(documentId=current.id, token=token, filename=file.filename or "image", purpose=purpose, origin=origin)
    digest = hashlib.sha256(content).hexdigest()
    async with mutex:
        if token in uploads:
            if uploads[token] != (digest, purpose, origin, replacePlacementId):
                raise ValueError("Upload retry differs from its original request")
            return snapshot(current)
        if expectedRevision != current.revision:
            raise HTTPException(409, "Save or reload the latest revision first")
        prepared = await asyncio.to_thread(prepare_proposal_image, content, upload, uuid5(current.id, str(token)))
        blobs.update(prepared.blobs)
        manifest = prepared.manifest
        value = replace_placement(current, replacePlacementId, manifest) if replacePlacementId else attach_media(current, manifest, MediaAttachment(placementId="upload-" + token.hex))
        result = await commit(value, expectedRevision, "Attached map image" if purpose == "map" else "Attached property/reference image")
        manifests[manifest.asset().id] = manifest
        uploads[token] = (digest, purpose, origin, replacePlacementId)
        return result


@app.post(PREFIX + "/{identifier}/commands")
async def command(identifier: str, request: ProposalManualRequest):
    check_id(identifier)
    async with mutex:
        document = apply_manual_proposal_command(current, request.command)
        return await commit(document, request.expectedRevision, "Manual scope, policy or image operation")


@app.get(PREFIX + "/{identifier}/images/{asset_id}")
async def image(identifier: str, asset_id: str):
    check_id(identifier)
    manifest = manifests.get(asset_id)
    if manifest is None:
        raise HTTPException(404, "Image unavailable")
    return Response(blobs[manifest.thumbnail.storageKey], media_type=manifest.thumbnail.contentType)


@app.post(PREFIX + "/{identifier}/ai")
async def unavailable_ai(identifier: str):
    check_id(identifier)
    raise HTTPException(503, "This isolated UI harness does not call the model. Manual editing remains available.")


@app.get(PREFIX + "/{identifier}/ai/{token}")
async def no_ai(identifier: str, token: str):
    check_id(identifier)
    raise HTTPException(404, "No assistant run in this isolated UI harness")


@app.get(PREFIX + "/{identifier}/pdf")
async def pdf(identifier: str, revision: int):
    check_id(identifier)
    value = versions[revision]
    if validate_composed_proposal(value).errors:
        raise HTTPException(422, "Complete review before export")
    with proposal_image_context(blobs):
        async with render_slots, proposal_browser() as page:
            await page.set_content(render_composed_proposal(value), wait_until="load")
            await page.evaluate("document.fonts.ready")
            content = await page.pdf(format="Letter", print_background=True)
    return Response(content, media_type="application/pdf")


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8017, log_level="warning")
