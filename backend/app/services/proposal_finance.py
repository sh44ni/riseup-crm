"""Integer-cent calculations; alternative offers never contribute to each other's totals."""

from decimal import ROUND_HALF_UP, Decimal

from pydantic import Field

from app.schemas.proposal_document import (
    Discount,
    ProposalDocument,
    ProposalOffer,
    ProposalService,
    ProposalValue,
)

MAX_CENTS = 99_999_999_999


class ProposalIssue(ProposalValue):
    code: str
    path: str
    message: str


class OfferTotal(ProposalValue):
    offerId: str
    subtotalCents: int | None = None
    discountCents: int | None = None
    taxCents: int | None = None
    totalCents: int | None = None


class ProposalEvaluation(ProposalValue):
    offers: list[OfferTotal] = Field(default_factory=list)
    selectedOfferId: str | None = None
    totalCents: int | None = None
    paymentAmountsCents: dict[str, int] = Field(default_factory=dict)
    errors: list[ProposalIssue] = Field(default_factory=list)

    @property
    def ready(self) -> bool:
        return not self.errors


def _round(value: Decimal) -> int:
    return int(value.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def _discount(subtotal: int, discount: Discount | None) -> int:
    if discount is None:
        return 0
    if discount.kind == "fixed":
        return int(discount.amountCents or 0)
    return _round(Decimal(subtotal) * Decimal(discount.basisPoints or 0) / 10_000)


def _error(result: ProposalEvaluation, code: str, path: str, message: str) -> None:
    result.errors.append(ProposalIssue(code=code, path=path, message=message))


def _net_price(service: ProposalService, result: ProposalEvaluation) -> int | None:
    path = f"services.{service.id}"
    price = service.fixedPriceCents
    if service.pricingModel == "per_unit":
        price = (
            _round(Decimal(service.unitPriceCents) * service.quantity)
            if service.unitPriceCents is not None and service.quantity is not None
            else None
        )
    if price is None:
        _error(result, "missing_price", path, "Enter a confirmed service price")
        return None
    discount = _discount(price, service.discount)
    if discount > price:
        _error(result, "excess_discount", path, "Service discount exceeds its price")
        return None
    return price - discount


def _offer_total(
    document: ProposalDocument, offer: ProposalOffer, result: ProposalEvaluation
) -> OfferTotal:
    services = {service.id: service for service in document.services}
    addons = document.selection.addonServiceIds if offer.id == result.selectedOfferId else []
    prices = [_net_price(services[identifier], result) for identifier in addons]
    if offer.pricingBasis == "package":
        prices.append(offer.packagePriceCents)
        if offer.packagePriceCents is None:
            _error(
                result, "missing_price", f"offers.{offer.id}", "Enter the confirmed package price"
            )
    else:
        prices.extend(_net_price(services[identifier], result) for identifier in offer.serviceIds)
    if any(price is None for price in prices):
        return OfferTotal(offerId=offer.id)
    subtotal = sum(price for price in prices if price is not None)
    discount = _discount(subtotal, offer.discount)
    if discount > subtotal:
        _error(
            result, "excess_discount", f"offers.{offer.id}", "Offer discount exceeds its subtotal"
        )
        return OfferTotal(offerId=offer.id, subtotalCents=subtotal)
    tax = _round(Decimal(subtotal - discount) * offer.taxBasisPoints / 10_000)
    total = subtotal - discount + tax
    if total > MAX_CENTS:
        _error(
            result, "total_limit", f"offers.{offer.id}", "Offer total exceeds the supported limit"
        )
        return OfferTotal(offerId=offer.id)
    return OfferTotal(
        offerId=offer.id,
        subtotalCents=subtotal,
        discountCents=discount,
        taxCents=tax,
        totalCents=total,
    )


def _payments(document: ProposalDocument, result: ProposalEvaluation) -> None:
    if result.totalCents is None:
        return
    allocated = 0
    for payment in document.paymentSchedule.milestones:
        if payment.kind == "fixed":
            amount = int(payment.amountCents or 0)
        elif payment.kind == "percent":
            amount = _round(Decimal(result.totalCents) * Decimal(payment.basisPoints or 0) / 10_000)
        else:
            amount = result.totalCents - allocated
        if amount < 0:
            _error(
                result,
                "payment_overallocation",
                f"paymentSchedule.{payment.id}",
                "Payments exceed the selected total",
            )
            return
        allocated += amount
        result.paymentAmountsCents[payment.id] = amount
    if allocated != result.totalCents:
        _error(
            result,
            "payment_mismatch",
            "paymentSchedule",
            "Payment amounts must equal the selected total",
        )


def calculate_proposal(document: ProposalDocument) -> ProposalEvaluation:
    """Draft calculations tolerate missing values and explain them instead of inventing prices."""
    selected = document.selection.offerId
    if selected is None and len(document.offers) == 1:
        selected = document.offers[0].id
    result = ProposalEvaluation(selectedOfferId=selected)
    result.offers = [_offer_total(document, offer, result) for offer in document.offers]
    if not document.offers:
        _error(result, "missing_offers", "offers", "Add at least one project offer")
    elif selected is None:
        _error(result, "missing_selection", "selection.offerId", "Select one alternative offer")
    else:
        result.totalCents = next(
            item.totalCents for item in result.offers if item.offerId == selected
        )
    _payments(document, result)
    return result


def service_prices(document: ProposalDocument) -> dict[str, int | None]:
    """Display projections reuse the financial engine's quantity/discount rounding."""
    result = ProposalEvaluation()
    return {service.id: _net_price(service, result) for service in document.services}


def validate_proposal(document: ProposalDocument) -> ProposalEvaluation:
    """Commercial completeness only. Rendered layout checks are an additional mandatory gate."""
    result = calculate_proposal(document)
    required = {
        "title": document.title,
        "customer.name": document.customer.name,
        "property.address": document.property.address,
        "company.name": document.company.name,
    }
    for path, value in required.items():
        if not value.strip():
            _error(result, "missing_field", path, "This field is required before finalization")
    if not document.company.approved:
        _error(result, "unapproved_company", "company", "Use confirmed company credentials")
    if not document.brand.assets:
        _error(result, "missing_brand", "brand.assets", "Use the versioned company brand assets")
    if not document.paymentSchedule.approved or not document.paymentSchedule.milestones:
        _error(result, "unapproved_payments", "paymentSchedule", "Confirm the payment schedule")
    for service in document.services:
        _validate_service(document, service, result)
    _validate_policy_assignments(document, result)
    _validate_optional_prices(document, result)
    for payment in document.paymentSchedule.milestones:
        if not payment.title.strip() or not payment.trigger.strip():
            _error(
                result,
                "missing_payment_terms",
                f"paymentSchedule.{payment.id}",
                "Describe the payment milestone and when it is due",
            )
    _validate_page_bindings(document, result)
    return result


def _validate_policy_assignments(document: ProposalDocument, result: ProposalEvaluation) -> None:
    used = {identifier for service in document.services for identifier in service.warrantyIds}
    for policy in document.warranties:
        if policy.id not in used:
            _error(
                result,
                "unassigned_warranty",
                f"warranties.{policy.id}",
                "Assign each warranty policy to its covered services",
            )


def _validate_optional_prices(document: ProposalDocument, result: ProposalEvaluation) -> None:
    optional = {identifier for offer in document.offers for identifier in offer.optionalServiceIds}
    existing = {(issue.code, issue.path) for issue in result.errors}
    for service in document.services:
        if service.id not in optional:
            continue
        probe = ProposalEvaluation()
        price = _net_price(service, probe)
        if price is not None and price > MAX_CENTS:
            _error(
                probe,
                "total_limit",
                f"services.{service.id}",
                "Optional service price exceeds the supported limit",
            )
        result.errors.extend(
            issue for issue in probe.errors if (issue.code, issue.path) not in existing
        )


def _validate_page_bindings(document: ProposalDocument, result: ProposalEvaluation) -> None:
    visible_findings = {
        identifier
        for page in document.pages
        if not page.hidden
        and (page.category == "inspection" or (page.category == "appendix" and page.findingIds))
        for identifier in (page.findingIds or [item.id for item in document.findings])
    }
    for finding in document.findings:
        if finding.id in visible_findings and not finding.confirmed:
            _error(
                result,
                "unconfirmed_finding",
                f"findings.{finding.id}",
                "Confirm the inspection note before presenting it as a finding",
            )
    visible_annotations = {
        identifier
        for page in document.pages
        if not page.hidden
        for identifier in page.annotationIds
    }
    for annotation in document.annotations:
        if annotation.id in visible_annotations and not annotation.confirmed:
            _error(
                result,
                "unconfirmed_map",
                f"annotations.{annotation.id}",
                "Confirm the marked project area",
            )
    if not any(not page.hidden for page in document.pages):
        _error(result, "missing_pages", "pages", "Compose the proposal pages")


def _validate_service(
    document: ProposalDocument, service: ProposalService, result: ProposalEvaluation
) -> None:
    path = f"services.{service.id}"
    _validate_service_inputs(service, result)
    if not any(
        service.id in offer.serviceIds + offer.optionalServiceIds for offer in document.offers
    ):
        _error(
            result,
            "unassigned_service",
            path,
            "Assign this service to an included offer or an explicit optional upgrade",
        )
    if (
        not service.title.strip()
        or not service.scope
        or any(not item.text.strip() for item in service.scope)
    ):
        _error(result, "missing_scope", path, "Provide a service title and confirmed scope")
    if not service.confirmed:
        _error(result, "unconfirmed_scope", path, "Confirm the proposed service scope")
    if service.pricingModel == "per_unit" and not service.unit.strip():
        _error(result, "missing_unit", path, "Specify the unit used for this service quantity")
    if service.pricingModel == "per_unit" and service.quantity is None:
        _error(result, "missing_quantity", path, "Enter the confirmed service quantity")
    if not service.warrantyIds and not service.noWarrantyConfirmed:
        _error(result, "missing_warranty", path, "Choose a warranty policy or confirm no warranty")
    policies = {policy.id: policy for policy in document.warranties}
    for identifier in service.warrantyIds:
        policy = policies[identifier]
        if (
            not policy.approved
            or not policy.title.strip()
            or not policy.terms
            or any(not term.text.strip() for term in policy.terms)
        ):
            _error(
                result,
                "unapproved_warranty",
                f"warranties.{identifier}",
                "Use confirmed warranty terms",
            )


def _validate_service_inputs(service, result):
    path = f"services.{service.id}"
    for name in service.requiredInputs:
        if not service.inputs.get(name, "").strip():
            _error(result, "missing_service_input", path, f"Confirm the required input: {name}")
