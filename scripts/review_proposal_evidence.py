# ruff: noqa: E402
# Standalone QA entry: set the backend module path before importing application code.
"""Visual gate for evidence, maps, commercial terms and supporting continuations."""

import base64
import hashlib
import io
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright
from proposal_review_tools import require, verify_pdf, write_report
from review_proposal_design import reference_fixture_photo
from review_proposal_layouts import fixture_document
from review_proposal_library import INTEGRITY

THREE_PAYMENTS = 3
FOUR_PAYMENTS = 4
EXTENDED_PAYMENTS = 8

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.schemas.proposal_document import ProposalDocument
from app.services import proposal_renderer
from app.services.proposal_layouts import LAYOUTS


def evidence_document(identifier: str, media: Path) -> ProposalDocument:
    data = fixture_document("scope.three-column", media).model_dump(mode="json")
    data["services"][1]["warrantyIds"].append("material")
    data["findings"] = [
        {
            "id": "finding-1",
            "text": "Photographs document the areas included in the confirmed review.",
            "confirmed": True,
        },
        {
            "id": "finding-2",
            "text": "The proposed scope remains limited to the contractor-confirmed work items.",
            "confirmed": True,
        },
    ]
    data["financingNotes"] = [
        {
            "id": "finance-1",
            "text": "Financing availability and eligibility are confirmed separately.",
        },
        {
            "id": "finance-2",
            "text": "Use the company-approved payment methods and disclosures.",
        },
    ]
    count = (
        8
        if identifier == "payments.extended"
        else 3
        if identifier in {"terms.three", "payments.three", "terms.compact"}
        else 4
    )
    titles = [
        "Deposit",
        "Project preparation",
        "Roofing progress",
        "Weatherproofing",
        "Reinstallation",
        "Final details",
        "Walkthrough",
        "Completion",
    ]
    payments = [
        {
            "id": f"payment-{index}",
            "title": titles[index]
            if count == EXTENDED_PAYMENTS
            else ["Deposit", "Roofing progress", "Reinstallation", "Completion"][index],
            "trigger": "At the confirmed project milestone.",
            "kind": "percent",
            "basisPoints": 1250 if count == EXTENDED_PAYMENTS else 3000,
        }
        for index in range(count)
    ]
    payments[0] = {
        "id": "payment-0",
        "title": "Deposit",
        "trigger": "At the agreed signing milestone.",
        "kind": "fixed",
        "amountCents": 100000
        if count == THREE_PAYMENTS
        else 65000
        if count == FOUR_PAYMENTS
        else 81250,
    }
    payments[-1] = {
        "id": f"payment-{count - 1}",
        "title": "Completion",
        "trigger": "After completion and the final walkthrough.",
        "kind": "balance",
    }
    data["paymentSchedule"] = {"approved": True, "milestones": payments}
    data["annotations"] = []
    layout = LAYOUTS[identifier]
    photo_count = (
        min(layout.max_photos, 4)
        if layout.category == "inspection"
        else min(layout.max_photos, 8)
        if layout.category in {"gallery", "map"}
        else 0
    )
    if identifier == "map.full":
        photo_count = 1
    page = {
        "id": "page-" + identifier.replace(".", "-"),
        "category": layout.category,
        "layout": {"id": identifier, "version": 1},
        "placementIds": [f"photo-{index}" for index in range(photo_count)],
        "showSummary": False,
    }
    if identifier == "inspection.featured":
        page["placementIds"] = ["photo-1"]
    if layout.category == "map":
        content = base64.b64decode(reference_fixture_photo("diagram").split(",", 1)[1])
        path = media / "images/uploaded-map.jpg"
        path.write_bytes(content)
        width, height = Image.open(io.BytesIO(content)).size
        data["assets"][0].update(
            {
                "storageKey": "images/uploaded-map.jpg",
                "sha256": hashlib.sha256(content).hexdigest(),
                "width": width,
                "height": height,
                "classification": "property_map",
                "classificationConfirmed": True,
            }
        )
        data["placements"][0]["caption"] = "Uploaded map image · reference fixture"
        data["placements"][0]["fit"] = "contain"
    if layout.category == "warranty":
        page["warrantyIds"] = (
            ["workmanship"]
            if identifier == "terms.compact"
            else ["workmanship", "material"]
        )
    if layout.category in {"warranty", "payments"}:
        page.update(
            {"showFinancing": True, "financingNoteIds": ["finance-1", "finance-2"]}
        )
    if layout.category == "appendix":
        page.update(
            {
                "showSummary": True,
                "serviceIds": ["solar"],
                "warrantyIds": ["workmanship"],
            }
        )
        data["services"][0]["inclusions"] = [
            {"id": "protect", "text": "Protect the confirmed adjoining work areas."}
        ]
        data["services"][0]["exclusions"] = [
            {
                "id": "extra",
                "text": "Additional work requires confirmation before proceeding.",
            }
        ]
    data["pages"] = [page]
    return ProposalDocument.model_validate(data)


def fifteen_photos(document: ProposalDocument, media: Path) -> ProposalDocument:
    data = document.model_dump(mode="json")
    for index in range(1, 9):
        content = base64.b64decode(
            reference_fixture_photo(
                f"condition-{index}", "gutters-fascia-maintenance"
            ).split(",", 1)[1]
        )
        path = media / f"images/exterior-{index}.jpg"
        path.write_bytes(content)
        width, height = Image.open(io.BytesIO(content)).size
        data["assets"].append(
            {
                "id": f"exterior-{index}",
                "storageKey": f"images/exterior-{index}.jpg",
                "sha256": hashlib.sha256(content).hexdigest(),
                "width": width,
                "height": height,
            }
        )
        data["placements"].append(
            {
                "id": f"exterior-{index}",
                "assetId": f"exterior-{index}",
                "caption": f"Exterior reference fixture {index}",
            }
        )
    identifiers = [f"photo-{index}" for index in range(1, 8)] + [
        f"exterior-{index}" for index in range(1, 9)
    ]
    data["pages"] = [
        {
            "id": f"gallery-{index}",
            "category": "gallery",
            "layout": {"id": "gallery.eight", "version": 1},
            "placementIds": identifiers[start : start + 8],
        }
        for index, start in enumerate(range(0, 15, 8))
    ]
    return ProposalDocument.model_validate(data)


def main() -> None:
    output = ROOT / "qa/proposal-studio/phase-03b"
    output.mkdir(parents=True, exist_ok=True)
    media = output / "fixtures"
    proposal_renderer.STATIC_ROOT = media
    cases = [
        (identifier, evidence_document(identifier, media))
        for identifier, layout in LAYOUTS.items()
        if layout.category not in {"cover", "scope"}
    ]
    for count, identifier in [
        (0, "inspection.text"),
        (1, "gallery.two"),
        (3, "gallery.four"),
        (7, "gallery.eight"),
    ]:
        data = evidence_document(identifier, media).model_dump(mode="json")
        data["pages"][0]["placementIds"] = [f"photo-{index}" for index in range(count)]
        cases.append((f"photos-{count}", ProposalDocument.model_validate(data)))
    cases.append(
        ("photos-15", fifteen_photos(evidence_document("gallery.eight", media), media))
    )
    map_case = evidence_document("map.full", media).model_dump(mode="json")
    map_case["pages"].append(
        {
            "id": "map-supporting-photos",
            "category": "gallery",
            "layout": {"id": "gallery.eight", "version": 1},
            "placementIds": [f"photo-{index}" for index in range(1, 8)],
        }
    )
    cases.append(("map-and-seven-photos", ProposalDocument.model_validate(map_case)))
    reports = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 816, "height": 1056})
        for name, document in cases:
            html = proposal_renderer.render_composed_proposal(document)
            (output / f"{name}.html").write_text(html, encoding="utf-8")
            (output / f"{name}.json").write_text(
                document.model_dump_json(indent=2), encoding="utf-8"
            )
            page.set_content(html, wait_until="load")
            page.evaluate("document.fonts.ready")
            page.evaluate(
                "Promise.all(Array.from(document.images).map(image => image.decode()))"
            )
            measurements = []
            for index, sheet in enumerate(page.locator(".sheet").all()):
                measurements.append(sheet.evaluate(INTEGRITY))
                sheet.screenshot(
                    path=str(output / f"{name}-{index + 1}.png"), animations="disabled"
                )
            page.pdf(
                path=str(output / f"{name}.pdf"),
                prefer_css_page_size=True,
                print_background=True,
            )
            verify_pdf(output / f"{name}.pdf", len(document.pages))
            reports.append({"case": name, "pages": measurements})
        browser.close()
    write_report(output / "measurements.json", reports)
    require(
        not any(page["problems"] for report in reports for page in report["pages"]),
        "Evidence layout requires refinement",
    )


if __name__ == "__main__":
    main()
