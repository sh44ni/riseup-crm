"""Closed document command language. No HTML, code, SQL, URLs or approval toggles."""

from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import Field

from app.schemas.proposal_document import (
    Cents,
    Discount,
    PaymentMilestone,
    ProposalOffer,
    ProposalValue,
    ScopeItem,
    ShortText,
    StableId,
    VersionReference,
)
from app.schemas.proposal_media import MediaAttachment, PlacementAdjustment


class ProjectText(ProposalValue):
    action: Literal["project_text"]
    title: ShortText | None = None
    subtitle: ShortText | None = None
    summary: str | None = Field(default=None, max_length=10_000)


class CompanyText(ProposalValue):
    action: Literal["company_text"]
    name: ShortText | None = None
    address: ShortText | None = None
    phone: ShortText | None = None
    email: ShortText | None = None
    licenseNumbers: list[ShortText] | None = Field(default=None, max_length=20)
    credentials: list[ShortText] | None = Field(default=None, max_length=30)
    evidence: str = Field(min_length=1, max_length=6000)


class IdentityText(ProposalValue):
    action: Literal["identity_text"]
    customerName: ShortText | None = None
    email: ShortText | None = None
    phone: ShortText | None = None
    address: ShortText | None = None
    city: ShortText | None = None
    postalCode: ShortText | None = None
    evidence: str = Field(min_length=1, max_length=2000)


class ServiceInput(ProposalValue):
    name: ShortText
    value: ShortText


class ServiceText(ProposalValue):
    action: Literal["service_text"]
    serviceId: StableId
    catalog: VersionReference | None = None
    useCatalogPricing: bool = False
    inputs: list[ServiceInput] | None = Field(default=None, max_length=30)
    inputEvidence: str | None = Field(default=None, max_length=2000)
    title: ShortText | None = None
    scope: list[ScopeItem] | None = Field(default=None, max_length=100)
    materials: list[ScopeItem] | None = Field(default=None, max_length=50)
    inclusions: list[ScopeItem] | None = Field(default=None, max_length=50)
    exclusions: list[ScopeItem] | None = Field(default=None, max_length=50)


class ServicePrice(ProposalValue):
    action: Literal["service_price"]
    serviceId: StableId
    pricingModel: Literal["fixed", "per_unit"]
    amountCents: Cents | None = None
    quantity: Decimal | None = Field(default=None, gt=0, le=1_000_000, decimal_places=4)
    unit: ShortText | None = None
    evidence: str = Field(min_length=1, max_length=2000)


class OfferEdit(ProposalValue):
    action: Literal["offer"]
    offer: ProposalOffer
    evidence: str | None = Field(default=None, max_length=2000)


class ServiceDiscount(ProposalValue):
    action: Literal["service_discount"]
    serviceId: StableId
    discount: Discount | None = None
    evidence: str = Field(min_length=1, max_length=2000)


class RemoveService(ProposalValue):
    action: Literal["remove_service"]
    serviceId: StableId
    evidence: str = Field(min_length=1, max_length=2000)


class RemoveOffer(ProposalValue):
    action: Literal["remove_offer"]
    offerId: StableId
    removeExclusiveServices: bool = False
    evidence: str = Field(min_length=1, max_length=2000)


class GroupServices(ProposalValue):
    action: Literal["group_services"]
    serviceIds: list[StableId] = Field(min_length=1, max_length=4)
    title: ShortText = ""
    evidence: str = Field(min_length=1, max_length=2000)


class OfferSelection(ProposalValue):
    action: Literal["select_offer"]
    offerId: StableId
    addonServiceIds: list[StableId] = Field(default_factory=list, max_length=100)


class ServiceWarranty(ProposalValue):
    action: Literal["service_warranty"]
    serviceId: StableId
    policy: VersionReference | None = None
    noWarranty: bool = False
    evidence: str | None = Field(default=None, max_length=2000)


class DraftWarranty(ProposalValue):
    action: Literal["draft_warranty"]
    serviceIds: list[StableId] = Field(min_length=1, max_length=100)
    id: StableId
    title: ShortText
    durationMonths: int | None = Field(default=None, ge=0, le=1200)
    terms: list[ScopeItem] = Field(min_length=1, max_length=50)
    evidence: str = Field(min_length=1, max_length=6000)


class PaymentsEdit(ProposalValue):
    action: Literal["payments"]
    policy: VersionReference | None = None
    milestones: list[PaymentMilestone] | None = Field(default=None, max_length=40)
    evidence: str | None = Field(default=None, max_length=2000)


class FindingEdit(ProposalValue):
    action: Literal["finding"]
    id: StableId
    text: str = Field(min_length=1, max_length=2000)


class ImageClassification(ProposalValue):
    action: Literal["classify_image"]
    assetId: StableId
    classification: Literal["overview", "condition", "property_map", "product", "other"]
    confidence: float = Field(ge=0, le=1)


class AttachImage(ProposalValue):
    action: Literal["attach_image"]
    mediaId: UUID
    placement: MediaAttachment


class AdjustImage(ProposalValue):
    action: Literal["adjust_image"]
    placementId: StableId
    adjustment: PlacementAdjustment


class MoveImage(ProposalValue):
    action: Literal["move_image"]
    placementId: StableId
    pageId: StableId
    serviceId: StableId | None = None


class ReplaceImage(ProposalValue):
    action: Literal["replace_image"]
    placementId: StableId
    mediaId: UUID


class RemoveImage(ProposalValue):
    action: Literal["remove_image"]
    placementId: StableId


class PageLayoutEdit(ProposalValue):
    action: Literal["page_layout"]
    pageId: StableId
    layout: VersionReference


class PageText(ProposalValue):
    action: Literal["page_text"]
    pageId: StableId
    title: ShortText


class PageOrderEdit(ProposalValue):
    action: Literal["page_order"]
    pageIds: list[StableId] = Field(min_length=1, max_length=200)


DocumentCommand = (
    ProjectText
    | CompanyText
    | IdentityText
    | ServiceText
    | ServicePrice
    | ServiceDiscount
    | RemoveService
    | RemoveOffer
    | GroupServices
    | OfferEdit
    | OfferSelection
    | ServiceWarranty
    | DraftWarranty
    | PaymentsEdit
    | FindingEdit
    | ImageClassification
    | AttachImage
    | AdjustImage
    | MoveImage
    | ReplaceImage
    | RemoveImage
    | PageLayoutEdit
    | PageText
    | PageOrderEdit
)


class ProposalCommandBatch(ProposalValue):
    commands: list[DocumentCommand] = Field(min_length=1, max_length=20)
    summary: str = Field(min_length=1, max_length=1000)
