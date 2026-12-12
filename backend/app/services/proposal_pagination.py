"""Measured fallback and continuation. Content remains referenced in the source document."""

from dataclasses import dataclass, field

from app.schemas.proposal_document import ProposalDocument, ProposalPage, TextRange
from app.services.proposal_composition import gallery_pages, make_page, page_id, plan_pages
from app.services.proposal_coverage import (
    SERVICE_BINDINGS,
    content_atoms,
    validate_content_coverage,
)
from app.services.proposal_render_check import measure_document, proposal_browser

MAX_BALANCED_SERVICES = 2
MAX_TAIL_ATOMS = 3


class CompositionError(ValueError):
    def __init__(self, message: str, page_id: str, problems: list[str]):
        super().__init__(message)
        self.page_id = page_id
        self.problems = problems


@dataclass
class CompositionResult:
    document: ProposalDocument
    measurements: list[dict]
    changes: list[dict] = field(default_factory=list)
    coverage: list[dict] = field(default_factory=list)


def _replace(
    document: ProposalDocument, source: ProposalPage, pages: list[ProposalPage]
) -> ProposalDocument:
    data = document.model_dump(mode="json")
    pages = _merge_displaced_images(document, source, pages, data)
    index = next(index for index, page in enumerate(document.pages) if page.id == source.id)
    data["pages"][index : index + 1] = [page.model_dump(mode="json") for page in pages]
    return ProposalDocument.model_validate(data)


def _merge_displaced_images(document, source, pages, data):
    """Keep evicted service photos with the existing automatic evidence gallery."""
    if source.category == "gallery":
        return pages
    added = [page for page in pages if page.category == "gallery"]
    identifiers = list(
        dict.fromkeys(identifier for page in added for identifier in page.placementIds)
    )
    if not identifiers:
        return pages
    for target in document.pages:
        if (
            target.category != "gallery"
            or target.locked
            or target.hidden
            or target.title
            or target.overrideReason
            or not target.id.startswith("auto-")
        ):
            continue
        room = 8 - len(target.placementIds)
        group, identifiers = identifiers[:room], identifiers[room:]
        if group:
            merged = gallery_pages(list(dict.fromkeys(target.placementIds + group)))[0]
            merged.id = target.id
            index = next(
                index for index, page in enumerate(data["pages"]) if page["id"] == target.id
            )
            data["pages"][index] = merged.model_dump(mode="json")
        if not identifiers:
            break
    return [page for page in pages if page.category != "gallery"] + gallery_pages(
        identifiers, source.id
    )


def _layout(page: ProposalPage, identifier: str) -> ProposalPage:
    from app.services.proposal_layouts import get_layout

    result = page.model_copy(deep=True)
    result.layout.id = identifier
    result.category = get_layout(identifier).category
    return result


def _scope_pages(page: ProposalPage) -> list[ProposalPage]:
    groups = (
        [page.serviceIds[:2], page.serviceIds[2:]]
        if len(page.serviceIds) > MAX_BALANCED_SERVICES
        else [[identifier] for identifier in page.serviceIds]
    )
    result = []
    for index, identifiers in enumerate(group for group in groups if group):
        child = _layout(page, "scope.two-column" if len(identifiers) > 1 else "scope.detailed")
        child.id = page.id if index == 0 else page_id(page.id + ":" + ":".join(identifiers))
        child.serviceIds = identifiers
        for binding in SERVICE_BINDINGS.values():
            setattr(
                child,
                binding,
                {
                    identifier: chosen
                    for identifier, chosen in getattr(page, binding).items()
                    if identifier in identifiers
                },
            )
        child.serviceImagePlacementIds = {
            identifier: chosen
            for identifier, chosen in page.serviceImagePlacementIds.items()
            if identifier in identifiers
        }
        child.placementIds = list(child.serviceImagePlacementIds.values())
        result.append(child)
    return result


def _commercial_fallback(document: ProposalDocument, page: ProposalPage) -> list[ProposalPage]:
    policies = page.warrantyIds or [policy.id for policy in document.warranties]
    payments = page.paymentIds or [item.id for item in document.paymentSchedule.milestones]
    result = [
        make_page(
            "warranty.only",
            page.id + ":policy:" + identifier,
            warrantyIds=[identifier],
            warrantyTermIds={identifier: page.warrantyTermIds[identifier]}
            if identifier in page.warrantyTermIds
            else {},
        )
        for identifier in policies
    ]
    if page.layout.id.startswith("terms.") and payments:
        result.append(make_page("payments.extended", page.id + ":payments", paymentIds=payments))
    if page.showFinancing:
        result.append(
            make_page(
                "appendix.text",
                page.id + ":financing",
                showFinancing=True,
                financingNoteIds=page.financingNoteIds
                or [note.id for note in document.financingNotes],
            )
        )
    result[0].id = page.id
    return result


def _cover_fallback(document, page):
    if page.layout.id not in {"cover.long-title", "cover.branded"}:
        child = _layout(page, "cover.long-title")
        child.placementIds = page.placementIds[:1]
        return [child, *gallery_pages(page.placementIds[1:], page.id)]
    if page.showSummary and document.summary:
        child = page.model_copy(deep=True)
        child.showSummary = False
        summary = make_page("appendix.text", page.id + ":summary", title="Project overview")
        summary.showSummary = True
        summary.summaryRange = page.summaryRange
        return [child, summary]
    if page.layout.id != "cover.branded":
        child = _layout(page, "cover.branded")
        child.placementIds = []
        return [child, *gallery_pages(page.placementIds, page.id)]
    return None


def _scope_fallback(page):
    if len(page.serviceIds) > 1:
        return _scope_pages(page)
    if page.layout.id != "scope.expanded" or page.placementIds:
        child = _layout(page, "scope.expanded")
        child.placementIds = []
        child.serviceImagePlacementIds = {}
        return [child, *gallery_pages(page.placementIds, page.id)]
    return None


def _financing_fallback(document, page):
    child = page.model_copy(deep=True)
    child.showFinancing = False
    child.financingNoteIds = []
    return [
        child,
        make_page(
            "appendix.text",
            page.id + ":financing",
            showFinancing=True,
            financingNoteIds=page.financingNoteIds or [note.id for note in document.financingNotes],
        ),
    ]


def _fallback(document: ProposalDocument, page: ProposalPage) -> list[ProposalPage] | None:
    if page.category == "cover":
        return _cover_fallback(document, page)
    if page.category == "scope" and page.layout.id not in {"scope.alternatives", "scope.packages"}:
        return _scope_fallback(page)
    if page.category == "warranty" and (
        page.layout.id.startswith("terms.")
        or page.layout.id == "warranty.services"
        or len(page.warrantyIds) > 1
    ):
        return _commercial_fallback(document, page)
    if page.showFinancing and page.category != "appendix":
        return _financing_fallback(document, page)
    if page.category == "pricing" and len(page.offerIds) > 1:
        return [
            page.model_copy(
                update={
                    "offerIds": [identifier],
                    "id": page.id if index == 0 else page_id(page.id + identifier),
                },
                deep=True,
            )
            for index, identifier in enumerate(page.offerIds)
        ]
    return _evidence_fallback(page)


def _evidence_fallback(page):
    if page.layout.id in {"scope.alternatives", "scope.packages"}:
        return [_layout(page, "pricing.offers")]
    if page.category == "map" and len(page.placementIds) > 1:
        child = _layout(page, "map.full")
        child.placementIds = page.placementIds[:1]
        return [child, *gallery_pages(page.placementIds[1:], page.id)]
    if page.category == "inspection" and page.layout.id != "inspection.text":
        child = _layout(page, "inspection.text")
        child.placementIds = []
        return [child, *gallery_pages(page.placementIds, page.id)]
    return None


def _atom_page(page: ProposalPage, atoms: list[tuple[str, str, str]], index: int) -> ProposalPage:
    child = page.model_copy(deep=True)
    child.id = page.id if index == 0 else page_id(page.id + repr(atoms[0]))
    if index:
        child.title = (page.title or "Project details")[:270] + " · continued"
    for binding in SERVICE_BINDINGS.values():
        setattr(child, binding, {identifier: [] for identifier in child.serviceIds})
    child.warrantyTermIds = {identifier: [] for identifier in child.warrantyIds}
    child.offerServiceIds = {}
    child.findingIds, child.paymentIds, child.financingNoteIds = [], [], []
    child.showFinancing = any(kind == "financing" for kind, _, _ in atoms)
    for kind, owner, identifier in atoms:
        if kind in SERVICE_BINDINGS:
            getattr(child, SERVICE_BINDINGS[kind]).setdefault(owner, []).append(identifier)
        elif kind == "terms":
            child.warrantyTermIds.setdefault(owner, []).append(identifier)
        elif kind == "offer_services":
            child.offerServiceIds.setdefault(owner, []).append(identifier)
        else:
            field_name = {
                "findings": "findingIds",
                "payments": "paymentIds",
                "financing": "financingNoteIds",
            }[kind]
            getattr(child, field_name).append(identifier)
    if child.offerServiceIds:
        child.offerIds = list(child.offerServiceIds)
    return child


async def _fits(
    browser, document: ProposalDocument, page: ProposalPage, source: ProposalPage
) -> bool:
    candidate = _replace(document, source, [page])
    # Measure the candidate at its full-document page number.
    measurements = await measure_document(browser, candidate)
    return not next(item["problems"] for item in measurements if item["pageId"] == page.id)


async def _split_atoms(
    browser, document: ProposalDocument, page: ProposalPage
) -> list[ProposalPage] | None:
    atoms = content_atoms(document, page)
    if len(atoms) <= 1:
        return None
    # Commercial combinations are separated before atom packing, avoiding empty implicit selectors.
    pages, cursor = [], 0
    while cursor < len(atoms):
        low, high, best = 1, len(atoms) - cursor, 0
        while low <= high:
            count = (low + high) // 2
            candidate = _atom_page(page, atoms[cursor : cursor + count], len(pages))
            if await _fits(browser, document, candidate, page):
                best, low = count, count + 1
            else:
                high = count - 1
        if not best:
            return None
        pages.append(_atom_page(page, atoms[cursor : cursor + best], len(pages)))
        cursor += best
    if len(pages) > 1:
        pages = await _balance_tail(browser, document, page, pages)
    return pages if len(pages) > 1 else None


async def _balance_tail(browser, document, source, pages):
    previous = content_atoms(document, pages[-2])
    tail = content_atoms(document, pages[-1])
    if len(tail) > MAX_TAIL_ATOMS or len(previous) <= len(tail) + 1:
        return pages
    combined = previous + tail
    midpoint = len(combined) // 2
    first = _atom_page(source, combined[:midpoint], len(pages) - 2)
    last = _atom_page(source, combined[midpoint:], len(pages) - 1)
    if await _fits(browser, document, first, source) and await _fits(
        browser, document, last, source
    ):
        return [*pages[:-2], first, last]
    return pages


async def _split_summary(
    browser, document: ProposalDocument, page: ProposalPage
) -> list[ProposalPage] | None:
    if page.category != "appendix" or not page.showSummary or content_atoms(document, page):
        return None
    start = page.summaryRange.start if page.summaryRange else 0
    end = page.summaryRange.end if page.summaryRange else len(document.summary)
    # Preserve every character, including whitespace. Prefer paragraph/word boundaries.
    stops = [index + 1 for index in range(start, end) if document.summary[index].isspace()] + [end]
    pages = []
    while start < end:
        candidates = sorted(set(stop for stop in stops if stop > start))
        low, high, best = 0, len(candidates) - 1, None
        while low <= high:
            middle = (low + high) // 2
            child = page.model_copy(deep=True)
            child.id = page.id if not pages else page_id(page.id + f":summary:{start}")
            child.summaryRange = TextRange(start=start, end=candidates[middle])
            if await _fits(browser, document, child, page):
                best, low = child, middle + 1
            else:
                high = middle - 1
        if best is None:
            return None
        pages.append(best)
        start = best.summaryRange.end
    return pages if len(pages) > 1 else None


async def compose_proposal(document: ProposalDocument, *, browser_page=None) -> CompositionResult:
    """Retain existing page order/IDs/overrides; refine only overflowing unlocked pages."""
    if browser_page is None:
        async with proposal_browser() as browser:
            return await compose_proposal(document, browser_page=browser)
    working = ProposalDocument.model_validate(document.model_dump(mode="json"))
    if not working.pages:
        working = plan_pages(working)
    changes = []
    for _ in range(400):
        measurements = await measure_document(browser_page, working)
        failed = next((item for item in measurements if item["problems"]), None)
        if failed is None:
            return CompositionResult(
                working, measurements, changes, validate_content_coverage(working)
            )
        page = next(page for page in working.pages if page.id == failed["pageId"])
        if page.locked:
            message = "Unlock the overflowing page or shorten its content manually"
            raise CompositionError(
                message,
                page.id,
                failed["problems"],
            )
        replacement = _fallback(working, page)
        if replacement is None and page.category == "gallery" and len(page.placementIds) > 1:
            midpoint = len(page.placementIds) // 2
            replacement = gallery_pages(
                page.placementIds[:midpoint], page.id + ":a"
            ) + gallery_pages(page.placementIds[midpoint:], page.id + ":b")
            replacement[0].id = page.id
        if replacement is None:
            replacement = await _split_summary(browser_page, working, page)
        if replacement is None:
            replacement = await _split_atoms(browser_page, working, page)
        if replacement is None:
            message = "Content cannot fit the supported page; revise this item manually"
            raise CompositionError(
                message,
                page.id,
                failed["problems"],
            )
        changes.append(
            {
                "pageId": page.id,
                "from": page.layout.id,
                "to": [item.layout.id for item in replacement],
                "reason": failed["problems"],
            }
        )
        working = _replace(working, page, replacement)
    message = "Composition exceeded the bounded refinement limit"
    raise CompositionError(message, "", [])
