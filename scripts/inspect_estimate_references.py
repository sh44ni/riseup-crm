"""Freeze source metadata and render repeatable visual baselines (development only)."""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

import fitz

ROOT = Path(__file__).resolve().parents[1]
SOURCES = (
    ("concrete-tile-leak-repair", "418DCBD4-6F96-4AC8-B34C-AD38ABD37510.pdf",
     ("cover", "repair-scope", "warranty-payments")),
    ("gutters-fascia-maintenance", "69B6CDCC-ABEA-4088-BBD3-43226FB277A6.pdf",
     ("cover", "four-options", "conditions-eight", "warranty-payments")),
    ("solar-tile-repair-maintenance", "F7FEB147-290C-4E64-A303-5E8EA93D6E57.pdf",
     ("cover", "conditions-diagram", "three-services", "warranty-payments", "aerial-appendix")),
    ("roof-conversion-exterior", "FEF7456C-983F-404C-9059-991A0B804551.pdf",
     ("cover", "three-services", "conditions-diagram", "warranty-payments")),
)


def inspect_sources() -> dict:
    """Identical inputs produce identical manifests, without timestamps or host paths."""
    templates = []
    for template_id, filename, roles in SOURCES:
        source = ROOT / "estimate_templates" / filename
        with fitz.open(source) as document:
            pages = []
            for number, page in enumerate(document):
                pages.append({
                    "number": number + 1, "role": roles[number],
                    "widthPt": page.rect.width, "heightPt": page.rect.height,
                    "fonts": sorted({font[3] for font in page.get_fonts()}),
                    "extractableText": page.get_text(),
                    "images": [{"width": image[2], "height": image[3]}
                               for image in page.get_images()],
                })
        templates.append({
            "id": template_id, "source": filename,
            "sha256": hashlib.sha256(source.read_bytes()).hexdigest(), "pages": pages,
        })
    return {"schemaVersion": 1, "templates": templates}


def render_sources(output: Path, dpi: int) -> None:
    executable = shutil.which("pdftoppm")
    if not executable:
        raise SystemExit("pdftoppm is required to render the reference baselines")
    output.mkdir(parents=True, exist_ok=True)
    for template_id, filename, _roles in SOURCES:
        subprocess.run([
            executable, "-r", str(dpi), "-png",
            str(ROOT / "estimate_templates" / filename), str(output / template_id),
        ], check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--render", action="store_true")
    parser.add_argument("--dpi", type=int, default=144)
    parser.add_argument("--output", type=Path, default=ROOT / "tmp/pdfs/estimate-baselines")
    args = parser.parse_args()
    manifest_path = ROOT / "backend/tests/fixtures/estimate_templates/sources.json"
    encoded = json.dumps(inspect_sources(), indent=2, ensure_ascii=False) + "\n"
    if args.check:
        if not manifest_path.exists() or manifest_path.read_text(encoding="utf-8") != encoded:
            raise SystemExit("Reference PDFs differ from the frozen manifest")
    else:
        manifest_path.parent.mkdir(parents=True, exist_ok=True)
        manifest_path.write_text(encoded, encoding="utf-8")
    if args.render:
        render_sources(args.output, args.dpi)
    print("Verified four source PDFs and 16 pages" if args.check else "Wrote source manifest")


if __name__ == "__main__":
    main()
