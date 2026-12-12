"""Human-requested structural changes; callers authorize and persist the resulting revision."""

from app.schemas.proposal_document import ProposalDocument
from app.schemas.proposal_manual import ManualProposalCommand
from app.services.proposal_catalog_use import apply_catalog_command
from app.services.proposal_locks import enforce_ai_locks
from app.services.proposal_media_edits import duplicate_placement, move_placement, remove_placement
from app.services.proposal_reference_updates import retire_replaced_warranties
from app.services.proposal_structure_edits import group_services, remove_offer, remove_service


def _remove_warranty(document, identifier):
    if not any(policy.id == identifier for policy in document.warranties):
        message = "Choose an existing warranty policy"
        raise ValueError(message)
    for service in document.services:
        if identifier in service.warrantyIds:
            service.warrantyIds.remove(identifier)
            service.confirmed = False
    retire_replaced_warranties(document, [identifier])


def apply_manual_proposal_command(
    document: ProposalDocument, command: ManualProposalCommand, catalog=()
):
    result = document.model_copy(deep=True)
    if command.action.startswith("catalog_"):
        apply_catalog_command(result, command, catalog)
    elif command.action == "remove_service":
        remove_service(result, command.serviceId)
    elif command.action == "remove_offer":
        remove_offer(result, command.offerId, command.removeExclusiveServices)
    elif command.action == "group_services":
        group_services(result, command.serviceIds, command.title)
    elif command.action == "remove_warranty":
        _remove_warranty(result, command.warrantyId)
    elif command.action == "move_image":
        result = move_placement(result, command.placementId, command.pageId, command.serviceId)
    elif command.action == "remove_image":
        result = remove_placement(result, command.placementId)
    elif command.action == "duplicate_image":
        result = duplicate_placement(result, command.placementId)
    result = ProposalDocument.model_validate(result.model_dump(mode="json"))
    enforce_ai_locks(document, result)
    return result
