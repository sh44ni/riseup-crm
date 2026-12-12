"""Preserve source MediaBoxes despite Chromium's fractional-point paper rounding."""

import io

from pypdf import PdfReader, PdfWriter


def preserve_page_sizes(content: bytes, pages: list[dict]) -> bytes:
    reader = PdfReader(io.BytesIO(content))
    if len(reader.pages) != len(pages):
        message = "Rendered page count does not match the reference layout"
        raise ValueError(message)
    writer = PdfWriter()
    for page, expected in zip(reader.pages, pages, strict=True):
        width, height = expected["widthPt"], expected["heightPt"]
        if (float(page.mediabox.width), float(page.mediabox.height)) != (width, height):
            page.scale_to(width, height)
        writer.add_page(page)
    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()
