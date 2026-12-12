"""One local, network-disabled Chromium context for measuring trusted proposal HTML."""

from contextlib import asynccontextmanager

from playwright.async_api import async_playwright

from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_renderer import render_composed_proposal
from app.services.proposal_visual_integrity import DOCUMENT_INTEGRITY_SCRIPT


@asynccontextmanager
async def proposal_browser():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        try:
            context = await browser.new_context(viewport={"width": 816, "height": 1056})
            await context.route("**/*", lambda route: route.abort())
            page = await context.new_page()
            page.set_default_timeout(20_000)
            await page.emulate_media(media="print")
            yield page
        finally:
            await browser.close()


async def measure_document(browser_page, document: ProposalDocument) -> list[dict]:
    await browser_page.set_content(render_composed_proposal(document), wait_until="load")
    await browser_page.evaluate("document.fonts.ready")
    await browser_page.evaluate(
        "Promise.all(Array.from(document.images).map(image => image.decode()))"
    )
    return [
        await sheet.evaluate(DOCUMENT_INTEGRITY_SCRIPT)
        for sheet in await browser_page.locator(".sheet").all()
    ]
