"""Render all candidate pages for review; this does not activate any template."""

import argparse
import io
import json
import sys
from pathlib import Path

import fitz
from PIL import Image, ImageChops, ImageDraw, ImageStat
from playwright.sync_api import sync_playwright
from reference_fixture_tools import (
    FIELD_REGIONS_JS,
    fixture_asset_resolver,
    reference_fixture,
    save_comparison,
    source_rasters,
    write_review_index,
)

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.estimate_pdf_geometry import preserve_page_sizes
from app.services.estimate_template_registry import get_all_templates
from app.services.reference_estimate_defaults import (
    get_reference_defaults,
)
from app.services.reference_estimate_renderer import render_reference_html


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--reference", action="store_true", help="Use populated source fixtures"
    )
    parser.add_argument("--template", help="Render one registered reference layout")
    args = parser.parse_args()
    output = (
        ROOT
        / "tmp/pdfs/estimate-candidates"
        / ("populated" if args.reference else "drafts")
    )
    output.mkdir(parents=True, exist_ok=True)
    results = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page()
        for template in get_all_templates()[1:]:
            template_id = template["id"]
            if args.template and args.template != template_id:
                continue
            fixture = reference_fixture(template_id) if args.reference else None
            sources = source_rasters(fixture) if fixture else None
            data = (
                fixture["proposalData"]
                if fixture
                else get_reference_defaults(template_id)
            )
            resolver = (
                fixture_asset_resolver(fixture, sources, output) if fixture else None
            )
            html = render_reference_html(
                data, asset_resolver=resolver, inspect_fields=True
            )
            (output / (template_id + ".html")).write_text(html, encoding="utf-8")
            page.set_content(html, wait_until="networkidle")
            page.evaluate("document.fonts.ready")
            page.evaluate(
                "Promise.all(Array.from(document.images).map(image => image.decode()))"
            )
            regions = page.evaluate(FIELD_REGIONS_JS)
            (output / (template_id + "-regions.json")).write_text(
                json.dumps(regions, indent=2, ensure_ascii=False), encoding="utf-8"
            )
            marked = Image.open(io.BytesIO(page.screenshot(full_page=True))).convert(
                "RGB"
            )
            html = render_reference_html(data, asset_resolver=resolver)
            (output / (template_id + ".html")).write_text(html, encoding="utf-8")
            page.set_content(html, wait_until="networkidle")
            page.evaluate("document.fonts.ready")
            page.evaluate(
                "Promise.all(Array.from(document.images).map(image => image.decode()))"
            )
            plain = Image.open(io.BytesIO(page.screenshot(full_page=True))).convert(
                "RGB"
            )
            inspection_drift = (
                sum(ImageStat.Stat(ImageChops.difference(marked, plain)).mean) / 3
            )
            pdf = page.pdf(print_background=True, prefer_css_page_size=True)
            pdf = preserve_page_sizes(pdf, template["pages"])
            (output / (template_id + ".pdf")).write_bytes(pdf)
            overflows = page.locator("[data-fit]").evaluate_all("""elements => elements
                .filter(e => (e.style.height || e.hasAttribute('data-box')) && Array.from(e.children).some(child =>
                    child.getBoundingClientRect().bottom > e.getBoundingClientRect().bottom + 1))
                .map(e => ({text:e.textContent.trim().slice(0,80),height:e.clientHeight,
                           contentHeight:e.scrollHeight}))""")
            with fitz.open(stream=pdf, filetype="pdf") as document:
                thumbs = []
                comparisons = []
                for index, pdf_page in enumerate(document):
                    image_path = output / f"{template_id}-p{index + 1}.png"
                    pdf_page.get_pixmap(matrix=fitz.Matrix(1.2, 1.2)).save(image_path)
                    image = Image.open(image_path).convert("RGB")
                    if sources:
                        comparisons.append(
                            save_comparison(
                                sources[index],
                                image,
                                output / f"{template_id}-p{index + 1}",
                            )
                        )
                    image.thumbnail((400, 530))
                    thumb = Image.new("RGB", (420, 560), "#eeeeee")
                    thumb.paste(image, ((420 - image.width) // 2, 10))
                    ImageDraw.Draw(thumb).text(
                        (10, 540), f"Page {index + 1}", fill="black"
                    )
                    thumbs.append(thumb)
                contact = Image.new("RGB", (420 * len(thumbs), 560), "white")
                for index, thumb in enumerate(thumbs):
                    contact.paste(thumb, (420 * index, 0))
                contact.save(output / (template_id + "-contact.png"))
                results.append(
                    {
                        "templateId": template_id,
                        "pageCount": len(document),
                        "pageSizesPt": [
                            [p.rect.width, p.rect.height] for p in document
                        ],
                        "overflows": overflows,
                        "referenceFixture": bool(fixture),
                        "inspectionMeanPixelDifference": round(inspection_drift, 8),
                        "comparisons": comparisons,
                        "mappedRegions": len(regions),
                    }
                )
        browser.close()
    (output / "review.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    if args.reference:
        write_review_index(output, results)
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
