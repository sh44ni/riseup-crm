# ruff: noqa: E402
# Standalone QA entry: configure backend imports before loading application modules.
"""Inspect private-media derivatives, independent crops and uploaded map rendering."""

import asyncio
import base64
import sys
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from proposal_review_tools import require, verify_pdf, write_report
from review_proposal_composition import pdf_contact_sheet
from review_proposal_design import reference_fixture_photo

DEFAULT_IMAGE_CENTER = 0.5

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.schemas.proposal_document import ImagePlacement, ProposalDocument
from app.schemas.proposal_media import ProposalMediaUpload
from app.services.proposal_brand import load_riseup_brand
from app.services.proposal_composition import make_page
from app.services.proposal_image_processing import prepare_proposal_image
from app.services.proposal_media_context import proposal_image_context
from app.services.proposal_media_edits import (
    PlacementAdjustment,
    adjust_placement,
    replace_placement,
)
from app.services.proposal_media_store import LocalProposalBlobStore
from app.services.proposal_render_check import measure_document, proposal_browser
from app.services.proposal_renderer import render_composed_proposal


async def main():
    output = ROOT / "qa/proposal-studio/phase-05"
    output.mkdir(parents=True, exist_ok=True)
    store = LocalProposalBlobStore(output / "private-fixtures")
    document = ProposalDocument(
        id=uuid5(NAMESPACE_URL, "riseup-media-review"),
        brand=load_riseup_brand(),
        title="Project image review",
        company={"name": "RiseUp Roofing & Construction Inc."},
        customer={"name": "Synthetic review customer"},
        property={"address": "Example property"},
    )
    manifests, images = [], {}
    for slot, purpose in [
        ("diagram", "map"),
        ("condition-1", "photo"),
        ("condition-2", "photo"),
    ]:
        content = base64.b64decode(reference_fixture_photo(slot).split(",", 1)[1])
        upload = ProposalMediaUpload(
            documentId=document.id,
            token=uuid5(document.id, slot),
            filename=slot + ".jpg",
            purpose=purpose,
        )
        prepared = prepare_proposal_image(
            content, upload, uuid5(document.id, "media:" + slot)
        )
        for variant in (
            prepared.manifest.original,
            prepared.manifest.printImage,
            prepared.manifest.thumbnail,
        ):
            await store.put(
                variant.storageKey,
                prepared.blobs[variant.storageKey],
                variant.contentType,
            )
        # Resolve persisted files through a fresh storage instance.
        restarted = LocalProposalBlobStore(output / "private-fixtures")
        images[prepared.manifest.printImage.storageKey] = await restarted.read(
            prepared.manifest.printImage.storageKey
        )
        require(
            await restarted.read(prepared.manifest.original.storageKey) == content,
            "Original changed",
        )
        manifests.append(prepared.manifest)
    document.assets = [manifest.asset() for manifest in manifests]
    document.placements = [
        ImagePlacement(
            id="map",
            assetId=document.assets[0].id,
            fit="contain",
            caption="Uploaded property map",
        ),
        ImagePlacement(
            id="original",
            assetId=document.assets[1].id,
            caption="Documented project condition",
        ),
        ImagePlacement(
            id="crop",
            assetId=document.assets[1].id,
            caption="Close view of the same supplied image",
        ),
        ImagePlacement(
            id="replacement",
            assetId=document.assets[1].id,
            zoom=2,
            x=0.2,
            caption="Replacement project image",
        ),
    ]
    document.pages = [
        make_page("map.full", "map", placementIds=["map"]),
        make_page(
            "gallery.two",
            "crop",
            placementIds=["original", "crop"],
            title="Project condition documentation",
        ),
        make_page(
            "gallery.two",
            "replacement",
            placementIds=["replacement"],
            title="Additional condition documentation",
        ),
    ]
    document = adjust_placement(
        document, "crop", PlacementAdjustment(x=0.8, y=0.25, zoom=1.6)
    )
    document = replace_placement(document, "replacement", manifests[2])
    require(
        document.placements[-1].zoom == 1
        and document.placements[-1].x == DEFAULT_IMAGE_CENTER,
        "Replacement crop did not reset",
    )
    with proposal_image_context(images):
        html = render_composed_proposal(document)
        async with proposal_browser() as browser:
            measurements = await measure_document(browser, document)
            require(
                not any(item["problems"] for item in measurements),
                "Image review overflow",
            )
            await browser.pdf(
                path=str(output / "document.pdf"),
                prefer_css_page_size=True,
                print_background=True,
            )
    (output / "document.html").write_text(html, encoding="utf-8")
    (output / "document.json").write_text(
        document.model_dump_json(indent=2), encoding="utf-8"
    )
    verify_pdf(output / "document.pdf", 3)
    pdf_contact_sheet(output / "document.pdf", output)
    write_report(
        output / "measurements.json",
        {
            "pages": measurements,
            "media": [manifest.model_dump(mode="json") for manifest in manifests],
        },
    )


if __name__ == "__main__":
    asyncio.run(main())
