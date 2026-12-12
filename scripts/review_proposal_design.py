# ruff: noqa: E402
# Standalone QA entry: set the backend module path before importing application code.
"""Render three gated print explorations using local, deterministic fixture content."""

import base64
import io
import json
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright
from proposal_review_tools import verify_pdf, write_report

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.services.proposal_design import render_design_study


def reference_fixture_photo(
    slot: str = "cover-aerial", template: str = "solar-tile-repair-maintenance"
) -> str:
    # Test-only crop; neither source customers nor this photograph initialize new drafts.
    fixture = json.loads(
        (ROOT / f"backend/tests/fixtures/estimate_templates/{template}.json").read_text(
            encoding="utf-8"
        )
    )
    crop = fixture["photoCrops"][slot]
    original = Image.open(
        ROOT / f"tmp/pdfs/estimate-baselines/{template}-{crop['page']}.png"
    )
    x_scale, y_scale = original.width / 1103, original.height / 1426
    rect = [
        round(value * (x_scale if index % 2 == 0 else y_scale))
        for index, value in enumerate(crop["rect"])
    ]
    # Omit the old address marker embedded near the top of the reference photograph.
    if slot == "cover-aerial":
        rect[1] += round((rect[3] - rect[1]) * 0.30)
        rect[3] -= round(80 * y_scale)
    photo = original.crop(rect).convert("RGB")
    output = io.BytesIO()
    photo.save(output, format="JPEG", quality=95)
    return "data:image/jpeg;base64," + base64.b64encode(output.getvalue()).decode()


def reference_photo() -> str:
    return reference_fixture_photo()


def main() -> None:
    output = ROOT / "qa/proposal-studio/phase-02a"
    output.mkdir(parents=True, exist_ok=True)
    reports = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 816, "height": 1056}, device_scale_factor=1
        )
        for direction in ("editorial", "framed", "architectural"):
            html = render_design_study(direction, reference_photo())
            (output / f"{direction}.html").write_text(html, encoding="utf-8")
            page.set_content(html, wait_until="load")
            page.evaluate("document.fonts.ready")
            page.evaluate(
                "Promise.all(Array.from(document.images).map(image => image.decode()))"
            )
            bounds = page.locator(".doc-footer").bounding_box()
            overflow = page.locator(".sheet-inner").evaluate(
                "el => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth"
            )
            page.screenshot(
                path=str(output / f"{direction}.png"),
                full_page=True,
                animations="disabled",
            )
            page.pdf(
                path=str(output / f"{direction}.pdf"),
                prefer_css_page_size=True,
                print_background=True,
            )
            verify_pdf(output / f"{direction}.pdf", 1)
            reports.append(
                {"direction": direction, "overflow": overflow, "footerBounds": bounds}
            )
        browser.close()
    write_report(output / "measurements.json", reports)


if __name__ == "__main__":
    main()
