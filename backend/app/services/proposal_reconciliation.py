"""Add newly introduced source content without regenerating manually edited pages."""

from collections import Counter

from app.schemas.proposal_document import ProposalDocument, TextRange
from app.services.proposal_composition import chunks, gallery_pages, make_page, plan_pages
from app.services.proposal_coverage import SERVICE_BINDINGS, content_atoms


def _missing_scope(document, counts):
    pages = []
    for service in document.services:
        missing = {
            binding: [
                item.id
                for item in getattr(service, field)
                if not counts[(field, service.id, item.id)]
            ]
            for field, binding in SERVICE_BINDINGS.items()
        }
        if any(missing.values()):
            pages.append(
                make_page(
                    "scope.expanded",
                    "new-content:"
                    + service.id
                    + ":"
                    + ":".join(identifier for values in missing.values() for identifier in values),
                    serviceIds=[service.id],
                    **{
                        binding: {service.id: identifiers}
                        for binding, identifiers in missing.items()
                    },
                )
            )
    return pages


def _missing_commercial(document, counts):
    pages = []
    for policy in document.warranties:
        missing = [term.id for term in policy.terms if not counts[("terms", policy.id, term.id)]]
        if missing:
            pages.append(
                make_page(
                    "warranty.only",
                    "new-policy:" + policy.id + ":" + ":".join(missing),
                    warrantyIds=[policy.id],
                    warrantyTermIds={policy.id: missing},
                )
            )
    missing = [
        item.id
        for item in document.paymentSchedule.milestones
        if not counts[("payments", "", item.id)]
    ]
    for group in chunks(missing, 8):
        pages.append(
            make_page("payments.extended", "new-payments:" + ":".join(group), paymentIds=group)
        )
    missing = [
        item.id for item in document.financingNotes if not counts[("financing", "", item.id)]
    ]
    if missing:
        pages.append(
            make_page(
                "appendix.text",
                "new-financing:" + ":".join(missing),
                showFinancing=True,
                financingNoteIds=missing,
            )
        )
    return pages


def _missing_offers(document, counts):
    pages = []
    for offer in document.offers:
        identifiers = offer.serviceIds + (
            document.selection.addonServiceIds if offer.id == document.selection.offerId else []
        )
        missing = [
            identifier
            for identifier in identifiers
            if not counts[("offer_services", offer.id, identifier)]
        ]
        if missing:
            pages.append(
                make_page(
                    "pricing.offers",
                    "new-offer:" + offer.id + ":" + ":".join(missing),
                    offerIds=[offer.id],
                    offerServiceIds={offer.id: missing},
                )
            )
    return pages


def _missing_summary(document):
    ranges = sorted(
        (page.summaryRange.start, page.summaryRange.end)
        if page.summaryRange
        else (0, len(document.summary))
        for page in document.pages
        if not page.hidden and page.showSummary and page.category in {"cover", "appendix"}
    )
    pages, cursor = [], 0
    for start, end in [*ranges, (len(document.summary), len(document.summary))]:
        if start > cursor:
            page = make_page(
                "appendix.text", f"new-summary:{cursor}:{start}", title="Project overview"
            )
            page.showSummary, page.summaryRange = True, TextRange(start=cursor, end=start)
            pages.append(page)
        cursor = max(cursor, end)
    return pages


def _reuse_empty_continuations(document, additions):
    remaining = []
    for addition in additions:
        candidates = [
            page
            for page in document.pages
            if page.category == "scope"
            and page.serviceIds == addition.serviceIds
            and not page.locked
            and not page.hidden
            and not page.overrideReason
            and page.id.startswith("auto-")
            and not page.placementIds
            and not content_atoms(document, page)
        ]
        if addition.category != "scope" or not candidates:
            remaining.append(addition)
            continue
        addition.id, addition.title = candidates[0].id, candidates[0].title
        retired = {page.id for page in candidates[1:]}
        document.pages = [
            addition if page.id == addition.id else page
            for page in document.pages
            if page.id not in retired
        ]
    return remaining


def reconcile_proposal_pages(document: ProposalDocument) -> ProposalDocument:
    if not document.pages:
        return plan_pages(document)
    result = document.model_copy(deep=True)
    result.pages = [
        page
        for page in result.pages
        if not (
            page.category == "scope"
            and page.id.startswith("auto-")
            and page.title.endswith(" · continued")
            and not page.locked
            and not page.hidden
            and not page.overrideReason
            and not page.placementIds
            and not page.serviceImagePlacementIds
            and not content_atoms(result, page)
        )
    ]
    counts = Counter(
        atom for page in result.pages if not page.hidden for atom in content_atoms(result, page)
    )
    additions = _missing_scope(result, counts) + _missing_offers(result, counts)
    additions = _reuse_empty_continuations(result, additions)
    findings = [item.id for item in result.findings if not counts[("findings", "", item.id)]]
    for group in chunks(findings, 6):
        additions.append(
            make_page("inspection.text", "new-findings:" + ":".join(group), findingIds=group)
        )
    shown = {
        identifier for page in result.pages if not page.hidden for identifier in page.placementIds
    }
    assets = {asset.id: asset for asset in result.assets}
    photos = []
    for placement in result.placements:
        if placement.id in shown:
            continue
        asset = assets[placement.assetId]
        if asset.classificationConfirmed and asset.classification in {
            "property_map",
            "map",
            "diagram",
            "site_plan",
        }:
            placement.fit, placement.zoom = "contain", 1
            additions.append(
                make_page("map.full", "new-map:" + placement.id, placementIds=[placement.id])
            )
        else:
            photos.append(placement.id)
    additions.extend(gallery_pages(photos, "new-images"))
    additions.extend(_missing_commercial(result, counts))
    additions.extend(_missing_summary(result))
    result.pages.extend(additions)
    return ProposalDocument.model_validate(result.model_dump(mode="json"))
