"""Apply a closed batch atomically. Models cannot approve, send, execute code or write SQL."""

from dataclasses import dataclass, field
from decimal import Decimal
from hashlib import sha256
from typing import Any
from uuid import UUID

from app.schemas.proposal_ai_commands import ProposalCommandBatch
from app.schemas.proposal_catalog import CatalogEntry
from app.schemas.proposal_document import (
    InspectionFinding,
    PaymentSchedule,
    ProposalDocument,
    ProposalReviewItem,
    ProposalSelection,
    ProposalService,
    WarrantySnapshot,
)
from app.schemas.proposal_media import ProposalMediaManifest
from app.services.proposal_ai_evidence import (
    require_discount,
    require_duration,
    require_number,
    require_quote,
)
from app.services.proposal_layouts import get_layout
from app.services.proposal_locks import enforce_ai_locks
from app.services.proposal_media_edits import (
    adjust_placement,
    attach_media,
    move_placement,
    remove_placement,
    replace_placement,
)
from app.services.proposal_reference_updates import (
    retire_replaced_warranties,
    update_payment_references,
    update_summary_references,
)
from app.services.proposal_structure_edits import group_services, remove_offer, remove_service


@dataclass
class ProposalCommandContext:
    message: str
    catalog: list[CatalogEntry] = field(default_factory=list)
    media: dict[UUID, ProposalMediaManifest] = field(default_factory=dict)
    can_approve_company: bool = False

    def policy(self, kind, reference):
        entry = next(
            (
                item
                for item in self.catalog
                if item.kind == kind
                and item.definition.id == reference.id
                and item.definition.version == reference.version
                and item.approved
            ),
            None,
        )
        if entry is None:
            message = "Choose an approved catalog entry at its exact version"
            raise ValueError(message)
        return entry.definition.model_copy(deep=True)

    def image(self, identifier):
        if identifier not in self.media:
            message = "Choose an uploaded image authorized for this proposal"
            raise ValueError(message)
        return self.media[identifier]


def _review(document, target, identifier, message):
    review_id = f"review-{target}" + (
        "-" + sha256(identifier.encode()).hexdigest()[:20] if identifier else ""
    )
    document.pendingReview = [item for item in document.pendingReview if item.id != review_id]
    document.pendingReview.append(
        ProposalReviewItem(id=review_id, target=target, targetId=identifier, message=message)
    )


def _service(document, identifier):
    service = next((item for item in document.services if item.id == identifier), None)
    if service is None:
        message = "Choose an existing service ID"
        raise ValueError(message)
    return service


def _project(document, command, context):
    for name in ("title", "subtitle", "summary"):
        if getattr(command, name) is not None:
            setattr(document, name, getattr(command, name))
    if command.summary is not None:
        update_summary_references(document)
    _review(document, "project", None, "Review the proposed project wording")


def _company(document, command, context):
    if not context.can_approve_company:
        message = "Company details require settings permission."
        raise ValueError(message)
    source = require_quote(context.message, command.evidence)
    for name in ("name", "address", "phone", "email", "licenseNumbers", "credentials"):
        value = getattr(command, name)
        if value is None:
            continue
        values = value if isinstance(value, list) else [value]
        if any(v.casefold() not in source.casefold() for v in values):
            message = "Company facts must come from the current human instruction."
            raise ValueError(message)
        setattr(document.company, name, value)
    document.company.approved = False


def _identity(document, command, context):
    source = require_quote(context.message, command.evidence)
    for name in ("customerName", "email", "phone", "address", "city", "postalCode"):
        value = getattr(command, name)
        if value and "".join(
            character for character in value.casefold() if character.isalnum()
        ) not in "".join(character for character in source.casefold() if character.isalnum()):
            message = (
                "Identity values must be supplied by the operator or explicitly selected from CRM"
            )
            raise ValueError(message)
    if (document.customer.clientId or document.customer.leadId) and any(
        getattr(command, name) is not None for name in ("customerName", "email", "phone")
    ):
        message = "Use explicit CRM customer selection to change a linked customer identity"
        raise ValueError(message)
    for name, field_name in (("customerName", "name"), ("email", "email"), ("phone", "phone")):
        if getattr(command, name) is not None:
            setattr(document.customer, field_name, getattr(command, name))
    for name in ("address", "city", "postalCode"):
        if getattr(command, name) is not None:
            setattr(document.property, name, getattr(command, name))
    _review(document, "identity", None, "Review the customer and property identity")


def _apply_catalog_service(service, command, context):
    definition = context.policy("service", command.catalog)
    service.catalog = command.catalog
    service.requiredInputs = definition.requiredInputs[:]
    service.title, service.scope = definition.title, definition.scopeTemplate
    service.materials, service.inclusions, service.exclusions = (
        definition.materials,
        definition.inclusions,
        definition.exclusions,
    )
    service.pricingModel, service.unit = definition.pricingModel, definition.unit
    if service.pricingModel == "per_unit":
        service.fixedPriceCents = None
    else:
        service.unitPriceCents = None
    if command.useCatalogPricing and definition.defaultPriceCents is not None:
        if service.pricingModel == "fixed":
            service.fixedPriceCents = definition.defaultPriceCents
        else:
            service.unitPriceCents = definition.defaultPriceCents


def _service_text(document, command, context):
    service = next((item for item in document.services if item.id == command.serviceId), None)
    if service is None:
        service = ProposalService(id=command.serviceId)
        document.services.append(service)
    if command.catalog is not None:
        _apply_catalog_service(service, command, context)
    _apply_inputs(service, command, context)
    for name in ("title", "scope", "materials", "inclusions", "exclusions"):
        if getattr(command, name) is not None:
            setattr(service, name, getattr(command, name))
    # Retain valid continuation IDs; newly added text is reconciled by the composition tool.
    for page in document.pages:
        for binding, source in (
            ("serviceScopeIds", "scope"),
            ("serviceMaterialIds", "materials"),
            ("serviceInclusionIds", "inclusions"),
            ("serviceExclusionIds", "exclusions"),
        ):
            if service.id in getattr(page, binding):
                valid = {item.id for item in getattr(service, source)}
                getattr(page, binding)[service.id] = [
                    identifier
                    for identifier in getattr(page, binding)[service.id]
                    if identifier in valid
                ]
    service.confirmed = False
    _review(document, "service", service.id, "Review the service scope and commercial details")


def _apply_inputs(service, command, context):
    if command.inputs is None:
        return
    source = require_quote(context.message, command.inputEvidence)
    names = [item.name for item in command.inputs]
    if len(names) != len(set(names)):
        message = "Provide each required service input once"
        raise ValueError(message)
    for item in command.inputs:
        key, value = item.name, item.value
        if (
            key not in service.requiredInputs
            or not value.strip()
            or value.casefold() not in source.casefold()
        ):
            message = "Required service inputs must be supplied by the operator for a known input"
            raise ValueError(message)
        service.inputs[key] = value


def _service_price(document, command, context):
    service = _service(document, command.serviceId)
    require_quote(context.message, command.evidence)
    if command.amountCents is not None:
        require_number(context.message, command.evidence, Decimal(command.amountCents) / 100)
    if command.quantity is not None and command.quantity != service.quantity:
        require_number(context.message, command.evidence, command.quantity)
    was_per_unit = service.pricingModel == "per_unit"
    service.pricingModel = command.pricingModel
    if command.pricingModel == "fixed":
        service.fixedPriceCents, service.unitPriceCents = command.amountCents, None
    else:
        service.unitPriceCents, service.fixedPriceCents = command.amountCents, None
        service.quantity = (
            command.quantity
            if command.quantity is not None
            else service.quantity
            if was_per_unit
            else None
        )
        if command.unit is not None:
            service.unit = command.unit
    service.confirmed = False
    _review(document, "service", service.id, "Review the service price and quantity")


def _service_discount(document, command, context):
    service = _service(document, command.serviceId)
    require_discount(context.message, command.evidence, command.discount)
    service.discount = command.discount
    service.confirmed = False
    _review(document, "service", service.id, "Review the confirmed service discount")


def _offer(document, command, context):
    previous = next((item for item in document.offers if item.id == command.offer.id), None)
    offer = command.offer
    if previous is not None and any(
        getattr(previous, field) != getattr(offer, field)
        for field in ("pricingBasis", "packagePriceCents", "discount", "taxBasisPoints")
    ):
        require_quote(context.message, command.evidence)
    if offer.packagePriceCents is not None and (
        previous is None or previous.packagePriceCents != offer.packagePriceCents
    ):
        require_number(context.message, command.evidence, Decimal(offer.packagePriceCents) / 100)
    if offer.discount is not None and (previous is None or previous.discount != offer.discount):
        require_discount(context.message, command.evidence, offer.discount)
    if offer.taxBasisPoints and (
        previous is None or previous.taxBasisPoints != offer.taxBasisPoints
    ):
        source = require_quote(context.message, command.evidence)
        if "tax" not in source.casefold():
            message = "Tax requires an explicit tax instruction; do not treat fees as tax"
            raise ValueError(message)
        require_number(
            context.message, command.evidence, Decimal(offer.taxBasisPoints) / 100, percent=True
        )
    if previous is None:
        document.offers.append(offer)
    else:
        document.offers[document.offers.index(previous)] = offer
    _review(
        document, "offer", offer.id, "Review this offer and its inclusion/alternative structure"
    )


def _select_offer(document, command, context):
    document.selection = ProposalSelection(
        offerId=command.offerId, addonServiceIds=command.addonServiceIds
    )
    _review(document, "offer", command.offerId, "Review the selected offer and upgrades")


def _warranty(document, command, context):
    service = _service(document, command.serviceId)
    previous_ids = service.warrantyIds[:]
    if command.policy is not None and command.noWarranty:
        message = "Choose a policy or no warranty, not both"
        raise ValueError(message)
    if command.policy is not None:
        policy = context.policy("warranty", command.policy)
        if not policy.approved:
            message = "Warranty snapshot must be approved in the catalog"
            raise ValueError(message)
        existing = next((item for item in document.warranties if item.id == policy.id), None)
        if existing is not None and existing != policy:
            message = "A different policy version is already pinned; change it manually"
            raise ValueError(message)
        if existing is None:
            document.warranties.append(policy)
        service.warrantyIds, service.noWarrantyConfirmed = [policy.id], False
    elif command.noWarranty:
        source = require_quote(context.message, command.evidence)
        if "no warranty" not in source.casefold():
            message = "No-warranty scope requires an explicit operator instruction"
            raise ValueError(message)
        service.warrantyIds, service.noWarrantyConfirmed = [], True
    else:
        message = "Choose an approved policy or ask for the missing warranty terms"
        raise ValueError(message)
    service.confirmed = False
    retire_replaced_warranties(document, previous_ids, service.warrantyIds)
    _review(document, "service", service.id, "Review the service warranty selection")


def _payments(document, command, context):
    old_ids = {payment.id for payment in document.paymentSchedule.milestones}
    if command.policy is not None:
        if command.milestones is not None:
            message = "Choose a catalog schedule or custom milestones"
            raise ValueError(message)
        policy = context.policy("payment", command.policy)
        if not policy.schedule.approved:
            message = "Payment policy must be approved in the catalog"
            raise ValueError(message)
        document.paymentSchedule = policy.schedule
        document.paymentSchedule.policy = command.policy
    elif command.milestones is not None:
        for payment in command.milestones:
            if payment.kind == "fixed":
                require_number(
                    context.message, command.evidence, Decimal(payment.amountCents) / 100
                )
            elif payment.kind == "percent":
                require_number(
                    context.message,
                    command.evidence,
                    Decimal(payment.basisPoints) / 100,
                    percent=True,
                )
        document.paymentSchedule = PaymentSchedule(milestones=command.milestones, approved=False)
    else:
        message = "Choose a payment policy or provide the operator's actual milestones"
        raise ValueError(message)
    update_payment_references(document, old_ids)
    _review(document, "payments", None, "Review the payment schedule and due triggers")


def _draft_warranty(document, command, context):
    source = require_quote(context.message, command.evidence)
    if command.durationMonths is not None:
        require_duration(context.message, command.evidence, command.durationMonths)
    if any(
        " ".join(term.text.casefold().split()) not in " ".join(source.casefold().split())
        for term in command.terms
    ):
        message = "Custom warranty terms must retain the operator's actual quoted wording"
        raise ValueError(message)
    if any(policy.id == command.id for policy in document.warranties):
        message = "Use a new draft policy ID to preserve existing versioned terms"
        raise ValueError(message)
    policy = WarrantySnapshot(
        id=command.id,
        version=1,
        title=command.title,
        durationMonths=command.durationMonths,
        terms=command.terms,
        approved=False,
    )
    document.warranties.append(policy)
    previous = []
    for identifier in command.serviceIds:
        service = _service(document, identifier)
        previous.extend(service.warrantyIds)
        service.warrantyIds, service.noWarrantyConfirmed, service.confirmed = (
            [policy.id],
            False,
            False,
        )
        _review(
            document, "service", service.id, "Review and approve the exact custom warranty terms"
        )
    retire_replaced_warranties(document, previous, [policy.id])


def _finding(document, command, context):
    finding = InspectionFinding(id=command.id, text=command.text, confirmed=False)
    previous = next((item for item in document.findings if item.id == finding.id), None)
    if previous is None:
        document.findings.append(finding)
    else:
        document.findings[document.findings.index(previous)] = finding
    _review(document, "finding", finding.id, "Confirm the inspection finding before presenting it")


def _classification(document, command, context):
    asset = next((item for item in document.assets if item.id == command.assetId), None)
    if asset is None or (
        asset.classificationConfirmed and asset.classification != command.classification
    ):
        message = "Choose an existing unconfirmed image classification or change it manually"
        raise ValueError(message)
    if not asset.classificationConfirmed:
        asset.classification, asset.classificationConfidence = (
            command.classification,
            command.confidence,
        )
        _review(document, "media", asset.id, "Confirm the suggested image classification")


def _layout(document, command, context):
    page = next((item for item in document.pages if item.id == command.pageId), None)
    layout = get_layout(command.layout.id, command.layout.version)
    if page is None or page.category != layout.category:
        message = "Choose a known layout compatible with this page category"
        raise ValueError(message)
    page.layout = command.layout


def _page_text(document, command, context):
    page = next((p for p in document.pages if p.id == command.pageId), None)
    if page is None:
        message = "Choose an existing estimate page."
        raise ValueError(message)
    page.title = command.title


def _order(document, command, context):
    if len(command.pageIds) != len(set(command.pageIds)) or set(command.pageIds) != {
        page.id for page in document.pages
    }:
        message = "Reordering must include every existing page exactly once"
        raise ValueError(message)
    pages = {page.id: page for page in document.pages}
    document.pages = [pages[identifier] for identifier in command.pageIds]


def _attach(document, command, context):
    result = attach_media(document, context.image(command.mediaId), command.placement)
    return _review_image_change(result, command.placement.placementId)


def _adjust(document, command, context):
    return _review_image_change(
        adjust_placement(document, command.placementId, command.adjustment), command.placementId
    )


def _move(document, command, context):
    return _review_image_change(
        move_placement(document, command.placementId, command.pageId, command.serviceId),
        command.placementId,
    )


def _replace(document, command, context):
    return _review_image_change(
        replace_placement(document, command.placementId, context.image(command.mediaId)),
        command.placementId,
    )


def _remove(document, command, context):
    result = remove_placement(document, command.placementId)
    _review(result, "project", None, "Review project imagery after removing this placement")
    return result


def _review_image_change(document, placement_id):
    _review(document, "media", placement_id, "Review this image's framing, caption and placement")
    return document


def _remove_service(document, command, context):
    require_quote(context.message, command.evidence)
    remove_service(document, command.serviceId)
    _review(document, "project", None, "Review scope and investment after removing this service")


def _remove_offer(document, command, context):
    require_quote(context.message, command.evidence)
    remove_offer(document, command.offerId, command.removeExclusiveServices)
    _review(document, "project", None, "Review the remaining offers and included scope")


def _group(document, command, context):
    require_quote(context.message, command.evidence)
    group_services(document, command.serviceIds, command.title)
    _review(document, "project", None, "Review the grouped scope heading and page arrangement")


HANDLERS: dict[str, Any] = {
    "page_text": _page_text,
    "company_text": _company,
    "project_text": _project,
    "identity_text": _identity,
    "service_text": _service_text,
    "service_price": _service_price,
    "service_discount": _service_discount,
    "offer": _offer,
    "select_offer": _select_offer,
    "service_warranty": _warranty,
    "payments": _payments,
    "draft_warranty": _draft_warranty,
    "finding": _finding,
    "classify_image": _classification,
    "attach_image": _attach,
    "adjust_image": _adjust,
    "move_image": _move,
    "replace_image": _replace,
    "remove_image": _remove,
    "page_layout": _layout,
    "page_order": _order,
    "remove_service": _remove_service,
    "remove_offer": _remove_offer,
    "group_services": _group,
}


def apply_proposal_commands(
    document: ProposalDocument, batch: ProposalCommandBatch, context: ProposalCommandContext
) -> ProposalDocument:
    result = document.model_copy(deep=True)
    for command in batch.commands:
        changed = HANDLERS[command.action](result, command, context)
        result = ProposalDocument.model_validate((changed or result).model_dump(mode="json"))
        enforce_ai_locks(document, result)
    return result
