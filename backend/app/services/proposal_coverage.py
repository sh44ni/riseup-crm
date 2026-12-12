"""Audit rendered bindings so pagination cannot silently omit confirmed content."""

from collections import Counter

from app.schemas.proposal_document import ProposalDocument

SERVICE_BINDINGS = {
    "scope": "serviceScopeIds",
    "materials": "serviceMaterialIds",
    "inclusions": "serviceInclusionIds",
    "exclusions": "serviceExclusionIds",
}


def content_atoms(document: ProposalDocument, page) -> list[tuple[str, str, str]]:
    atoms = []
    if page.category in {"scope", "appendix"} and page.layout.id not in {
        "scope.alternatives",
        "scope.packages",
    }:
        for service in document.services:
            if service.id not in page.serviceIds:
                continue
            for field, binding in SERVICE_BINDINGS.items():
                chosen = getattr(page, binding).get(service.id)
                atoms.extend(
                    (field, service.id, item.id)
                    for item in getattr(service, field)
                    if chosen is None or item.id in chosen
                )
    atoms.extend(_warranty_atoms(document, page))
    atoms.extend(_offer_atoms(document, page))
    if page.category == "inspection" or (page.category == "appendix" and page.findingIds):
        atoms.extend(
            ("findings", "", item.id)
            for item in document.findings
            if not page.findingIds or item.id in page.findingIds
        )
    if page.category == "payments" or page.layout.id.startswith("terms."):
        atoms.extend(
            ("payments", "", item.id)
            for item in document.paymentSchedule.milestones
            if not page.paymentIds or item.id in page.paymentIds
        )
    if page.showFinancing and page.category in {"payments", "warranty", "appendix"}:
        atoms.extend(
            ("financing", "", item.id)
            for item in document.financingNotes
            if not page.financingNoteIds or item.id in page.financingNoteIds
        )
    return atoms


def _offer_atoms(document, page):
    if page.category != "pricing" and page.layout.id not in {
        "scope.alternatives",
        "scope.packages",
    }:
        return []
    atoms = []
    for offer in document.offers:
        if page.offerIds and offer.id not in page.offerIds:
            continue
        identifiers = offer.serviceIds + (
            document.selection.addonServiceIds if offer.id == document.selection.offerId else []
        )
        atoms.extend(
            ("offer_services", offer.id, identifier)
            for identifier in identifiers
            if offer.id not in page.offerServiceIds or identifier in page.offerServiceIds[offer.id]
        )
    return atoms


def _warranty_atoms(document, page):
    atoms = []
    if page.category in {"warranty", "appendix"}:
        for policy in document.warranties:
            if policy.id not in page.warrantyIds and (
                page.warrantyIds or page.category != "warranty"
            ):
                continue
            chosen = page.warrantyTermIds.get(policy.id)
            atoms.extend(
                ("terms", policy.id, term.id)
                for term in policy.terms
                if chosen is None or term.id in chosen
            )
    return atoms


def validate_content_coverage(document: ProposalDocument) -> list[dict]:
    expected = []
    for service in document.services:
        expected.extend(
            (field, service.id, item.id)
            for field in SERVICE_BINDINGS
            for item in getattr(service, field)
        )
    expected.extend(
        ("terms", policy.id, term.id) for policy in document.warranties for term in policy.terms
    )
    expected.extend(("findings", "", item.id) for item in document.findings)
    expected.extend(("payments", "", item.id) for item in document.paymentSchedule.milestones)
    expected.extend(("financing", "", item.id) for item in document.financingNotes)
    for offer in document.offers:
        expected.extend(("offer_services", offer.id, identifier) for identifier in offer.serviceIds)
        if offer.id == document.selection.offerId:
            expected.extend(
                ("offer_services", offer.id, identifier)
                for identifier in document.selection.addonServiceIds
            )
    counts = Counter(
        atom for page in document.pages if not page.hidden for atom in content_atoms(document, page)
    )
    issues = []
    for atom in expected:
        if counts[atom] != 1:
            issues.append(
                {
                    "code": "missing_content" if not counts[atom] else "duplicate_content",
                    "path": ".".join(part for part in atom if part),
                    "count": counts[atom],
                }
            )
    return issues + _presentation_coverage(document)


def _presentation_coverage(document):
    issues = []
    visible = [page for page in document.pages if not page.hidden]
    shown_offers = {
        identifier
        for page in visible
        if page.category == "pricing" or page.layout.id in {"scope.alternatives", "scope.packages"}
        for identifier in (page.offerIds or [offer.id for offer in document.offers])
    }
    for offer in document.offers:
        if offer.id not in shown_offers:
            issues.append({"code": "missing_offer", "path": f"offers.{offer.id}"})
    shown_images = {identifier for page in visible for identifier in page.placementIds}
    for placement in document.placements:
        if placement.id not in shown_images:
            issues.append({"code": "missing_placement", "path": f"placements.{placement.id}"})
    ranges = sorted(
        (page.summaryRange.start, page.summaryRange.end)
        if page.summaryRange
        else (0, len(document.summary))
        for page in visible
        if page.showSummary and page.category in {"cover", "appendix"}
    )
    end = 0
    for start, stop in ranges:
        if start != end:
            issues.append({"code": "summary_coverage", "path": "summary"})
            break
        end = stop
    if end != len(document.summary):
        issues.append({"code": "summary_coverage", "path": "summary"})
    return issues
