"""Copy approved definitions into drafts without changing earlier pinned snapshots."""

from app.schemas.proposal_document import ProposalService
from app.services.proposal_catalog import read_catalog_version
from app.services.proposal_reference_updates import update_payment_references


async def command_catalog_entries(db, command):
    if not command.action.startswith("catalog_"):
        return []
    kind = command.action.removeprefix("catalog_")
    reference = command.reference
    entry = await read_catalog_version(db, kind, reference.id, reference.version)
    if entry is None or not entry.approved:
        message = "Choose an approved catalog definition at its exact version"
        raise ValueError(message)
    entries = [entry]
    if kind == "service":
        for policy in entry.definition.warranties:
            warranty = await read_catalog_version(db, "warranty", policy.id, policy.version)
            if warranty is None or not warranty.approved:
                message = "A service warranty is unavailable at its pinned approved version"
                raise ValueError(message)
            entries.append(warranty)
    return entries


def _add_policy(document, policy):
    existing = next((value for value in document.warranties if value.id == policy.id), None)
    if existing is not None and existing != policy:
        message = "A different version of this warranty is already pinned; review it manually"
        raise ValueError(message)
    if existing is None:
        document.warranties.append(policy.model_copy(deep=True))


def apply_catalog_command(document, command, entries):
    kind = command.action.removeprefix("catalog_")
    entry = next(
        (
            item
            for item in entries
            if item.kind == kind
            and item.definition.id == command.reference.id
            and item.definition.version == command.reference.version
            and item.approved
        ),
        None,
    )
    if entry is None:
        message = "Choose an approved catalog definition at its exact version"
        raise ValueError(message)
    definition = entry.definition.model_copy(deep=True)
    if kind == "warranty":
        _add_policy(document, definition)
    elif kind == "payment":
        previous = {item.id for item in document.paymentSchedule.milestones}
        document.paymentSchedule = definition.schedule
        document.paymentSchedule.policy = command.reference
        update_payment_references(document, previous)
    else:
        _add_service(document, command, definition, entries)


def _add_service(document, command, definition, entries):
    if any(item.id == command.serviceId for item in document.services):
        message = "This service ID is already in the proposal"
        raise ValueError(message)
    service = ProposalService(
        id=command.serviceId,
        catalog=command.reference,
        title=definition.title,
        scope=definition.scopeTemplate,
        materials=definition.materials,
        inclusions=definition.inclusions,
        exclusions=definition.exclusions,
        requiredInputs=definition.requiredInputs,
        pricingModel=definition.pricingModel,
        unit=definition.unit,
    )
    if command.useCatalogPricing:
        if service.pricingModel == "fixed":
            service.fixedPriceCents = definition.defaultPriceCents
        else:
            service.unitPriceCents = definition.defaultPriceCents
    for item in entries:
        if item.kind == "warranty":
            _add_policy(document, item.definition)
            service.warrantyIds.append(item.definition.id)
    document.services.append(service)


async def validate_catalog_bindings(db, document):
    for service in document.services:
        if service.catalog is None:
            continue
        definition = await read_catalog_version(
            db, "service", service.catalog.id, service.catalog.version
        )
        if (
            definition is None
            or not definition.approved
            or service.requiredInputs != definition.definition.requiredInputs
        ):
            message = "Service requirements must match their pinned approved catalog version"
            raise ValueError(message)
