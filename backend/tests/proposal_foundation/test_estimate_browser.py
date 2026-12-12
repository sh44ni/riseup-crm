"""Opt-in real-router/browser review, entirely inside the rollback-only local schema."""

import asyncio
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

import pytest
import uvicorn
from playwright.async_api import async_playwright, expect

from app.core.config import settings
from app.core.csrf import generate_csrf_token
from app.core.database import get_db
from tests.proposal_foundation.test_crm_integration import crm_db, studio_api  # noqa: F401
from tests.proposal_foundation.test_publication import reviewed
from tests.proposal_foundation.test_ai_runner import FakeResponses, call, response as ai_response

pytestmark = pytest.mark.skipif(os.getenv("PROPOSAL_BROWSER_QA") != "1", reason="Opt-in browser QA requires local Vite on 5174")
ROOT = Path(__file__).resolve().parents[3]
OUTPUT = ROOT / "qa/proposal-studio/guided-integration"
ENTRY = "http://127.0.0.1:5174/qa/proposal-studio-integration.html"


@pytest.mark.asyncio
async def test_estimate_creation_refresh_sharing_and_customer_acceptance(studio_api, monkeypatch):
    # This test must never use a configured real provider credential.
    monkeypatch.setattr(settings, "RESEND_API_KEY", "")
    client, state, db = studio_api
    app = client._transport.app
    lock = asyncio.Lock()

    async def serial_db():
        async with lock:
            yield db

    app.dependency_overrides[get_db] = serial_db
    path, document = await reviewed(client)
    class SyntheticClient:
        def __init__(self):
            self.responses = FakeResponses([
                ai_response(call('propose_edits', {'summary':'Update cover title','commands':[
                    {'action':'project_text','title':'Synthetic durable estimate'},
                    {'action':'identity_text','address':'Confirmed property','evidence':'Project address: Confirmed property'},
                    {'action':'service_text','serviceId':'repair','title':'Flashing repair','scope':[{'id':'step','text':'Repair roof flashing.'}]},
                    {'action':'service_price','serviceId':'repair','pricingModel':'fixed','amountCents':75000,'evidence':'Repair roof flashing for $750'},
                    {'action':'service_warranty','serviceId':'repair','noWarranty':True,'evidence':'No warranty'},
                    {'action':'offer','offer':{'id':'one','title':'Repair','serviceIds':['repair']}},
                    {'action':'select_offer','offerId':'one'},
                    {'action':'payments','milestones':[{'id':'complete','title':'Completion','trigger':'After completion','kind':'balance'}],'evidence':'Full balance after completion'},
                ]})),
                ai_response(call('finish_response', {'message':'Complete first estimate prepared.','questions':[],'draftReady':True})),
            ])
        async def __aenter__(self):
            return self
        async def __aexit__(self, *_args):
            return False
    def synthetic_client(_settings):
        return SyntheticClient()
    from app.api.admin import proposal_studio_ai
    monkeypatch.setattr(proposal_studio_ai, 'create_proposal_ai_client', synthetic_client)
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=8018, log_level="warning", timeout_graceful_shutdown=5, lifespan="off"))
    task = asyncio.create_task(server.serve())
    OUTPUT.mkdir(parents=True, exist_ok=True)
    scans, errors = [], []
    try:
        async with asyncio.timeout(10):
            while not server.started:
                await asyncio.sleep(.05)
        playwright = await async_playwright().start()
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
        await context.add_cookies([
            {"name": settings.COOKIE_NAME, "value": state.token, "url": "http://127.0.0.1:5174/"},
            {"name": "csrf_token", "value": generate_csrf_token(state.token), "url": "http://127.0.0.1:5174/"},
        ])

        async def proxy(route):
            parsed = urlsplit(route.request.url)
            if parsed.path == '/api/admin/clients':
                await route.fulfill(json={'clients':[{'id':10,'full_name':'CRM customer','address':'Confirmed property'}]})
                return
            if parsed.path == '/api/admin/leads':
                await route.fulfill(json={'leads':[]})
                return
            response = await route.fetch(url="http://127.0.0.1:8018" + parsed.path + ("?" + parsed.query if parsed.query else ""), timeout=95000)
            await route.fulfill(response=response)

        await context.route("http://127.0.0.1:5174/api/**", proxy)
        page = await context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        await page.goto(ENTRY)
        await expect(page.get_by_role('heading', name='Who are we preparing this estimate for?')).to_be_visible(timeout=30000)
        assert 'proposalId=' not in page.url
        await page.get_by_role('button',name='CRM customer',exact=False).click()
        await page.get_by_role('button',name='Prepare estimate',exact=True).click()
        await expect(page.get_by_role('heading',name='Prepare estimate',exact=True)).to_be_visible(timeout=30000)
        assert await page.locator('iframe').count()==0
        assert await page.locator('.ps-inspector').count()==0
        created_url=page.url
        assert 'proposalId=' in created_url
        await page.get_by_label('Job brief & instructions',exact=True).fill('Title this estimate Synthetic durable estimate. Project address: Confirmed property. Repair roof flashing for $750. No warranty. Full balance after completion.')
        await expect(page.get_by_text('Brief saved',exact=True)).to_be_visible(timeout=15000)
        await page.reload()
        await expect(page.get_by_label('Job brief & instructions',exact=True)).to_have_value(__import__('re').compile('Repair roof flashing'),timeout=30000)
        await page.get_by_role('button',name='Create first draft',exact=True).click()
        await expect(page.get_by_role('heading',name='Synthetic durable estimate',exact=True)).to_be_visible(timeout=60000)
        await page.reload()
        await expect(page.get_by_role('heading',name='Synthetic durable estimate',exact=True)).to_be_visible(timeout=30000)
        assert page.url==created_url
        assert await page.locator('.ps-page-navigation button').count()==4
        await audit(page,scans,'complete-first-draft','.proposal-studio')
        await page.goto(ENTRY + "?proposalId=" + document["id"])
        await page.get_by_role("button", name="Share estimate", exact=True).click(timeout=30000)
        await page.get_by_role("button", name="Create customer link", exact=True).click()
        link_field = page.get_by_role("textbox", name="Customer link", exact=True)
        await expect(link_field).to_have_value(__import__("re").compile(r"https://.+/proposal/.+"), timeout=95000)
        link = await link_field.input_value()
        await audit(page, scans, "share-desktop-light", ".ps-studio-modal")
        await page.screenshot(path=str(OUTPUT / "share-desktop-light.png"))
        await page.evaluate("document.documentElement.classList.add('dark')")
        await page.set_viewport_size({"width": 375, "height": 900})
        await page.wait_for_function("getComputedStyle(document.querySelector('.ps-studio-modal')).backgroundColor === 'rgb(24, 44, 56)'")
        await audit(page, scans, "share-mobile-dark", ".ps-studio-modal")
        await page.screenshot(path=str(OUTPUT / "share-mobile-dark.png"))
        await page.get_by_label("Recipient email", exact=True).fill("synthetic@example.invalid")
        await page.get_by_role("button", name="Send estimate email", exact=True).click()
        await expect(page.get_by_text("Email is not configured on this server.", exact=False)).to_be_visible(timeout=95000)
        token = link.rsplit("/", 1)[1]
        await page.goto(ENTRY + "?customerToken=" + token)
        await expect(page.get_by_role("heading", name="Choose your scope")).to_be_visible(timeout=30000)
        await page.get_by_role("checkbox", name="Gutter cleaning", exact=True).check()
        await expect(page.locator(".rp-total")).to_have_text("$1,450.00", timeout=30000)
        await audit(page, scans, "customer-mobile", ".rp-portal")
        await page.screenshot(path=str(OUTPUT / "customer-mobile.png"), full_page=True)
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert await page.locator(".rp-document iframe").evaluate("node => node.getBoundingClientRect().width <= node.parentElement.clientWidth + 1")
        await page.set_viewport_size({"width": 1440, "height": 1000})
        await audit(page, scans, "customer-desktop", ".rp-portal")
        await page.screenshot(path=str(OUTPUT / "customer-desktop.png"), full_page=True)
        await page.get_by_role("checkbox", name="I have reviewed", exact=False).check()
        await page.get_by_label("Full legal name", exact=True).fill("Synthetic Customer")
        await page.get_by_role("button", name="Accept selected proposal", exact=True).click()
        await expect(page.get_by_role("heading", name="Proposal accepted", exact=True)).to_be_visible(timeout=30000)
        await expect(page.locator(".rp-total")).to_have_text("$1,450.00")
        await page.screenshot(path=str(OUTPUT / "customer-accepted.png"), full_page=True)
        await page.goto(ENTRY + "?proposalId=" + document["id"])
        await expect(page.locator(".ps-draft-badge")).to_have_text("Accepted", timeout=30000)
        assert await page.locator("#ps-message").is_disabled()
        assert not errors
        assert not [violation for scan in scans for violation in scan["violations"]]
    finally:
        if "page" in locals() and browser.is_connected() and not page.is_closed():
            await page.screenshot(path=str(OUTPUT / "last-browser-state.png"), full_page=True)
            (OUTPUT / "last-browser-state.txt").write_text(await page.locator("body").inner_text(), encoding="utf-8")
        if "browser" in locals():
            await context.unroute_all(behavior="ignoreErrors")
            await browser.close()
        if "playwright" in locals():
            await playwright.stop()
        server.should_exit = True
        await task
        (OUTPUT / "browser-report.json").write_text(json.dumps({"scans": scans, "errors": errors}, indent=2), encoding="utf-8")


async def audit(page, results, label, selector):
    await page.add_script_tag(path=str(ROOT / "node_modules/axe-core/axe.min.js"))
    result = await page.evaluate("""async selector => {
        const result = await axe.run(document.querySelector(selector), {
            runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21aa'] },
            rules: { 'frame-tested': { enabled: false } }
        });
        return { violations: result.violations };
    }""", selector)
    results.append({"label": label, **result})

