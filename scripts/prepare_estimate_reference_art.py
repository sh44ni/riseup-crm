"""Extract original brand artwork and existing embedded fonts without redrawing them."""

import base64
import io
import json
import re
from pathlib import Path

import fitz
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "backend/static/images/estimates/reference"


def raster(filename: str, page_number: int) -> Image.Image:
    with fitz.open(ROOT / "estimate_templates" / filename) as document:
        page = document[page_number - 1]
        content = document.extract_image(page.get_images()[0][0])["image"]
    return Image.open(io.BytesIO(content)).convert("RGB").resize((1103, 1426))


def main() -> None:
    ART.mkdir(parents=True, exist_ok=True)
    conversion = raster("FEF7456C-983F-404C-9059-991A0B804551.pdf", 1)
    fragments = {
        "partner": (35, 1220, 340, 1330),
        "local": (345, 1215, 540, 1330),
        "bbb": (545, 1215, 795, 1330),
    }
    for name, box in fragments.items():
        conversion.crop(box).save(ART / (name + ".png"))
    repair = raster("418DCBD4-6F96-4AC8-B34C-AD38ABD37510.pdf", 2)
    repair.crop((0, 200, 27, 1200)).save(ART / "palm-edge.png")
    repair.crop((42, 50, 301, 237)).save(ART / "logo.png")
    repair.crop((137, 385, 200, 450)).save(ART / "repair-icon.png")
    repair.crop((678, 867, 738, 932)).save(ART / "underlayment-icon.png")
    for index, rect in enumerate(
        [
            (87, 1288, 146, 1338),
            (261, 1288, 307, 1339),
            (428, 1288, 470, 1340),
            (598, 1284, 633, 1329),
            (762, 1284, 798, 1329),
            (937, 1285, 993, 1340),
        ],
        1,
    ):
        repair.crop(rect).save(ART / f"inclusion-{index}.png")
    cover = raster("418DCBD4-6F96-4AC8-B34C-AD38ABD37510.pdf", 1)
    for name, rect in {
        "craft-icon": (41, 1133, 118, 1205),
        "materials-icon": (426, 1133, 504, 1205),
        "trust-icon": (806, 1133, 884, 1205),
    }.items():
        cover.crop(rect).save(ART / (name + ".png"))
    conditions = raster("F7FEB147-290C-4E64-A303-5E8EA93D6E57.pdf", 2)
    for name, rect in {
        "partner": (80, 1265, 321, 1346),
        "local": (398, 1256, 525, 1351),
        "bbb": (607, 1259, 752, 1344),
    }.items():
        conditions.crop(rect).save(ART / (name + ".png"))
    # Decorative roof/palm swoosh only. Excludes all photographs, captions and text.
    mask = Image.new("L", conditions.size)
    ImageDraw.Draw(mask).polygon(
        [(0, 1053), (1058, 1053), (1058, 845), (1103, 845), (1103, 1161), (0, 1161)],
        fill=255,
    )
    decoration = conditions.convert("RGBA")
    decoration.putalpha(mask)
    decoration.crop((0, 845, 1103, 1161)).save(ART / "conditions-swoosh.png")
    template = ROOT / "backend/app/templates/estimates/two_options_estimate.html"
    rules = []
    for index, match in enumerate(
        re.finditer(r"@font-face\{([^}]+)\}", template.read_text(encoding="utf-8"))
    ):
        rule = match.group(0)
        encoded = re.search(r"base64,([^\)]+)", rule)
        if encoded is not None:
            name = f"reference-{index}.woff2"
            (ROOT / "backend/static/fonts" / name).write_bytes(
                base64.b64decode(encoded[1])
            )
            rules.append(rule.replace(encoded[1], "{" + name + "}"))
    (template.parent / "reference/fonts.json").write_text(
        json.dumps(rules), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
