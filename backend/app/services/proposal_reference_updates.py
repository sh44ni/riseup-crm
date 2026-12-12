"""Repair page selectors after an explicitly requested source-content replacement."""

from app.schemas.proposal_document import VersionReference


def update_summary_references(document):
    owners = [
        page
        for page in document.pages
        if page.showSummary and page.category in {"cover", "appendix"}
    ]
    for index, page in enumerate(owners):
        page.summaryRange = None
        page.showSummary = index == 0 and bool(document.summary)
    removable = {
        page.id
        for page in owners[1:]
        if page.category == "appendix"
        and page.id.startswith("auto-")
        and not any((page.serviceIds, page.warrantyIds, page.findingIds, page.showFinancing))
    }
    document.pages = [page for page in document.pages if page.id not in removable]


def update_payment_references(document, old_ids):
    valid = {payment.id for payment in document.paymentSchedule.milestones}
    if old_ids == valid:
        return
    pages = []
    for page in document.pages:
        if page.category == "payments":
            if not page.showFinancing:
                continue
            page.category = "appendix"
            page.layout = VersionReference(id="appendix.text", version=1)
            page.title = "Payment & financing information"
        elif page.layout.id.startswith("terms."):
            page.layout = VersionReference(id="warranty.only", version=1)
        page.paymentIds = [identifier for identifier in page.paymentIds if identifier in valid]
        pages.append(page)
    document.pages = pages


def retire_replaced_warranties(document, previous_ids, replacement_ids=None):
    used = {identifier for service in document.services for identifier in service.warrantyIds}
    retired = set(previous_ids) - used
    if not retired:
        return
    document.warranties = [policy for policy in document.warranties if policy.id not in retired]
    pages = []
    replacement_assigned = False
    for page in document.pages:
        was_bound = bool(page.warrantyIds)
        affected = bool(set(page.warrantyIds) & retired)
        page.warrantyIds = [
            identifier for identifier in page.warrantyIds if identifier not in retired
        ]
        if affected and replacement_ids and not replacement_assigned:
            page.warrantyIds = list(dict.fromkeys(page.warrantyIds + replacement_ids))
            replacement_assigned = True
        page.warrantyTermIds = {
            identifier: values
            for identifier, values in page.warrantyTermIds.items()
            if identifier not in retired
        }
        if page.category == "warranty" and was_bound and not page.warrantyIds:
            if page.layout.id.startswith("terms.") and document.paymentSchedule.milestones:
                page.category, page.layout = (
                    "payments",
                    VersionReference(id="payments.extended", version=1),
                )
            elif page.showFinancing:
                page.category, page.layout = (
                    "appendix",
                    VersionReference(id="appendix.text", version=1),
                )
            else:
                continue
        pages.append(page)
    document.pages = pages
