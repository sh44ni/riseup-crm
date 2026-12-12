"""Closed structural operations for authenticated human editor controls."""

from typing import Annotated, Literal

from pydantic import Field

from app.schemas.proposal_ai_commands import MoveImage, RemoveImage
from app.schemas.proposal_document import ProposalValue, ShortText, StableId, VersionReference


class ManualRemoveService(ProposalValue):
    action: Literal["remove_service"]
    serviceId: StableId


class ManualRemoveOffer(ProposalValue):
    action: Literal["remove_offer"]
    offerId: StableId
    removeExclusiveServices: bool = False


class ManualGroupServices(ProposalValue):
    action: Literal["group_services"]
    serviceIds: list[StableId] = Field(min_length=2, max_length=4)
    title: ShortText = ""


class ManualRemoveWarranty(ProposalValue):
    action: Literal["remove_warranty"]
    warrantyId: StableId


class ManualDuplicateImage(ProposalValue):
    action: Literal["duplicate_image"]
    placementId: StableId


class ManualCatalogService(ProposalValue):
    action: Literal["catalog_service"]
    reference: VersionReference
    serviceId: StableId
    useCatalogPricing: bool = False


class ManualCatalogWarranty(ProposalValue):
    action: Literal["catalog_warranty"]
    reference: VersionReference


class ManualCatalogPayment(ProposalValue):
    action: Literal["catalog_payment"]
    reference: VersionReference


ManualProposalCommand = Annotated[
    ManualRemoveService
    | ManualRemoveOffer
    | ManualGroupServices
    | ManualRemoveWarranty
    | ManualDuplicateImage
    | ManualCatalogService
    | ManualCatalogWarranty
    | ManualCatalogPayment
    | MoveImage
    | RemoveImage,
    Field(discriminator="action"),
]


class ProposalManualRequest(ProposalValue):
    command: ManualProposalCommand
    expectedRevision: int = Field(ge=1)
