# ruff: noqa: E402
# Standalone QA entry: set the backend module path before importing application code.
"""Capture and measure the deterministic document library before advancing a visual gate."""

import argparse
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright
from proposal_review_tools import require, verify_pdf, write_report
from review_proposal_design import reference_fixture_photo, reference_photo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.proposal_design import (
    render_composite_gallery,
    render_primitive_gallery,
)
from app.services.proposal_visual_integrity import (
    DOCUMENT_INTEGRITY_SCRIPT as INTEGRITY,
)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--phase", choices=["primitives", "composites"], default="primitives"
    )
    args = parser.parse_args()
    phase = "phase-02b" if args.phase == "primitives" else "phase-02c"
    output = ROOT / "qa/proposal-studio" / phase
    output.mkdir(parents=True, exist_ok=True)
    photographs = [
        reference_fixture_photo(f"condition-{index}") for index in range(1, 8)
    ] + [reference_photo()]
    html = (
        render_primitive_gallery(reference_photo())
        if args.phase == "primitives"
        else render_composite_gallery(reference_photo(), photographs)
    )
    (output / f"{args.phase}.html").write_text(html, encoding="utf-8")
    measurements = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 816, "height": 1056})
        page.set_content(html, wait_until="load")
        page.evaluate("document.fonts.ready")
        page.evaluate(
            "Promise.all(Array.from(document.images).map(image => image.decode()))"
        )
        require(
            page.evaluate(
                "document.fonts.check('800 24px ProposalHeading') && "
                "document.fonts.check('400 14px ProposalBody')"
            ),
            "Required fonts did not load",
        )
        for index, sheet in enumerate(page.locator(".sheet").all()):
            measurements.append(sheet.evaluate(INTEGRITY))
            sheet.screenshot(
                path=str(output / f"{args.phase}-{index + 1}.png"),
                animations="disabled",
            )
        page.pdf(
            path=str(output / f"{args.phase}.pdf"),
            prefer_css_page_size=True,
            print_background=True,
        )
        browser.close()
    verify_pdf(output / f"{args.phase}.pdf", 7 if args.phase == "primitives" else 8)
    write_report(output / "measurements.json", measurements)
    require(
        not any(item["problems"] for item in measurements),
        "Visual integrity check failed",
    )


if __name__ == "__main__":
    main()
