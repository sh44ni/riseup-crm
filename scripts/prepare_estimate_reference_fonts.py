"""Build English/Western glyph subsets from checksum-verified official OFL fonts."""

import hashlib
import io
from pathlib import Path
from urllib.request import urlopen

from fontTools import subset
from fontTools.ttLib import TTFont

DESTINATION = Path(__file__).resolve().parents[1] / "backend/static/fonts"
SOURCE = "https://raw.githubusercontent.com/google/fonts/main/ofl/"
FONT_SOURCES = [
    (
        "montserrat",
        "Montserrat",
        "0f7b311b2f3279e4eef9b2f968bcdbab6e28f4daeb1f049f4f278a902bcd82f7",
    ),
    (
        "montserrat",
        "Montserrat-Italic",
        "51607f316bc020e59f03cbf51543eecffbea501c0b31d73e5b82927c5cca442c",
    ),
    (
        "robotocondensed",
        "RobotoCondensed",
        "dace262afcee68a5276f200d8026c57221735c0118ab5fda8c2c0d3dc409a8d0",
    ),
]


def main() -> None:
    codepoints = (
        list(range(0x250)) + list(range(0x2000, 0x2070)) + list(range(0x20A0, 0x20D0))
    )
    for folder, family, checksum in FONT_SOURCES:
        with urlopen(
            SOURCE + f"{folder}/{family}%5Bwght%5D.ttf", timeout=60
        ) as response:
            original = response.read()
        if hashlib.sha256(original).hexdigest() != checksum:
            raise ValueError(
                "The upstream font changed; review it before replacing reference assets"
            )
        font = TTFont(io.BytesIO(original))
        selected = subset.Subsetter()
        selected.populate(unicodes=codepoints)
        selected.subset(font)
        if not set(
            map(ord, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789")
        ).issubset(font.getBestCmap()):
            raise ValueError("The reference font is missing English glyphs")
        font.flavor = "woff2"
        font.save(DESTINATION / f"reference-{family}-latin.woff2")
    for folder in {entry[0] for entry in FONT_SOURCES}:
        with urlopen(SOURCE + folder + "/OFL.txt", timeout=60) as response:
            (DESTINATION / f"reference-{folder}-OFL.txt").write_bytes(response.read())


if __name__ == "__main__":
    main()
