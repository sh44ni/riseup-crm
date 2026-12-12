"""One dispatch path for saved estimate previews, exports and attachments."""

from typing import Any

import orjson
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.estimate_template_registry import get_template, require_renderable_template
from app.services.estimate_document_formats import require_legacy_estimate_payload


async def company_settings(db: AsyncSession) -> dict[str, Any]:
    result = await db.execute(text("SELECT value FROM app_settings WHERE key = 'company_profile'"))
    row = result.first()
    value = row.value if row else {}
    if isinstance(value, (str, bytes)):
        value = orjson.loads(value)
    return {"company_profile": value if isinstance(value, dict) else {}}


async def render_saved_estimate_html(
    estimate: dict, settings: dict, preview_page: int | None = None, *, for_preview: bool = False
) -> str:
    from app.services.pdf_generator import render_proposal_html, render_two_options_html
    from app.services.reference_estimate_renderer import render_reference_html

    key = estimate.get("template_key") or "multi_option_proposal"
    definition = get_template(key)
    if not for_preview or definition is None:
        require_renderable_template(key)
    data = estimate.get("proposal_data") or {}
    if isinstance(data, str):
        data = orjson.loads(data)
    require_legacy_estimate_payload(data, key)
    if definition and preview_page is not None and not 1 <= preview_page <= definition["pageCount"]:
        message = "Preview page is outside this document"
        raise ValueError(message)
    if key == "two_options_estimate":
        return await render_two_options_html(data, settings, for_preview, preview_page)
    if definition:
        if data.get("templateId") != definition["id"]:
            message = "Saved payload does not match its estimate template"
            raise ValueError(message)
        return render_reference_html(
            data, preview_page if for_preview else None, validate_final=not for_preview
        )
    return await render_proposal_html(data, template_key=key)


async def generate_saved_estimate_pdf(estimate: dict, settings: dict) -> bytes:
    from app.services.estimate_pdf_geometry import preserve_page_sizes
    from app.services.pdf_generator import generate_pdf_from_html

    html = await render_saved_estimate_html(estimate, settings)
    pdf = await generate_pdf_from_html(html)
    definition = get_template(estimate.get("template_key") or "")
    return preserve_page_sizes(pdf, definition["pages"]) if definition else pdf
