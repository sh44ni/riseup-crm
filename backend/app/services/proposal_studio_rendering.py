"""Bounded canonical rendering after authenticated media resolution."""

import asyncio
import hashlib
import io
from collections import OrderedDict

from PIL import Image

from app.services.proposal_documents import document_fingerprint
from app.services.proposal_media import resolved_proposal_media
from app.services.proposal_media_context import authorized_images, proposal_image_context
from app.services.proposal_pagination import compose_proposal
from app.services.proposal_reconciliation import reconcile_proposal_pages
from app.services.proposal_render_check import proposal_browser
from app.services.proposal_renderer import render_composed_proposal

MAX_THUMBNAILS = 128

_render_slots = asyncio.Semaphore(2)
_thumbnail_slots = asyncio.Semaphore(1)
_thumbnails = OrderedDict()


async def resolved_images(db, document, owner_id, store):
    async with resolved_proposal_media(db, document, owner_id, store):
        return dict(authorized_images())


async def fitted_document(document, images):
    async with asyncio.timeout(80), _render_slots:
        with proposal_image_context(images):
            result = await compose_proposal(reconcile_proposal_pages(document))
    if result.coverage:
        message = "Some proposal content has no visible page; resolve coverage before saving"
        raise ValueError(message)
    return result.document


def preview_html(document, page_id, images):
    with proposal_image_context(images):
        return render_composed_proposal(document, page_id)


async def page_thumbnail(document, page_id, images, html=None):
    html = preview_html(document, page_id, images) if html is None else html
    key = (document_fingerprint(document), page_id, hashlib.sha256(html.encode()).hexdigest())
    if key in _thumbnails:
        _thumbnails.move_to_end(key)
        return _thumbnails[key]
    async with asyncio.timeout(50), _thumbnail_slots, proposal_browser() as page:
        await page.set_content(html, wait_until="load")
        await page.evaluate("document.fonts.ready")
        await page.evaluate("Promise.all(Array.from(document.images).map(image => image.decode()))")
        data = await page.locator(".sheet").screenshot(type="png", scale="css")
    with Image.open(io.BytesIO(data)) as image:
        image.thumbnail((180, 240))
        stream = io.BytesIO()
        image.save(stream, "PNG")
        data = stream.getvalue()
    _thumbnails[key] = data
    while len(_thumbnails) > MAX_THUMBNAILS:
        _thumbnails.popitem(last=False)
    return data
