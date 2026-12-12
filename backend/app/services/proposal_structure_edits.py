"""Requested structural edits preserve source text, media, stable identities and unrelated pages."""

from app.services.proposal_composition import make_page, page_id
from app.services.proposal_reference_updates import retire_replaced_warranties

SCOPE_LAYOUTS = {
    1: "scope.detailed",
    2: "scope.two-column",
    3: "scope.three-column",
    4: "scope.four-grid",
}
SERVICE_BINDINGS = (
    "serviceScopeIds",
    "serviceMaterialIds",
    "serviceInclusionIds",
    "serviceExclusionIds",
)
OFFER_LAYOUTS = {"scope.alternatives", "scope.packages"}


def _trim_service_page(page, identifiers):
    removed_images = {
        binding
        for identifier, binding in page.serviceImagePlacementIds.items()
        if identifier in identifiers
    }
    page.serviceIds = [
        identifier for identifier in page.serviceIds if identifier not in identifiers
    ]
    for field in SERVICE_BINDINGS:
        setattr(
            page,
            field,
            {
                identifier: value
                for identifier, value in getattr(page, field).items()
                if identifier not in identifiers
            },
        )
    page.serviceImagePlacementIds = {
        identifier: value
        for identifier, value in page.serviceImagePlacementIds.items()
        if identifier not in identifiers
    }
    if page.category == "scope":
        page.placementIds = [
            identifier for identifier in page.placementIds if identifier not in removed_images
        ]
    return bool(page.serviceIds)


def _clean_pages(document, removed_service_ids):
    offers = {offer.id: offer for offer in document.offers}
    pages = []
    for page in document.pages:
        was_bound = bool(page.offerIds)
        page.offerIds = [identifier for identifier in page.offerIds if identifier in offers]
        page.offerServiceIds = {
            identifier: [
                service_id for service_id in values if service_id not in removed_service_ids
            ]
            for identifier, values in page.offerServiceIds.items()
            if identifier in offers
        }
        scope_changed = bool(set(page.serviceIds) & removed_service_ids)
        _trim_service_page(page, removed_service_ids)
        if page.category == "pricing" or page.layout.id in OFFER_LAYOUTS:
            available = page.offerIds or list(offers)
            if not available or (was_bound and not page.offerIds):
                continue
            if page.layout.id == "scope.alternatives" and len(available) == 1:
                page.layout.id = "scope.packages"
        elif page.category == "scope":
            if not page.serviceIds:
                continue
            if scope_changed:
                page.layout.id = SCOPE_LAYOUTS.get(len(page.serviceIds), "scope.three-column")
        pages.append(page)
    document.pages = pages


def _remove_services(document, identifiers):
    previous_warranties = [
        identifier
        for service in document.services
        if service.id in identifiers
        for identifier in service.warrantyIds
    ]
    document.services = [service for service in document.services if service.id not in identifiers]
    offers = []
    for offer in document.offers:
        changed = bool(set(offer.serviceIds) & identifiers)
        offer.serviceIds = [
            identifier for identifier in offer.serviceIds if identifier not in identifiers
        ]
        offer.optionalServiceIds = [
            identifier for identifier in offer.optionalServiceIds if identifier not in identifiers
        ]
        if changed and offer.pricingBasis == "package":
            offer.packagePriceCents = None
        if offer.serviceIds:
            offers.append(offer)
    document.offers = offers
    _repair_selection(document)
    for placement in document.placements:
        if placement.serviceId in identifiers:
            placement.serviceId = None
    _clean_pages(document, identifiers)
    retire_replaced_warranties(document, previous_warranties)
    document.pendingReview = [
        item
        for item in document.pendingReview
        if not (item.target == "service" and item.targetId in identifiers)
    ]


def _repair_selection(document):
    offers = {offer.id: offer for offer in document.offers}
    if document.selection.offerId not in offers:
        document.selection.offerId, document.selection.addonServiceIds = None, []
    elif document.selection.offerId is not None:
        allowed = offers[document.selection.offerId].optionalServiceIds
        document.selection.addonServiceIds = [
            identifier for identifier in document.selection.addonServiceIds if identifier in allowed
        ]
    document.pendingReview = [
        item
        for item in document.pendingReview
        if not (item.target == "offer" and item.targetId not in offers)
    ]


def remove_service(document, service_id):
    if not any(service.id == service_id for service in document.services):
        message = "Choose an existing service"
        raise ValueError(message)
    _remove_services(document, {service_id})


def remove_offer(document, offer_id, remove_exclusive):
    offer = next((item for item in document.offers if item.id == offer_id), None)
    if offer is None:
        message = "Choose an existing offer"
        raise ValueError(message)
    document.offers = [item for item in document.offers if item.id != offer_id]
    remaining = {
        identifier
        for item in document.offers
        for identifier in item.serviceIds + item.optionalServiceIds
    }
    exclusive = (
        set(offer.serviceIds + offer.optionalServiceIds) - remaining if remove_exclusive else set()
    )
    _remove_services(document, exclusive)


def group_services(document, identifiers, title):
    selected = set(identifiers)
    if len(selected) != len(identifiers) or not selected.issubset(
        {item.id for item in document.services}
    ):
        message = "Choose distinct existing services to group"
        raise ValueError(message)
    affected = [
        page
        for page in document.pages
        if page.category in {"scope", "appendix"}
        and page.layout.id not in OFFER_LAYOUTS
        and selected.intersection(page.serviceIds)
    ]
    bindings = {}
    for page in affected:
        for identifier, placement in page.serviceImagePlacementIds.items():
            if identifier in selected:
                bindings.setdefault(identifier, placement)
    new_page = make_page(
        SCOPE_LAYOUTS[len(identifiers)],
        "group:" + ":".join(identifiers),
        title=title,
        serviceIds=identifiers,
    )
    if affected:
        new_page.id = affected[0].id
    _bind_group_images(document, new_page, bindings)
    _insert_group(document, new_page, {page.id for page in affected}, selected)


def _bind_group_images(document, new_page, bindings):
    used = set()
    placements = {item.id: item for item in document.placements}
    for identifier, binding in bindings.items():
        if binding in used:
            clone = placements[binding].model_copy(deep=True)
            clone.id, clone.serviceId = page_id(new_page.id + identifier + binding), identifier
            document.placements.append(clone)
            bindings[identifier] = clone.id
        used.add(bindings[identifier])
    new_page.serviceImagePlacementIds, new_page.placementIds = bindings, list(bindings.values())


def _remaining_group_page(page, selected, group_id):
    if _trim_service_page(page, selected):
        if page.id == group_id:
            page.id = page_id(page.id + ":remaining:" + ":".join(page.serviceIds))
        if page.category == "scope":
            page.layout.id = SCOPE_LAYOUTS[len(page.serviceIds)]
        return page
    if page.category == "appendix" and any(
        (page.showSummary, page.warrantyIds, page.findingIds, page.showFinancing)
    ):
        page.id = page_id(page.id + ":supporting")
        return page
    return None


def _insert_group(document, new_page, affected_ids, selected):
    pages, inserted = [], False
    for page in document.pages:
        if page.id not in affected_ids:
            pages.append(page)
            continue
        if not inserted:
            pages.append(new_page)
            inserted = True
        remaining = _remaining_group_page(page, selected, new_page.id)
        if remaining is not None:
            pages.append(remaining)
    if not inserted:
        pages.append(new_page)
    document.pages = pages
