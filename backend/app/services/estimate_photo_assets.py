"""Decode and normalize estimate photographs before the HTML/PDF renderer sees them."""

import hashlib
import io
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
SUPPORTED_FORMATS = frozenset({"JPEG", "PNG", "WEBP", "AVIF", "HEIF", "HEIC"})


@dataclass(frozen=True)
class NormalizedPhoto:
    content: bytes
    extension: str
    content_type: str
    width: int
    height: int
    sha256: str


def decode_estimate_photo(content: bytes) -> Image.Image:
    """Return oriented pixels with metadata removed; callers choose their derivative format."""
    if not content or len(content) > MAX_UPLOAD_BYTES:
        message = "Upload an image of no more than 15 MB"
        raise ValueError(message)
    try:
        with Image.open(io.BytesIO(content)) as original:
            if original.format not in SUPPORTED_FORMATS:
                message = "Use a supported JPG, PNG, WebP or AVIF photograph"
                raise ValueError(message)
            if original.width * original.height > MAX_IMAGE_PIXELS:
                message = "Image dimensions exceed the 40-megapixel limit"
                raise ValueError(message)
            original.load()
            ImageOps.exif_transpose(original, in_place=True)
            transparent = original.mode in ("RGBA", "LA") or "transparency" in original.info
            image = original.convert("RGBA" if transparent else "RGB")
            image.info.clear()
            return image
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        message = "The image is corrupt or this image format cannot be decoded"
        raise ValueError(message) from exc


def normalize_estimate_photo(content: bytes) -> NormalizedPhoto:
    image = decode_estimate_photo(content)
    try:
        output = io.BytesIO()
        if image.mode == "RGBA":
            image.save(output, format="PNG")
            extension, mime = "png", "image/png"
        else:
            image.save(output, format="JPEG", quality=95, subsampling=0)
            extension, mime = "jpg", "image/jpeg"
        result = output.getvalue()
        return NormalizedPhoto(
            result,
            extension,
            mime,
            image.width,
            image.height,
            hashlib.sha256(result).hexdigest(),
        )
    finally:
        image.close()
