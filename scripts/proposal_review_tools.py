"""Checks shared by the local print-review CLIs; failures remain active under python -O."""

import json
import sys
from pathlib import Path

from pypdf import PdfReader

LETTER_WIDTH_PT = 612
LETTER_HEIGHT_PT = 792


def require(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(message)


def verify_pdf(path: Path, expected_pages: int) -> None:
    document = PdfReader(path)
    require(len(document.pages) == expected_pages, "Unexpected PDF page count")
    require(
        all(
            float(page.mediabox.width) == LETTER_WIDTH_PT
            and float(page.mediabox.height) == LETTER_HEIGHT_PT
            for page in document.pages
        ),
        "Unexpected PDF page dimensions",
    )
    require(
        all(page.extract_text().strip() for page in document.pages),
        "Missing selectable text",
    )


def write_report(path: Path, payload: list[dict]) -> None:
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    sys.stdout.write(json.dumps(payload) + "\n")
