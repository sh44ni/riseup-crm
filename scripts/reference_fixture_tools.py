"""Development-only reference assets. No customer example images enter app/static."""

import base64
import hashlib
import html
import io
import json
from pathlib import Path

import fitz
from PIL import Image, ImageChops, ImageEnhance, ImageStat

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "backend/tests/fixtures/estimate_templates"
CANVAS = (1103, 1426)


def reference_fixture(template_id: str) -> dict:
    fixture = json.loads(
        (FIXTURES / (template_id + ".json")).read_text(encoding="utf-8")
    )
    source = ROOT / "estimate_templates" / fixture["sourceFile"]
    if hashlib.sha256(source.read_bytes()).hexdigest() != fixture["sourceSha256"]:
        raise ValueError("Source PDF does not match the frozen reference")
    return fixture


def source_rasters(fixture: dict) -> list[Image.Image]:
    with fitz.open(ROOT / "estimate_templates" / fixture["sourceFile"]) as document:
        pages = []
        for page in document:
            pixmap = page.get_pixmap(
                matrix=fitz.Matrix(
                    CANVAS[0] / page.rect.width, CANVAS[1] / page.rect.height
                ),
                alpha=False,
            )
            pages.append(
                Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
            )
        return pages


def fixture_asset_resolver(fixture: dict, rasters: list[Image.Image], output: Path):
    """Only the review command receives this resolver; HTTP payloads cannot select it."""
    assets = {}
    directory = output / "reference-photo-crops" / fixture["proposalData"]["templateId"]
    directory.mkdir(parents=True, exist_ok=True)
    for slot_id, crop in fixture["photoCrops"].items():
        image = rasters[crop["page"] - 1].crop(tuple(round(v) for v in crop["rect"]))
        data = io.BytesIO()
        image.save(data, format="PNG")
        (directory / (slot_id + ".png")).write_bytes(data.getvalue())
        assets[crop["url"]] = (
            "data:image/png;base64," + base64.b64encode(data.getvalue()).decode()
        )

    def resolve(value: str) -> str:
        if value in assets:
            return assets[value]
        from app.services.pdf_generator import _to_data_uri

        return _to_data_uri(value)

    return resolve


def save_comparison(source: Image.Image, candidate: Image.Image, prefix: Path) -> dict:
    source = source.convert("RGB").resize(CANVAS)
    candidate = candidate.convert("RGB").resize(CANVAS)
    difference = ImageChops.difference(source, candidate)
    side_by_side = Image.new("RGB", (CANVAS[0] * 2, CANVAS[1]), "white")
    side_by_side.paste(source, (0, 0))
    side_by_side.paste(candidate, (CANVAS[0], 0))
    side_by_side.save(str(prefix) + "-comparison.png")
    Image.blend(source, candidate, 0.5).save(str(prefix) + "-overlay.png")
    ImageEnhance.Contrast(difference).enhance(3).save(str(prefix) + "-difference.png")
    return {
        "meanAbsolutePixelDifference": round(
            sum(ImageStat.Stat(difference).mean) / 3, 3
        ),
        "visualMatchApproved": False,
    }


def write_review_index(output: Path, results: list[dict]) -> None:
    sections = []
    for result in results:
        template_id = html.escape(result["templateId"])
        pages = []
        for number in range(1, result["pageCount"] + 1):
            prefix = f"{template_id}-p{number}"
            pages.append(
                f"<details><summary>Page {number}: source / draft</summary>"
                '<div class="labels"><b>Original reference</b><b>Current HTML draft</b></div>'
                f'<img loading="lazy" src="{prefix}-comparison.png" alt="Page {number} comparison">'
                f'<p><a href="{prefix}-overlay.png">50% overlay</a> · '
                f'<a href="{prefix}-difference.png">Pixel difference</a></p></details>'
            )
        sections.append(
            f"<section><h2>{template_id}</h2><p>{result['pageCount']} pages · "
            f"{result['mappedRegions']} mapped field/photo occurrences · "
            f"{len(result['overflows'])} measured overflow regions</p>{''.join(pages)}</section>"
        )
    (output / "index.html").write_text(
        '<!doctype html><html lang="en"><meta charset="utf-8"><title>Estimate design review</title>'
        "<style>body{font:16px Arial,sans-serif;margin:32px auto;max-width:1500px;padding:0 20px;"
        "color:#12233b;background:#f4f7fa}section,details{background:white;padding:20px;margin:18px 0;"
        "border:1px solid #ccd9e5;border-radius:8px}summary{cursor:pointer;font-weight:bold}"
        "img{width:100%;height:auto;display:block}.labels{display:flex;margin-top:20px}"
        ".labels b{width:50%;text-align:center}.status{color:#8d3600}a{color:#005ba8}</style>"
        '<h1>Estimate design review</h1><p class="status">Drafts under review. '
        "None of these layouts is approved as an exact reference match or for customer delivery.</p>"
        "<p>Each comparison shows the original on the left and rendered HTML on the right. "
        "Field markers are excluded from the rendered candidates. Passing geometry and overflow "
        "checks does not establish visual fidelity.</p>"
        + "".join(sections)
        + "</html>",
        encoding="utf-8",
    )


FIELD_REGIONS_JS = """() => Array.from(document.querySelectorAll('[data-field-path], [data-photo-slot]')).map(element => {
    const page = element.closest('[data-page]');
    const canvas = element.closest('.page').getBoundingClientRect();
    const bounds = element.getBoundingClientRect();
    return {page:Number(page.dataset.page),path:element.dataset.fieldPath || 'photos.'+element.dataset.photoSlot,
        text:element.dataset.fieldPath ? element.textContent : null,
        rect:[bounds.left-canvas.left,bounds.top-canvas.top,bounds.right-canvas.left,bounds.bottom-canvas.top]
            .map((v,i)=>Math.round(v*(i%2===0 ? 1103/canvas.width : 1426/canvas.height)*100)/100)};
})"""
