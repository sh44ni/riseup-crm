"""Deterministic semantic page planning; no model-generated layout or pricing."""

from collections.abc import Iterable
from hashlib import sha256

from app.schemas.proposal_document import ProposalDocument, ProposalPage

MAX_COMBINED_POLICIES = 2
THREE_PAYMENTS = 3


def page_id(key: str) -> str:
    return "auto-" + sha256(key.encode()).hexdigest()[:20]


def make_page(layout: str, key: str, **bindings) -> ProposalPage:
    from app.services.proposal_layouts import get_layout

    definition = get_layout(layout)
    return ProposalPage(
        id=page_id(key),
        category=definition.category,
        layout={"id": layout, "version": definition.version},
        showSummary=False,
        **bindings,
    )


def chunks(items: list, capacity: int) -> Iterable[list]:
    for start in range(0, len(items), capacity):
        yield items[start : start + capacity]


def gallery_pages(placements: list[str], key: str = "gallery") -> list[ProposalPage]:
    pages = []
    for group in chunks(placements, 8):
        density = next(count for count in (2, 4, 6, 8) if len(group) <= count)
        pages.append(
            make_page(
                f"gallery.{ {2: 'two', 4: 'four', 6: 'six', 8: 'eight'}[density] }",
                key + ":" + ":".join(group),
                placementIds=group,
            )
        )
    return pages


def _classify_placements(document: ProposalDocument) -> tuple[list[str], list[str], list[str]]:
    assets = {asset.id: asset for asset in document.assets}
    maps, photos, property_photos = [], [], []
    for placement in document.placements:
        asset = assets[placement.assetId]
        if asset.classificationConfirmed and asset.classification.lower() in {
            "map",
            "diagram",
            "site_plan",
            "property_map",
        }:
            maps.append(placement.id)
        else:
            photos.append(placement.id)
            if asset.origin == "property":
                property_photos.append(placement.id)
    return maps, photos, property_photos


def _commercial_pages(document: ProposalDocument) -> list[ProposalPage]:
    pages = []
    policies = [policy.id for policy in document.warranties]
    payments = [payment.id for payment in document.paymentSchedule.milestones]
    combined = bool(policies) and len(policies) <= MAX_COMBINED_POLICIES and len(payments) in {3, 4}
    if combined:
        pages.append(
            make_page(
                "terms.three" if len(payments) == THREE_PAYMENTS else "terms.four",
                "terms",
                warrantyIds=policies,
                paymentIds=payments,
            )
        )
    else:
        for group in chunks(policies, 2):
            pages.append(
                make_page("warranty.services", "warranty:" + ":".join(group), warrantyIds=group)
            )
        for group in chunks(payments, 8):
            pages.append(
                make_page("payments.extended", "payments:" + ":".join(group), paymentIds=group)
            )
    if document.financingNotes:
        if not pages:
            pages.append(make_page("appendix.text", "financing"))
        pages[-1].showFinancing = True
        pages[-1].financingNoteIds = [note.id for note in document.financingNotes]
        # Financing is rendered only by commercial/appendix pages.
        if pages[-1].category not in {"warranty", "payments", "appendix"}:
            pages[-1].showFinancing = False
            pages[-1].financingNoteIds = []
            pages.append(
                make_page(
                    "appendix.text",
                    "financing",
                    showFinancing=True,
                    financingNoteIds=[note.id for note in document.financingNotes],
                )
            )
    return pages


def _scope_pages(document, maps):
    pages = []
    services = [service.id for service in document.services]
    for group in chunks(services, 3):
        layout = {1: "scope.detailed", 2: "scope.two-column", 3: "scope.three-column"}[len(group)]
        assigned = {}
        for placement in document.placements:
            if placement.serviceId in group and placement.id not in maps:
                assigned.setdefault(placement.serviceId, placement.id)
        pages.append(
            make_page(
                layout,
                "scope:" + ":".join(group),
                serviceIds=group,
                serviceImagePlacementIds=assigned,
                placementIds=list(assigned.values()),
            )
        )
    return pages


def plan_pages(document: ProposalDocument) -> ProposalDocument:
    """Plan a fresh draft. Existing manual/locked pages require explicit recomposition."""
    if document.pages:
        message = "Retain existing pages through refinement, or explicitly clear them to recompose"
        raise ValueError(message)
    maps, photos, property_photos = _classify_placements(document)
    cover = make_page(
        "cover.options"
        if property_photos and len(document.offers) > 1
        else "cover.hero"
        if property_photos
        else "cover.branded",
        "cover",
        placementIds=property_photos[:1],
    )
    cover.showSummary = True
    pages = [cover]
    if document.findings:
        for group in chunks([item.id for item in document.findings], 6):
            pages.append(
                make_page("inspection.text", "findings:" + ":".join(group), findingIds=group)
            )
    pages.extend(_scope_pages(document, maps))
    for group in chunks([item.id for item in document.offers], 2):
        pages.append(make_page("pricing.offers", "offers:" + ":".join(group), offerIds=group))
    pages.extend(
        gallery_pages(
            [
                identifier
                for identifier in photos
                if identifier not in {photo for page in pages for photo in page.placementIds}
            ]
        )
    )
    for identifier in maps:
        pages.append(make_page("map.full", "map:" + identifier, placementIds=[identifier]))
    pages.extend(_commercial_pages(document))
    data = document.model_dump(mode="json")
    data["pages"] = [page.model_dump(mode="json") for page in pages]
    # Maps start uncropped; users can subsequently choose a crop in the inspector.
    for placement in data["placements"]:
        if placement["id"] in maps:
            placement.update(fit="contain", zoom=1, x=0.5, y=0.5)
    return ProposalDocument.model_validate(data)
