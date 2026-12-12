# ruff: noqa: E402
# Standalone QA entry: set the backend module path before importing application code.
"""Render canonical documents through every approved-development cover/scope layout."""

import argparse
import base64
import hashlib
import io
import sys
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from PIL import Image
from playwright.sync_api import sync_playwright
from proposal_review_tools import require, verify_pdf, write_report
from review_proposal_design import reference_fixture_photo, reference_photo
from review_proposal_library import INTEGRITY

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.schemas.proposal_document import ProposalDocument
from app.services import proposal_renderer
from app.services.proposal_brand import load_riseup_brand
from app.services.proposal_design_fixtures import composite_fixtures
from app.services.proposal_layouts import LAYOUTS


def _fixture_media(photos: list[str], media_root: Path) -> tuple[list, list]:
    assets, placements = [], []
    for index, src in enumerate(photos):
        content = base64.b64decode(src.split(",", 1)[1])
        path = media_root / f"images/photo-{index}.jpg"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        width, height = Image.open(io.BytesIO(content)).size
        assets.append(
            {
                "id": f"a{index}",
                "storageKey": f"images/photo-{index}.jpg",
                "sha256": hashlib.sha256(content).hexdigest(),
                "width": width,
                "height": height,
                "origin": "property",
            }
        )
        placements.append(
            {
                "id": f"photo-{index}",
                "assetId": f"a{index}",
                "caption": f"Documented project condition {index + 1}",
            }
        )
    return assets, placements


def _fixture_services(layout_id: str, fixtures: dict) -> list[dict]:
    services = []
    for index, service in enumerate(fixtures["services"]):
        services.append(
            {
                **service,
                "scope": [
                    {"id": f"s{index}-{number}", "text": text}
                    for number, text in enumerate(service["scope"])
                ],
                "fixedPriceCents": fixtures["amounts"][service["id"]],
                "warrantyIds": ["workmanship"],
                "confirmed": True,
            }
        )
    services[0].update(
        {
            "pricingModel": "per_unit",
            "quantity": "9",
            "unit": "panels",
            "unitPriceCents": 20000,
            "fixedPriceCents": None,
        }
    )
    if layout_id in {"scope.detailed", "scope.expanded", "scope.text"}:
        detailed = fixtures["detailed"]
        services = [
            {
                **detailed,
                "scope": [
                    {"id": f"stage-{number}", "text": text}
                    for number, text in enumerate(detailed["scope"])
                ],
                "fixedPriceCents": 320000,
                "discount": {"kind": "fixed", "amountCents": 50000},
                "warrantyIds": ["workmanship"],
                "confirmed": True,
            }
        ]
    if layout_id == "scope.two-column":
        services = services[:2]
    if layout_id == "scope.four-grid":
        services.append(
            {
                "id": "exterior",
                "title": "Gutter & fascia work",
                "scope": [
                    {
                        "id": "exterior-1",
                        "text": "Complete the confirmed exterior work.",
                    },
                    {
                        "id": "exterior-2",
                        "text": "Clean the site and document completion.",
                    },
                ],
                "fixedPriceCents": 120000,
                "confirmed": True,
                "warrantyIds": ["workmanship"],
            }
        )
        for service in services:
            service["scope"] = service["scope"][:2]
            service["materials"] = []
    for service in services:
        for field in ("materials", "inclusions", "exclusions"):
            service[field] = [
                {"id": f"{service['id']}-{field}-{index}", "text": text}
                for index, text in enumerate(service.get(field, []))
            ]
    return services


def _fixture_page(layout_id: str, services: list[dict], placements: list[dict]) -> dict:
    layout = LAYOUTS[layout_id]
    photo_ids = [
        placement["id"]
        for placement in placements[
            : (
                layout.min_photos
                if layout.category == "cover"
                else max(layout.min_photos, len(services))
            )
        ]
    ]
    if layout_id in {
        "cover.branded",
        "scope.text",
        "scope.expanded",
        "scope.alternatives",
        "scope.packages",
    }:
        photo_ids = []
    page = {
        "id": "page-" + layout_id.replace(".", "-"),
        "category": layout.category,
        "layout": {"id": layout_id, "version": 1},
        "serviceIds": []
        if layout.category == "cover"
        else [service["id"] for service in services],
        "placementIds": photo_ids,
    }
    if (
        layout.category == "scope"
        and photo_ids
        and layout_id not in {"scope.alternatives", "scope.packages"}
    ):
        page["serviceImagePlacementIds"] = {
            service["id"]: photo_ids[index] for index, service in enumerate(services)
        }
    if layout_id == "scope.packages":
        page["offerIds"] = ["package"]
    return page


def fixture_document(layout_id: str, media_root: Path) -> ProposalDocument:
    photos = [reference_photo()] + [
        reference_fixture_photo(f"condition-{index}") for index in range(1, 8)
    ]
    fixtures = composite_fixtures(photos[0], photos)
    assets, placements = _fixture_media(photos, media_root)
    services = _fixture_services(layout_id, fixtures)
    offers = [
        {
            "id": "included",
            "title": "Included project scope",
            "serviceIds": [service["id"] for service in services],
        }
    ]
    if layout_id in {"cover.options", "scope.alternatives", "scope.packages"}:
        offers = [
            {"id": "repair", "title": "Localized repair", "serviceIds": ["repair"]},
            {
                "id": "package",
                "title": "Coordinated repair & solar package",
                "serviceIds": [service["id"] for service in services],
                "pricingBasis": "package",
                "packagePriceCents": 650000,
            },
        ]
    page = _fixture_page(layout_id, services, placements)
    return ProposalDocument.model_validate(
        {
            "id": str(uuid5(NAMESPACE_URL, "riseup-qa:" + layout_id)),
            "title": "Roof repair & solar renewal",
            "subtitle": "PROJECT SCOPE · INVESTMENT · TERMS",
            "summary": (
                "A coordinated scope for solar access, localized tile roof work "
                "and ongoing roof maintenance."
            ),
            "brand": load_riseup_brand().model_dump(mode="json"),
            "company": {"name": "RISEUP ROOFING & CONSTRUCTION INC.", "approved": True},
            "customer": {"name": "Example Customer"},
            "property": {"address": "Example property", "city": "San Diego County"},
            "services": services,
            "offers": offers,
            "selection": {"offerId": offers[-1]["id"]},
            "warranties": [
                {
                    **policy,
                    "version": 1,
                    "terms": [
                        {"id": f"{policy['id']}-{index}", "text": text}
                        for index, text in enumerate(policy["terms"])
                    ],
                }
                for policy in fixtures["policies"]
            ],
            "assets": assets,
            "placements": placements,
            "pages": [page],
        }
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--family", choices=["cover", "scope"], required=True)
    args = parser.parse_args()
    output = ROOT / "qa/proposal-studio/phase-03a" / args.family
    output.mkdir(parents=True, exist_ok=True)
    media = output / "fixtures"
    proposal_renderer.STATIC_ROOT = media
    results = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 816, "height": 1056})
        cases = [
            (identifier, identifier, None)
            for identifier, layout in LAYOUTS.items()
            if layout.category == args.family
        ]
        if args.family == "cover":
            long_title = (
                "Roof repair, solar panel reinstallation and coordinated exterior "
                "improvements for a multi-stage residential project"
            )
            cases += [
                ("cover.long-title", "cover-long-title-measured", long_title),
                ("cover.branded", "cover.branded-long", long_title),
            ]
        for identifier, case_name, title in cases:
            document = fixture_document(identifier, media)
            if title:
                document.title = title
            html = proposal_renderer.render_composed_proposal(document)
            name = case_name.replace(".", "-")
            (output / f"{name}.html").write_text(html, encoding="utf-8")
            (output / f"{name}.json").write_text(
                document.model_dump_json(indent=2), encoding="utf-8"
            )
            page.set_content(html, wait_until="load")
            page.evaluate("document.fonts.ready")
            page.evaluate(
                "Promise.all(Array.from(document.images).map(image => image.decode()))"
            )
            result = page.locator(".sheet").evaluate(INTEGRITY)
            result["layout"] = case_name
            results.append(result)
            page.screenshot(
                path=str(output / f"{name}.png"), full_page=True, animations="disabled"
            )
            page.pdf(
                path=str(output / f"{name}.pdf"),
                prefer_css_page_size=True,
                print_background=True,
            )
            verify_pdf(output / f"{name}.pdf", 1)
        browser.close()
    write_report(output / "measurements.json", results)
    require(
        not any(result["problems"] for result in results), "Layout needs refinement"
    )


if __name__ == "__main__":
    main()
