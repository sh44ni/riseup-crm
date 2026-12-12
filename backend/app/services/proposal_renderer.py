"""One canonical HTML representation for composed-document preview and PDF rendering."""

import base64
import hashlib
import io

from PIL import Image

from app.schemas.proposal_document import ProposalAsset, ProposalDocument, ProposalPage
from app.services.proposal_brand import STATIC_ROOT
from app.services.proposal_design import DESIGN_ENV, design_assets
from app.services.proposal_finance import calculate_proposal, service_prices
from app.services.proposal_layouts import LayoutDefinition, get_layout
from app.services.proposal_media_context import authorized_images


def _check_layout(document: ProposalDocument, page: ProposalPage, images: dict) -> LayoutDefinition:
    layout = get_layout(page.layout.id, page.layout.version)
    if layout.category != page.category:
        message = "Page category does not match the selected layout"
        raise ValueError(message)
    rules = (
        ("Service count", len(page.serviceIds), layout.min_services, layout.max_services),
        ("Photograph count", len(page.placementIds), layout.min_photos, layout.max_photos),
        (
            "Offer count",
            len(page.offerIds) or len(document.offers),
            layout.min_offers,
            layout.max_offers,
        ),
        (
            "Warranty count",
            len(_page_warranties(document, page)),
            layout.min_warranties,
            layout.max_warranties,
        ),
        (
            "Payment count",
            len(page.paymentIds)
            or (
                len(document.paymentSchedule.milestones)
                if page.category in {"payments", "warranty"}
                else 0
            ),
            layout.min_payments,
            layout.max_payments,
        ),
        (
            "Finding count",
            len(page.findingIds)
            or (len(document.findings) if page.category == "inspection" else 0),
            0,
            layout.max_findings,
        ),
    )
    for label, count, minimum, maximum in rules:
        if not minimum <= count <= maximum:
            message = f"{label} is incompatible with the selected layout"
            raise ValueError(message)
    if page.category in {"cover", "map"} and any(
        images[identifier]["origin"] != "property" for identifier in page.placementIds
    ):
        message = "Choose actual property photographs for this property layout"
        raise ValueError(message)
    if page.category == "scope" and set(page.placementIds) != set(
        page.serviceImagePlacementIds.values()
    ):
        message = "Assign every scope-page photograph to an explicit service"
        raise ValueError(message)
    if page.category == "map" and page.annotationIds:
        message = "Map layouts display uploaded map images; use markings supplied in that image"
        raise ValueError(message)
    return layout


MAX_RENDER_ASSET_BYTES = 64 * 1024 * 1024
MAX_SINGLE_ASSET_BYTES = 15 * 1024 * 1024
MEDIA_TYPES = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp", "AVIF": "image/avif"}


def _asset_data(asset: ProposalAsset) -> tuple[str, int]:
    images = authorized_images()
    if images is not None:
        if asset.storageKey not in images:
            message = "This image was not authorized for the proposal render"
            raise ValueError(message)
        content = images[asset.storageKey]
    else:
        content = _fixture_asset_bytes(asset)
    if len(content) > MAX_SINGLE_ASSET_BYTES:
        message = "Image exceeds the rendering size limit"
        raise ValueError(message)
    return _validated_asset_data(asset, content)


def _fixture_asset_bytes(asset: ProposalAsset) -> bytes:
    """Local deterministic fixtures; customer routes always resolve private media first."""
    path = (STATIC_ROOT / asset.storageKey).resolve()
    if (
        not path.is_relative_to(STATIC_ROOT.resolve())
        or path.stat().st_size > MAX_SINGLE_ASSET_BYTES
    ):
        message = "Asset is outside the media store or exceeds the rendering size limit"
        raise ValueError(message)
    return path.read_bytes()


def _validated_asset_data(asset: ProposalAsset, content: bytes) -> tuple[str, int]:
    if hashlib.sha256(content).hexdigest() != asset.sha256:
        message = "Project photograph changed from the saved document revision"
        raise ValueError(message)
    with Image.open(io.BytesIO(content)) as image:
        if image.format not in MEDIA_TYPES or image.size != (asset.width, asset.height):
            message = "Project image format or dimensions do not match its saved metadata"
            raise ValueError(message)
        mime = MEDIA_TYPES[image.format]
    return f"data:{mime};base64,{base64.b64encode(content).decode()}", len(content)


def _page_view(
    document: ProposalDocument,
    page: ProposalPage,
    images: dict,
    number: int,
    projection: dict,
) -> dict:
    layout = _check_layout(document, page, images)
    labels, offer_services = projection["labels"], projection["offer_services"]
    services = []
    service_map = {service.id: service for service in document.services}
    for service_id in page.serviceIds:
        service = service_map[service_id]
        view = service.model_dump(mode="json")
        view["subtitle"] = labels[service.id]
        for binding, field in (
            ("serviceScopeIds", "scope"),
            ("serviceMaterialIds", "materials"),
            ("serviceInclusionIds", "inclusions"),
            ("serviceExclusionIds", "exclusions"),
        ):
            item_ids = getattr(page, binding).get(service.id)
            if item_ids is not None:
                view[field] = [
                    item.model_dump(mode="json")
                    for item in getattr(service, field)
                    if item.id in item_ids
                ]
        services.append(view)
    return {
        "page": page,
        "number": number,
        "template": f"pages/{layout.category}.html.j2",
        "images": [images[identifier] for identifier in page.placementIds],
        "services": services,
        "policyRows": max(
            [max(1, len(service_map[identifier].warrantyIds)) for identifier in page.serviceIds],
            default=1,
        ),
        "offers": [
            offer for offer in document.offers if not page.offerIds or offer.id in page.offerIds
        ],
        "offerServices": {
            offer.id: [
                service
                for service in offer_services[offer.id]
                if offer.id not in page.offerServiceIds
                or service.id in page.offerServiceIds[offer.id]
            ]
            for offer in document.offers
        },
        "serviceImages": {
            service_id: images[placement_id]
            for service_id, placement_id in page.serviceImagePlacementIds.items()
        },
        "warranties": _page_warranties(document, page),
        "findings": [
            finding
            for finding in document.findings
            if finding.id in page.findingIds
            or (not page.findingIds and page.category == "inspection")
        ],
        "payments": [
            payment
            for payment in document.paymentSchedule.milestones
            if payment.id in page.paymentIds
            or (not page.paymentIds and page.category in {"payments", "warranty"})
        ],
        "financing": [
            note
            for note in document.financingNotes
            if page.showFinancing
            and (not page.financingNoteIds or note.id in page.financingNoteIds)
        ],
        "annotations": [item for item in document.annotations if item.id in page.annotationIds],
        "summary": document.summary[page.summaryRange.start : page.summaryRange.end]
        if page.summaryRange
        else document.summary,
        "map": _map_view(document, page, images) if page.category == "map" else None,
    }


def _page_warranties(document: ProposalDocument, page: ProposalPage) -> list[dict]:
    result = []
    for policy in document.warranties:
        if policy.id not in page.warrantyIds and (page.warrantyIds or page.category != "warranty"):
            continue
        view = policy.model_dump(mode="json")
        if policy.id in page.warrantyTermIds:
            view["terms"] = [
                term.model_dump(mode="json")
                for term in policy.terms
                if term.id in page.warrantyTermIds[policy.id]
            ]
        result.append(view)
    return result


def render_composed_proposal(document: ProposalDocument, page_id: str | None = None) -> str:
    document = ProposalDocument.model_validate(document.model_dump(mode="json"))
    numbered = [
        (index + 1, page)
        for index, page in enumerate(page for page in document.pages if not page.hidden)
        if page_id is None or page.id == page_id
    ]
    pages = [page for _, page in numbered]
    if not pages:
        message = "Choose a visible composed proposal page"
        raise ValueError(message)
    assets = {asset.id: asset for asset in document.assets}
    needed = {identifier for page in pages for identifier in page.placementIds}
    placements = {
        placement.id: placement for placement in document.placements if placement.id in needed
    }
    data_uris, total_bytes = {}, 0
    for asset_id in {placement.assetId for placement in placements.values()}:
        data_uris[asset_id], size = _asset_data(assets[asset_id])
        total_bytes += size
        if total_bytes > MAX_RENDER_ASSET_BYTES:
            message = "Use optimized print derivatives for this document's photographs"
            raise ValueError(message)
    images = {
        identifier: {
            **placement.model_dump(mode="json"),
            "caption": _image_caption(placement.caption, assets[placement.assetId].origin),
            "src": data_uris[placement.assetId],
            "origin": assets[placement.assetId].origin,
            "width": assets[placement.assetId].width,
            "height": assets[placement.assetId].height,
        }
        for identifier, placement in placements.items()
    }
    policies = {policy.id: policy for policy in document.warranties}
    prices = service_prices(document)
    evaluation = calculate_proposal(document)
    labels = _service_labels(document, evaluation.selectedOfferId)
    offer_services = _offer_services(document, evaluation.selectedOfferId)
    return DESIGN_ENV.get_template("document.html.j2").render(
        document=document,
        assets=design_assets(document.brand),
        brand_colors=document.brand.colors,
        views=[
            _page_view(
                document, page, images, number, {"labels": labels, "offer_services": offer_services}
            )
            for number, page in numbered
        ],
        prices=prices,
        original_prices={
            service.id: service.fixedPriceCents
            for service in document.services
            if service.discount is not None and service.pricingModel == "fixed"
        },
        service_policies={
            service.id: [policies[identifier] for identifier in service.warrantyIds]
            for service in document.services
        },
        evaluation=evaluation,
        offer_totals={offer.offerId: offer.totalCents for offer in evaluation.offers},
        offer_breakdowns={offer.offerId: offer.model_dump() for offer in evaluation.offers},
        package_service_ids={
            identifier: (
                "Included in selected package"
                if offer.id == evaluation.selectedOfferId
                else "Included in package option"
            )
            for offer in document.offers
            if offer.pricingBasis == "package"
            for identifier in offer.serviceIds
        },
    )


def _image_caption(caption: str, origin: str) -> str:
    label = {"manufacturer": "Manufacturer reference", "stock": "Illustrative reference"}.get(
        origin
    )
    return f"{label} · {caption}" if label and caption else label or caption


def _offer_services(document, selected_id):
    return {
        offer.id: [
            service
            for service in document.services
            if service.id in offer.serviceIds
            or (offer.id == selected_id and service.id in document.selection.addonServiceIds)
        ]
        for offer in document.offers
    }


def _map_view(document: ProposalDocument, page: ProposalPage, images: dict) -> dict:
    """Maps are uploaded images; existing labels and markings remain part of the original."""
    image = images[page.placementIds[0]]
    return {"image": image, "height": 620 if page.layout.id == "map.full" else 420}


def _service_labels(document: ProposalDocument, selected_id: str | None) -> dict[str, str]:
    selected = next((offer for offer in document.offers if offer.id == selected_id), None)
    included = set(selected.serviceIds) if selected else set()
    addons = set(document.selection.addonServiceIds)
    optional = {identifier for offer in document.offers for identifier in offer.optionalServiceIds}
    labels = {}
    for service in document.services:
        if service.id in addons:
            labels[service.id] = "SELECTED UPGRADE"
        elif service.id in included:
            labels[service.id] = "INCLUDED PROJECT SCOPE"
        elif service.id in optional:
            labels[service.id] = "OPTIONAL UPGRADE"
        else:
            labels[service.id] = "ALTERNATIVE PROJECT SCOPE"
    return labels
