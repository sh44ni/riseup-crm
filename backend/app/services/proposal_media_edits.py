"""Non-destructive placement commands over authenticated media manifests."""

from uuid import uuid4

from app.schemas.proposal_document import (
    ImagePlacement,
    ProposalDocument,
)
from app.schemas.proposal_media import MediaAttachment, PlacementAdjustment, ProposalMediaManifest
from app.services.proposal_composition import gallery_pages, make_page
from app.services.proposal_layouts import get_layout

MAX_COVER_PHOTOS = 3
MAX_MAP_PHOTOS = 5
MAX_AUTO_GALLERY_PHOTOS = 8


def _guard(
    document: ProposalDocument, placement_id: str | None = None, service_id: str | None = None
):
    placement = next((item for item in document.placements if item.id == placement_id), None)
    service_ids = {service_id}
    if placement is not None:
        service_ids.add(placement.serviceId)
    service_ids.update(
        identifier
        for page in document.pages
        for identifier, binding in page.serviceImagePlacementIds.items()
        if binding == placement_id
    )
    if any(page.locked and placement_id in page.placementIds for page in document.pages):
        message = "Unlock the page before changing its image placement"
        raise ValueError(message)
    if any(service.id in service_ids and service.locked for service in document.services):
        message = "Unlock the service before changing its assigned image"
        raise ValueError(message)


def _asset(document: ProposalDocument, manifest: ProposalMediaManifest):
    if manifest.documentId != document.id:
        message = "Image belongs to a different proposal"
        raise ValueError(message)
    asset = manifest.asset()
    existing = next((item for item in document.assets if item.id == asset.id), None)
    if existing is not None:
        if (existing.storageKey, existing.sha256, existing.origin) != (
            asset.storageKey,
            asset.sha256,
            asset.origin,
        ):
            message = "Existing media binding differs from its immutable manifest"
            raise ValueError(message)
        return existing
    document.assets.append(asset)
    return asset


def _attach_to_page(document, page, placement):
    if page.locked:
        message = "Unlock the page before assigning an image"
        raise ValueError(message)
    asset = next(item for item in document.assets if item.id == placement.assetId)
    if page.category in {"map", "cover"} and asset.origin != "property":
        message = "Property layouts require an actual property image"
        raise ValueError(message)
    if page.category == "scope":
        if placement.serviceId not in page.serviceIds or page.layout.id in {
            "scope.alternatives",
            "scope.packages",
        }:
            message = "Choose a service on this scope page for the image"
            raise ValueError(message)
        if placement.serviceId in page.serviceImagePlacementIds:
            message = "This service already has an image; use the replace command"
            raise ValueError(message)
        page.serviceImagePlacementIds[placement.serviceId] = placement.id
    _expand_automatic_frame(page, placement.id)
    layout = get_layout(page.layout.id, page.layout.version)
    if len(page.placementIds) >= layout.max_photos:
        if page.category == "gallery":
            index = document.pages.index(page)
            document.pages[index + 1 : index + 1] = gallery_pages(
                [placement.id], page.id + ":continued"
            )
            return
        message = "This layout has no free image slot; use replace or another page"
        raise ValueError(message)
    page.placementIds.append(placement.id)
    if page.category == "map":
        placement.fit, placement.zoom = "contain", 1


def _expand_automatic_frame(page, placement_id):
    if page.overrideReason:
        return
    count = len(page.placementIds) + 1
    layout = get_layout(page.layout.id, page.layout.version)
    if count <= layout.max_photos:
        return
    replacement = None
    if page.category == "cover" and count <= MAX_COVER_PHOTOS:
        replacement = {1: "cover.hero", 2: "cover.problem", 3: "cover.collage"}[count]
    elif page.category == "map" and count <= MAX_MAP_PHOTOS:
        replacement = "map.evidence"
    elif page.category == "gallery" and count <= MAX_AUTO_GALLERY_PHOTOS:
        page.layout = gallery_pages(page.placementIds + [placement_id])[0].layout
    if replacement:
        page.layout = make_page(replacement, page.id).layout


def _auto_gallery_target(document):
    return next(
        (
            page
            for page in document.pages
            if page.category == "gallery"
            and page.id.startswith("auto-")
            and not page.hidden
            and not page.locked
            and not page.overrideReason
            and not page.title
            and len(page.placementIds) < MAX_AUTO_GALLERY_PHOTOS
        ),
        None,
    )


def attach_media(
    document: ProposalDocument, manifest: ProposalMediaManifest, command: MediaAttachment
) -> ProposalDocument:
    result = document.model_copy(deep=True)
    _guard(result, service_id=command.serviceId)
    if any(item.id == command.placementId for item in result.placements):
        message = "Placement ID already exists"
        raise ValueError(message)
    asset = _asset(result, manifest)
    placement = ImagePlacement(
        id=command.placementId,
        assetId=asset.id,
        caption=command.caption,
        serviceId=command.serviceId,
        fit="contain" if manifest.purpose == "map" else "cover",
    )
    result.placements.append(placement)
    if command.pageId is not None:
        page = next((page for page in result.pages if page.id == command.pageId), None)
        if page is None:
            message = "Choose an existing page"
            raise ValueError(message)
        _attach_to_page(result, page, placement)
    elif result.pages:
        _place_automatically(result, placement, manifest.purpose == "map")
    return ProposalDocument.model_validate(result.model_dump(mode="json"))


def adjust_placement(
    document: ProposalDocument, placement_id: str, adjustment: PlacementAdjustment
) -> ProposalDocument:
    _guard(document, placement_id)
    data = document.model_dump(mode="json")
    placement = next((item for item in data["placements"] if item["id"] == placement_id), None)
    if placement is None:
        message = "Choose an existing image placement"
        raise ValueError(message)
    placement.update(adjustment.model_dump(exclude_none=True))
    return ProposalDocument.model_validate(data)


def replace_placement(
    document: ProposalDocument, placement_id: str, manifest: ProposalMediaManifest
) -> ProposalDocument:
    _guard(document, placement_id)
    result = document.model_copy(deep=True)
    placement = next((item for item in result.placements if item.id == placement_id), None)
    if placement is None:
        message = "Choose an existing image placement"
        raise ValueError(message)
    affected = [page for page in result.pages if placement_id in page.placementIds]
    if (
        any(page.category in {"cover", "map"} for page in affected)
        and manifest.origin != "property"
    ):
        message = "Property layouts require an actual property image"
        raise ValueError(message)
    old_asset = placement.assetId
    placement.assetId = _asset(result, manifest).id
    placement.x, placement.y, placement.zoom = 0.5, 0.5, 1
    placement.fit = (
        "contain"
        if manifest.purpose == "map" or any(page.category == "map" for page in affected)
        else "cover"
    )
    referenced = {item.assetId for item in [*result.placements, *result.annotations]}
    result.assets = [
        asset for asset in result.assets if asset.id != old_asset or asset.id in referenced
    ]
    return ProposalDocument.model_validate(result.model_dump(mode="json"))


def _repair_empty_slot(page):
    count = len(page.placementIds)
    layout = get_layout(page.layout.id, page.layout.version)
    if count >= layout.min_photos:
        return True
    if page.category == "cover":
        page.layout.id = {0: "cover.branded", 1: "cover.hero", 2: "cover.problem"}.get(
            count, "cover.collage"
        )
    elif page.category == "map" and count == 1:
        page.layout.id = "map.full"
    elif page.category == "inspection":
        page.layout.id = "inspection.text"
    else:
        return False
    return True


def _detach(document, placement_id, keep_page_id=None):
    pages = []
    for page in document.pages:
        if placement_id not in page.placementIds or page.id == keep_page_id:
            pages.append(page)
            continue
        removed_map = page.category == "map" and page.placementIds[0] == placement_id
        page.placementIds.remove(placement_id)
        if removed_map and page.placementIds:
            page.category = "gallery"
            page.layout = gallery_pages(page.placementIds)[0].layout
        page.serviceImagePlacementIds = {
            identifier: binding
            for identifier, binding in page.serviceImagePlacementIds.items()
            if binding != placement_id
        }
        if _repair_empty_slot(page):
            pages.append(page)
    document.pages = pages


def move_placement(
    document: ProposalDocument, placement_id: str, page_id: str, service_id: str | None = None
) -> ProposalDocument:
    _guard(document, placement_id, service_id)
    result = document.model_copy(deep=True)
    target = next((page for page in result.pages if page.id == page_id), None)
    placement = next((item for item in result.placements if item.id == placement_id), None)
    if target is None or placement is None:
        message = "Choose an existing page and image placement"
        raise ValueError(message)
    if target.locked:
        message = "Unlock the page before assigning an image"
        raise ValueError(message)
    _detach(result, placement_id, page_id)
    if service_id is not None:
        placement.serviceId = service_id
    if target.category == "scope" and placement_id in target.placementIds:
        target.placementIds.remove(placement_id)
        target.serviceImagePlacementIds = {
            identifier: binding
            for identifier, binding in target.serviceImagePlacementIds.items()
            if binding != placement_id
        }
    if placement_id not in target.placementIds:
        _attach_to_page(result, target, placement)
    return ProposalDocument.model_validate(result.model_dump(mode="json"))


def remove_placement(document: ProposalDocument, placement_id: str) -> ProposalDocument:
    _guard(document, placement_id)
    result = document.model_copy(deep=True)
    if not any(item.id == placement_id for item in result.placements):
        message = "Choose an existing image placement"
        raise ValueError(message)
    _detach(result, placement_id)
    result.placements = [item for item in result.placements if item.id != placement_id]
    referenced = {item.assetId for item in [*result.placements, *result.annotations]}
    result.assets = [asset for asset in result.assets if asset.id in referenced]
    return ProposalDocument.model_validate(result.model_dump(mode="json"))


def _place_automatically(result, placement, is_map):
    gallery = _auto_gallery_target(result) if not is_map else None
    if gallery is not None:
        _attach_to_page(result, gallery, placement)
        return
    page = (
        make_page("map.full", "media:" + placement.id, placementIds=[placement.id])
        if is_map
        else gallery_pages([placement.id], "media")[0]
    )
    index = next(
        (
            index
            for index, item in enumerate(result.pages)
            if item.category in {"warranty", "payments"}
        ),
        len(result.pages),
    )
    result.pages.insert(index, page)


def duplicate_placement(document: ProposalDocument, placement_id: str) -> ProposalDocument:
    result = document.model_copy(deep=True)
    original = next((item for item in result.placements if item.id == placement_id), None)
    if original is None:
        message = "Choose an existing image placement"
        raise ValueError(message)
    asset = next(item for item in result.assets if item.id == original.assetId)
    is_map = asset.origin == "property" and (
        asset.classification in {"map", "property_map", "diagram", "site_plan"}
        or any(
            page.category == "map" and page.placementIds[0] == placement_id for page in result.pages
        )
    )
    placement = original.model_copy(deep=True)
    placement.id, placement.serviceId = "copy-" + uuid4().hex, None
    placement.x, placement.y, placement.zoom = 0.5, 0.5, 1
    placement.fit = "contain" if is_map else "cover"
    result.placements.append(placement)
    if result.pages:
        _place_automatically(result, placement, is_map)
    return ProposalDocument.model_validate(result.model_dump(mode="json"))
