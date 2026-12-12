"""Lock dependency projections include the data a component renders indirectly."""

from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_finance import calculate_proposal


def _items(document, field, identifiers):
    return [
        item.model_dump(mode="json") for item in getattr(document, field) if item.id in identifiers
    ]


def _media(document, placement_ids):
    placements = [item for item in document.placements if item.id in placement_ids]
    return {
        "placements": [item.model_dump(mode="json") for item in placements],
        "assets": _items(document, "assets", {item.assetId for item in placements}),
    }


def _service_projection(document, identifier):
    service = next((item for item in document.services if item.id == identifier), None)
    if service is None:
        return None
    placements = {item.id for item in document.placements if item.serviceId == identifier}
    placements.update(
        page.serviceImagePlacementIds[identifier]
        for page in document.pages
        if identifier in page.serviceImagePlacementIds
    )
    selected = next(
        (item for item in document.offers if item.id == document.selection.offerId),
        document.offers[0] if len(document.offers) == 1 else None,
    )
    return {
        "service": service.model_dump(mode="json"),
        "warranties": _items(document, "warranties", service.warrantyIds),
        "offers": [
            {
                "id": item.id,
                "pricingBasis": item.pricingBasis,
                "packagePriceCents": item.packagePriceCents,
                "discount": item.discount.model_dump(mode="json") if item.discount else None,
                "taxBasisPoints": item.taxBasisPoints,
                "included": identifier in item.serviceIds,
                "optional": identifier in item.optionalServiceIds,
            }
            for item in document.offers
            if identifier in item.serviceIds + item.optionalServiceIds
        ],
        "selected": selected is not None and identifier in selected.serviceIds,
        "selectedAddon": identifier in document.selection.addonServiceIds,
        "package": selected.id
        if selected is not None
        and selected.pricingBasis == "package"
        and identifier in selected.serviceIds
        else None,
        **_media(document, placements),
    }


def _page_projection(document, page_id):
    page = next((item for item in document.pages if item.id == page_id), None)
    if page is None:
        return None
    projection = {
        "page": page.model_dump(mode="json"),
        "title": document.title,
        "brand": document.brand.model_dump(mode="json"),
        "company": document.company.model_dump(mode="json"),
        "customer": document.customer.model_dump(mode="json"),
        "property": document.property.model_dump(mode="json"),
        **_media(document, page.placementIds),
    }
    if page.showSummary:
        projection["summary"] = document.summary
    if page.category == "cover":
        projection.update(subtitle=document.subtitle, offerCount=len(document.offers))
    if page.category in {"scope", "appendix"}:
        projection["services"] = [
            _service_projection(document, identifier) for identifier in page.serviceIds
        ]
    is_offer = (
        page.category == "pricing"
        or page.layout.id in {"scope.alternatives", "scope.packages"}
        or bool(page.offerIds)
    )
    if page.category in {"payments", "warranty"} or is_offer:
        evaluation = calculate_proposal(document)
        projection.update(
            offers=[item.model_dump(mode="json") for item in evaluation.offers] if is_offer else [],
            total=evaluation.totalCents,
            payments=evaluation.paymentAmountsCents,
        )
        projection["paymentSchedule"] = document.paymentSchedule.model_dump(mode="json")
    if is_offer:
        projection["selection"] = document.selection.model_dump(mode="json")
        projection["offerDefinitions"] = _items(
            document, "offers", page.offerIds or [item.id for item in document.offers]
        )
        projection["servicePrices"] = [
            {
                key: value
                for key, value in item.model_dump(mode="json").items()
                if key
                in {
                    "id",
                    "title",
                    "pricingModel",
                    "quantity",
                    "unit",
                    "unitPriceCents",
                    "fixedPriceCents",
                    "discount",
                }
            }
            for item in document.services
        ]
    projection.update(_supporting_projection(document, page))
    return projection


def _supporting_projection(document, page):
    projection = {}
    if page.category == "warranty" or page.warrantyIds:
        projection["warranties"] = _items(
            document, "warranties", page.warrantyIds or [item.id for item in document.warranties]
        )
    if page.layout.id == "warranty.services":
        projection["applicability"] = [
            {"id": item.id, "title": item.title, "warranties": item.warrantyIds}
            for item in document.services
        ]
    if page.category == "inspection" or page.findingIds:
        projection["findings"] = _items(
            document, "findings", page.findingIds or [item.id for item in document.findings]
        )
    if page.showFinancing:
        projection["financing"] = _items(
            document,
            "financingNotes",
            page.financingNoteIds or [item.id for item in document.financingNotes],
        )
    return projection


def enforce_ai_locks(current: ProposalDocument, proposed: ProposalDocument) -> None:
    projections = [("services", _service_projection), ("pages", _page_projection)]
    for field, project in projections:
        for item in getattr(current, field):
            if item.locked and project(current, item.id) != project(proposed, item.id):
                message = "AI changes cannot alter a locked component or its dependencies"
                raise ValueError(message)
