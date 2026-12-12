"""Private media manifests; originals and derivatives never change in place."""

from typing import Literal
from uuid import UUID

from pydantic import Field

from app.schemas.proposal_document import ProposalAsset, ProposalValue, ShortText, StableId


class MediaBlob(ProposalValue):
    storageKey: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_/-]*\.[A-Za-z0-9]+$")
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    size: int = Field(gt=0, le=15 * 1024 * 1024)
    contentType: Literal[
        "image/jpeg", "image/png", "image/webp", "image/avif", "image/heif", "image/heic"
    ]


class MediaImage(MediaBlob):
    width: int = Field(gt=0, le=40_000)
    height: int = Field(gt=0, le=40_000)


class ProposalMediaManifest(ProposalValue):
    id: UUID
    documentId: UUID
    origin: Literal["property", "manufacturer", "stock"]
    filename: str = Field(max_length=255)
    purpose: Literal["photo", "map"]
    original: MediaBlob
    printImage: MediaImage
    thumbnail: MediaImage
    warnings: list[Literal["low_resolution"]] = Field(default_factory=list)

    def asset(self) -> ProposalAsset:
        return ProposalAsset(
            id="media-" + self.id.hex,
            mediaId=self.id,
            storageKey=self.printImage.storageKey,
            sha256=self.printImage.sha256,
            width=self.printImage.width,
            height=self.printImage.height,
            origin=self.origin,
            classification="property_map" if self.purpose == "map" else "unclassified",
            classificationConfirmed=self.purpose == "map",
        )


class ProposalMediaUpload(ProposalValue):
    documentId: UUID
    token: UUID
    filename: str = Field(min_length=1, max_length=1024)
    origin: Literal["property", "manufacturer", "stock"] = "property"
    purpose: Literal["photo", "map"] = "photo"


class MediaAttachment(ProposalValue):
    placementId: StableId
    pageId: StableId | None = None
    serviceId: StableId | None = None
    caption: ShortText = ""


class PlacementAdjustment(ProposalValue):
    x: float | None = Field(default=None, ge=0, le=1)
    y: float | None = Field(default=None, ge=0, le=1)
    zoom: float | None = Field(default=None, ge=1, le=8)
    fit: str | None = Field(default=None, pattern=r"^(cover|contain)$")
    caption: ShortText | None = None
