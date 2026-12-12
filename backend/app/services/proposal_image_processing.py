"""Lossless map derivatives, bounded print images and metadata-free thumbnails."""

import hashlib
import io
from dataclasses import dataclass
from pathlib import PureWindowsPath
from threading import BoundedSemaphore
from uuid import UUID

from PIL import Image

from app.schemas.proposal_media import (
    MediaBlob,
    MediaImage,
    ProposalMediaManifest,
    ProposalMediaUpload,
)
from app.services.estimate_photo_assets import MAX_UPLOAD_BYTES, decode_estimate_photo

MAX_PRINT_EDGE = 3200
MAX_THUMBNAIL_EDGE = 480
MIN_SOURCE_EDGE = 400
MIN_MAP_WIDTH = 1200
SOURCE_MIMES = {
    "JPEG": "image/jpeg",
    "PNG": "image/png",
    "WEBP": "image/webp",
    "AVIF": "image/avif",
    "HEIF": "image/heif",
    "HEIC": "image/heic",
}
_IMAGE_WORKER = BoundedSemaphore(1)


@dataclass(frozen=True)
class PreparedProposalMedia:
    manifest: ProposalMediaManifest
    blobs: dict[str, bytes]


def _image_variant(
    image: Image.Image, prefix: str, edge: int, *, lossless: bool
) -> tuple[MediaImage, bytes]:
    resized = image.copy()
    try:
        resized.thumbnail((edge, edge), Image.Resampling.LANCZOS)
        extension, mime = ("png", "image/png") if lossless else ("jpg", "image/jpeg")
        while True:
            output = io.BytesIO()
            if lossless:
                resized.save(output, format="PNG")
            else:
                resized.save(output, format="JPEG", quality=92, subsampling=0)
            content = output.getvalue()
            if len(content) <= MAX_UPLOAD_BYTES:
                break
            resized.thumbnail(
                (round(resized.width * 0.75), round(resized.height * 0.75)),
                Image.Resampling.LANCZOS,
            )
        digest = hashlib.sha256(content).hexdigest()
        variant = MediaImage(
            storageKey=f"{prefix}/{digest}.{extension}",
            sha256=digest,
            size=len(content),
            contentType=mime,
            width=resized.width,
            height=resized.height,
        )
        return variant, content
    finally:
        resized.close()


def prepare_proposal_image(
    content: bytes, upload: ProposalMediaUpload, media_id: UUID
) -> PreparedProposalMedia:
    # Run through asyncio.to_thread; keep large image decoding bounded across bulk uploads.
    with _IMAGE_WORKER:
        return _prepare(content, upload, media_id)


def _prepare(content: bytes, upload: ProposalMediaUpload, media_id: UUID) -> PreparedProposalMedia:
    image = decode_estimate_photo(content)
    try:
        with Image.open(io.BytesIO(content)) as original_image:
            original_mime = SOURCE_MIMES[original_image.format]
        prefix = f"proposals/{upload.documentId.hex}"
        digest = hashlib.sha256(content).hexdigest()
        original = MediaBlob(
            storageKey=f"{prefix}/originals/{digest}.bin",
            sha256=digest,
            size=len(content),
            contentType=original_mime,
        )
        lossless = upload.purpose == "map" or image.mode == "RGBA"
        print_image, print_bytes = _image_variant(
            image, prefix + "/print", MAX_PRINT_EDGE, lossless=lossless
        )
        thumbnail, thumbnail_bytes = _image_variant(
            image, prefix + "/thumbnails", MAX_THUMBNAIL_EDGE, lossless=lossless
        )
        warnings = (
            ["low_resolution"]
            if min(image.size) < MIN_SOURCE_EDGE
            or (upload.purpose == "map" and image.width < MIN_MAP_WIDTH)
            else []
        )
        manifest = ProposalMediaManifest(
            id=media_id,
            documentId=upload.documentId,
            origin=upload.origin,
            purpose=upload.purpose,
            filename=PureWindowsPath(upload.filename).name[:255],
            original=original,
            printImage=print_image,
            thumbnail=thumbnail,
            warnings=warnings,
        )
        return PreparedProposalMedia(
            manifest,
            {
                original.storageKey: content,
                print_image.storageKey: print_bytes,
                thumbnail.storageKey: thumbnail_bytes,
            },
        )
    finally:
        image.close()
