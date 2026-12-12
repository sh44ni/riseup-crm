# ruff: noqa: E402
# Standalone live smoke test. Uses synthetic records only and requires --live.
"""Exercise actual strict tool calls, targeted editing and synthetic-image inspection."""

import argparse
import asyncio
import io
import json
import sys
from pathlib import Path
from uuid import uuid4

from PIL import Image, ImageDraw
from proposal_review_tools import require, verify_pdf, write_report
from review_proposal_composition import pdf_contact_sheet

EXPECTED_REPAIR_CENTS = 75000
EXPECTED_SERVICE_COUNT = 3
EXPECTED_OFFER_COUNT = 2
EXPECTED_BASE_CENTS = 170000

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from tests.proposal_foundation.test_composition import composition_document

from app.core.config import settings
from app.schemas.proposal_ai import ProposalAiRequest
from app.schemas.proposal_document import ProposalDocument
from app.schemas.proposal_media import ProposalMediaUpload
from app.services.proposal_ai_commands import ProposalCommandContext
from app.services.proposal_ai_runner import ProposalAiRunner
from app.services.proposal_ai_transport import (
    ProposalAiError,
    create_proposal_ai_client,
)
from app.services.proposal_brand import load_riseup_brand
from app.services.proposal_composition import plan_pages
from app.services.proposal_image_processing import prepare_proposal_image
from app.services.proposal_render_check import measure_document, proposal_browser
from app.services.proposal_renderer import render_composed_proposal


def report_result(name, outcome):
    return {
        "case": name,
        "success": True,
        "model": outcome.model,
        "usage": outcome.usage,
        "responseIds": outcome.response_ids,
        "events": [event.model_dump() for event in outcome.events],
        "questions": outcome.questions,
        "reply": outcome.reply,
        "validation": outcome.validation,
    }


async def checked_run(runner, document, request):
    try:
        return await runner.run(document, request)
    except ProposalAiError as error:
        error.diagnostics = runner.diagnostics()
        raise


async def price_test(client, output):
    document = plan_pages(composition_document())
    request = ProposalAiRequest(
        message=(
            "Change repair to $750. Keep all scope, customer details "
            "and other commercial terms unchanged."
        ),
        expectedRevision=1,
    )
    runner = ProposalAiRunner(
        client=client,
        model=settings.OPENAI_PROPOSAL_MODEL,
        context=ProposalCommandContext(message=request.message),
    )
    outcome = await checked_run(runner, document, request)
    require(
        outcome.document.services[0].fixedPriceCents == EXPECTED_REPAIR_CENTS,
        "Actual API did not apply the requested price",
    )
    require(
        outcome.document.services[0].scope == document.services[0].scope,
        "Unrelated scope changed",
    )
    require(
        outcome.document.customer == document.customer, "Unrelated identity changed"
    )
    require(bool(outcome.document.pendingReview), "AI changes bypassed human review")
    (output / "live-price-document.json").write_text(
        outcome.document.model_dump_json(indent=2), encoding="utf-8"
    )
    return report_result("targeted-price", outcome)


async def vision_test(client):
    document = plan_pages(composition_document())
    image = Image.new("RGB", (256, 256), "white")
    ImageDraw.Draw(image).rectangle((30, 40, 220, 210), outline="blue", width=10)
    source = io.BytesIO()
    image.save(source, format="PNG")
    image.close()
    upload = ProposalMediaUpload(
        documentId=document.id,
        token=uuid4(),
        filename="synthetic-shape.png",
        origin="stock",
    )
    prepared = prepare_proposal_image(source.getvalue(), upload, uuid4())
    asset = prepared.manifest.asset()
    document.assets = [asset]
    message = (
        f"Inspect synthetic image {asset.id}. Classify it as other if appropriate "
        "and describe its simple shape. "
        "Do not infer roof conditions or change commercial terms."
    )

    async def thumbnail(identifier):
        require(identifier == asset.id, "Vision accessed an unexpected asset")
        return prepared.manifest.thumbnail.contentType, prepared.blobs[
            prepared.manifest.thumbnail.storageKey
        ]

    runner = ProposalAiRunner(
        client=client,
        model=settings.OPENAI_PROPOSAL_MODEL,
        context=ProposalCommandContext(message=message),
        image_reader=thumbnail,
    )
    outcome = await checked_run(
        runner, document, ProposalAiRequest(message=message, expectedRevision=1)
    )
    require(
        any(
            event.tool == "inspect_images" and event.status == "completed"
            for event in outcome.events
        ),
        "Actual vision tool was not exercised",
    )
    require(
        not outcome.document.findings, "Vision invented a confirmed inspection finding"
    )
    require(
        outcome.document.services == document.services,
        "Vision changed commercial service data",
    )
    require(
        not outcome.document.assets[0].classificationConfirmed,
        "Vision auto-confirmed its own classification",
    )
    return report_result("synthetic-vision", outcome)


async def intake_test(client, output):
    document = ProposalDocument(
        brand=load_riseup_brand(),
        company={"name": "RiseUp Roofing & Construction Inc."},
    )
    message = (
        "Create a synthetic proposal for Synthetic Customer at Example Property. "
        "Services: roof repair $750: remove cracked tiles, replace underlayment in the "
        "confirmed repair area and reinstall serviceable tiles. Maintenance $950: "
        "inspect flashings and reseal agreed penetrations. Solar removal and "
        "reinstallation, 9 panels at $200 per panel: disconnect and protect the panels, "
        "then reinstall them and verify operation. "
        "Use no warranty on all three services for this synthetic test. "
        "Create two alternative offers: Base includes repair and maintenance "
        "at their summed prices; "
        "Complete includes all three services at a package price of $2900. Select Base. "
        "Payments: 20% deposit at signing, remaining balance after final completion. "
        "No photos or confirmed inspection findings. Do not change company approval."
    )
    runner = ProposalAiRunner(
        client=client,
        model=settings.OPENAI_PROPOSAL_MODEL,
        context=ProposalCommandContext(message=message),
    )
    outcome = await checked_run(
        runner, document, ProposalAiRequest(message=message, expectedRevision=1)
    )
    require(
        len(outcome.document.services) == EXPECTED_SERVICE_COUNT,
        "Intake did not create all requested services",
    )
    require(
        all(service.scope for service in outcome.document.services),
        "Intake omitted supplied work steps",
    )
    require(
        len(outcome.document.offers) == EXPECTED_OFFER_COUNT,
        "Intake did not keep alternatives distinct",
    )
    from app.services.proposal_finance import calculate_proposal

    require(
        calculate_proposal(outcome.document).totalCents == EXPECTED_BASE_CENTS,
        "Alternatives were summed or mispriced",
    )
    require(not outcome.document.company.approved, "AI approved company credentials")
    require(
        not outcome.document.paymentSchedule.approved,
        "AI approved a custom payment schedule",
    )
    require(bool(outcome.document.pendingReview), "Intake bypassed manual review")
    (output / "live-intake-document.json").write_text(
        outcome.document.model_dump_json(indent=2), encoding="utf-8"
    )
    (output / "live-intake.html").write_text(
        render_composed_proposal(outcome.document), encoding="utf-8"
    )
    async with proposal_browser() as browser:
        measurements = await measure_document(browser, outcome.document)
        require(
            not any(item["problems"] for item in measurements),
            "Live intake pages overflow",
        )
        await browser.pdf(
            path=str(output / "live-intake.pdf"),
            prefer_css_page_size=True,
            print_background=True,
        )
    verify_pdf(output / "live-intake.pdf", len(outcome.document.pages))
    pdf_contact_sheet(output / "live-intake.pdf", output)
    return {**report_result("intake", outcome), "pages": measurements}


async def main(case_filter):
    output = ROOT / "qa/proposal-studio/phase-06"
    output.mkdir(parents=True, exist_ok=True)
    path = output / "live-api.json"
    reports = (
        json.loads(path.read_text()) if case_filter != "all" and path.exists() else []
    )
    selected = []
    async with create_proposal_ai_client(settings) as client:
        for name, test in [
            ("targeted-price", lambda: price_test(client, output)),
            ("synthetic-vision", lambda: vision_test(client)),
            ("intake", lambda: intake_test(client, output)),
        ]:
            if case_filter not in {"all", name}:
                continue
            reports = [report for report in reports if report["case"] != name]
            selected.append(name)
            try:
                reports.append(await test())
            except ProposalAiError as error:
                reports.append(
                    {
                        "case": name,
                        "success": False,
                        "errorCode": error.code,
                        **error.diagnostics,
                    }
                )
                break
    write_report(output / "live-api.json", reports)
    require(
        bool(selected)
        and all(report["success"] for report in reports if report["case"] in selected),
        "Actual API smoke test failed; inspect safe report",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", action="store_true")
    parser.add_argument(
        "--case",
        choices=["all", "targeted-price", "synthetic-vision", "intake"],
        default="all",
    )
    arguments = parser.parse_args()
    if not arguments.live:
        parser.error(
            "Pass --live to make bounded paid API requests with synthetic data"
        )
    asyncio.run(main(arguments.case))
