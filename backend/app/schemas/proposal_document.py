"""Canonical composed proposals. Legacy estimate payloads retain their own schemas."""

from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, ConfigDict, Field, model_validator

StableId = Annotated[
    str, Field(min_length=1, max_length=80, pattern=r"^[A-Za-z0-9][A-Za-z0-9_.:-]*$")
]
Cents = Annotated[int, Field(strict=True, ge=0, le=99_999_999_999)]
BasisPoints = Annotated[int, Field(strict=True, ge=0, le=10_000)]
ShortText = Annotated[str, Field(max_length=300)]
MAX_IMAGE_PIXELS = 40_000_000


class ProposalValue(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class VersionReference(ProposalValue):
    id: StableId
    version: int = Field(ge=1)


class BrandAsset(ProposalValue):
    role: Literal["logo_light", "logo_dark", "mark"]
    storageKey: str = Field(min_length=1, max_length=400, pattern=r"^[A-Za-z0-9_/-]+\.svg$")
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")

    @model_validator(mode="after")
    def relative_key(self) -> "BrandAsset":
        if self.storageKey.startswith("/"):
            message = "Brand assets must use relative storage keys"
            raise ValueError(message)
        return self


class BrandSnapshot(VersionReference):
    assets: list[BrandAsset] = Field(default_factory=list, max_length=10)
    colors: dict[StableId, Annotated[str, Field(pattern=r"^#[A-Fa-f0-9]{6}$")]] = Field(
        default_factory=dict, max_length=30
    )

    @model_validator(mode="after")
    def unique_roles(self) -> "BrandSnapshot":
        roles = [asset.role for asset in self.assets]
        if len(set(roles)) != len(roles):
            message = "Brand asset roles must be unique"
            raise ValueError(message)
        return self


class CompanySnapshot(ProposalValue):
    version: int = Field(default=1, ge=1)
    name: ShortText = ""
    address: ShortText = ""
    phone: ShortText = ""
    email: ShortText = ""
    licenseNumbers: list[ShortText] = Field(default_factory=list, max_length=20)
    credentials: list[ShortText] = Field(default_factory=list, max_length=30)
    approved: bool = False


class CustomerSnapshot(ProposalValue):
    clientId: int | None = Field(default=None, gt=0)
    leadId: int | None = Field(default=None, gt=0)
    name: ShortText = ""
    email: ShortText = ""
    phone: ShortText = ""


class PropertySnapshot(ProposalValue):
    address: ShortText = ""
    city: ShortText = ""
    postalCode: ShortText = ""


class ScopeItem(ProposalValue):
    id: StableId
    text: str = Field(min_length=1, max_length=2000)


class InspectionFinding(ScopeItem):
    confirmed: bool = False


class Discount(ProposalValue):
    kind: Literal["fixed", "percent"]
    amountCents: Cents | None = None
    basisPoints: BasisPoints | None = None
    reason: ShortText = ""

    @model_validator(mode="after")
    def correct_amount_kind(self) -> "Discount":
        valid = (
            self.kind == "fixed" and self.amountCents is not None and self.basisPoints is None
        ) or (self.kind == "percent" and self.basisPoints is not None and self.amountCents is None)
        if not valid:
            message = "Discount must have exactly the amount matching its kind"
            raise ValueError(message)
        return self


class ProposalService(ProposalValue):
    id: StableId
    catalog: VersionReference | None = None
    requiredInputs: list[ShortText] = Field(default_factory=list, max_length=30)
    inputs: dict[ShortText, ShortText] = Field(default_factory=dict, max_length=30)
    title: ShortText = ""
    scope: list[ScopeItem] = Field(default_factory=list, max_length=100)
    pricingModel: Literal["fixed", "per_unit"] = "fixed"
    quantity: Decimal | None = Field(default=None, gt=0, le=1_000_000, decimal_places=4)
    unit: ShortText = ""
    unitPriceCents: Cents | None = None
    fixedPriceCents: Cents | None = None
    discount: Discount | None = None
    warrantyIds: list[StableId] = Field(default_factory=list, max_length=20)
    noWarrantyConfirmed: bool = False
    materials: list[ScopeItem] = Field(default_factory=list, max_length=50)
    inclusions: list[ScopeItem] = Field(default_factory=list, max_length=50)
    exclusions: list[ScopeItem] = Field(default_factory=list, max_length=50)
    confirmed: bool = False
    locked: bool = False

    @model_validator(mode="after")
    def consistent_price_fields(self) -> "ProposalService":
        _unique(self.requiredInputs, "Required service inputs")
        if any(not name.strip() for name in self.requiredInputs):
            message = "Required service inputs need a readable name"
            raise ValueError(message)
        if self.pricingModel == "fixed" and self.unitPriceCents is not None:
            message = "Fixed services cannot also have a unit price"
            raise ValueError(message)
        if self.pricingModel == "per_unit" and self.fixedPriceCents is not None:
            message = "Per-unit services cannot also have a fixed price"
            raise ValueError(message)
        if self.noWarrantyConfirmed and self.warrantyIds:
            message = "Choose explicit warranty policies or confirmed no warranty"
            raise ValueError(message)
        _unique([item.id for item in self.scope], "Scope IDs")
        for field in ("materials", "inclusions", "exclusions"):
            _unique([item.id for item in getattr(self, field)], f"Service {field} IDs")
        return self


class ProposalOffer(ProposalValue):
    """Offers are alternatives. Only the selected offer contributes to the agreed total."""

    id: StableId
    title: ShortText = ""
    serviceIds: list[StableId] = Field(min_length=1, max_length=100)
    optionalServiceIds: list[StableId] = Field(default_factory=list, max_length=100)
    pricingBasis: Literal["sum_services", "package"] = "sum_services"
    packagePriceCents: Cents | None = None
    discount: Discount | None = None
    taxBasisPoints: BasisPoints = 0

    @model_validator(mode="after")
    def explicit_package(self) -> "ProposalOffer":
        _unique(self.serviceIds + self.optionalServiceIds, "Offer service references")
        if self.pricingBasis == "sum_services" and self.packagePriceCents is not None:
            message = "Only a package offer may override service pricing"
            raise ValueError(message)
        return self


class ProposalSelection(ProposalValue):
    offerId: StableId | None = None
    addonServiceIds: list[StableId] = Field(default_factory=list, max_length=100)


class WarrantySnapshot(VersionReference):
    title: ShortText = ""
    durationMonths: int | None = Field(default=None, ge=0, le=1200)
    terms: list[ScopeItem] = Field(default_factory=list, max_length=50)

    @model_validator(mode="after")
    def unique_terms(self) -> "WarrantySnapshot":
        _unique([item.id for item in self.terms], "Warranty term IDs")
        return self

    approved: bool = False


class PaymentMilestone(ProposalValue):
    id: StableId
    title: ShortText = ""
    trigger: ShortText = ""
    kind: Literal["fixed", "percent", "balance"]
    amountCents: Cents | None = None
    basisPoints: BasisPoints | None = None

    @model_validator(mode="after")
    def correct_amount_kind(self) -> "PaymentMilestone":
        valid = (
            (self.kind == "fixed" and self.amountCents is not None and self.basisPoints is None)
            or (
                self.kind == "percent" and self.basisPoints is not None and self.amountCents is None
            )
            or (self.kind == "balance" and self.amountCents is None and self.basisPoints is None)
        )
        if not valid:
            message = "Payment amount fields must match its kind"
            raise ValueError(message)
        return self


class PaymentSchedule(ProposalValue):
    policy: VersionReference | None = None
    approved: bool = False
    milestones: list[PaymentMilestone] = Field(default_factory=list, max_length=40)

    @model_validator(mode="after")
    def balance_last(self) -> "PaymentSchedule":
        _unique([item.id for item in self.milestones], "Payment IDs")
        balances = [index for index, item in enumerate(self.milestones) if item.kind == "balance"]
        if balances and balances != [len(self.milestones) - 1]:
            message = "A schedule can contain one balance, as the final payment"
            raise ValueError(message)
        return self


class ProposalAsset(ProposalValue):
    id: StableId
    mediaId: UUID | None = None
    storageKey: str = Field(
        min_length=1, max_length=500, pattern=r"^[A-Za-z0-9_/-]+\.[A-Za-z0-9]+$"
    )
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    width: int = Field(gt=0, le=40_000)
    height: int = Field(gt=0, le=40_000)
    origin: Literal["property", "manufacturer", "stock"] = "property"
    classification: ShortText = "unclassified"
    classificationConfirmed: bool = False
    classificationConfidence: float | None = Field(default=None, ge=0, le=1)

    @model_validator(mode="after")
    def relative_key(self) -> "ProposalAsset":
        if self.storageKey.startswith("/") or self.width * self.height > MAX_IMAGE_PIXELS:
            message = "Asset must have a relative storage key and at most 40 megapixels"
            raise ValueError(message)
        return self


class ImagePlacement(ProposalValue):
    id: StableId
    assetId: StableId
    x: float = Field(default=0.5, ge=0, le=1)
    y: float = Field(default=0.5, ge=0, le=1)
    zoom: float = Field(default=1, ge=1, le=8)
    fit: Literal["cover", "contain"] = "cover"
    caption: ShortText = ""
    serviceId: StableId | None = None


class MapPoint(ProposalValue):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)


class MapAnnotation(ProposalValue):
    id: StableId
    assetId: StableId
    kind: Literal["polygon", "polyline", "label"]
    points: list[MapPoint] = Field(min_length=1, max_length=200)
    label: ShortText = ""
    color: str = Field(default="#5BC3EF", pattern=r"^#[A-Fa-f0-9]{6}$")
    confirmed: bool = False

    @model_validator(mode="after")
    def geometry(self) -> "MapAnnotation":
        if len(self.points) < {"polygon": 3, "polyline": 2, "label": 1}[self.kind]:
            message = "Annotation has insufficient points"
            raise ValueError(message)
        if self.kind == "label" and not self.label.strip():
            message = "A label needs text"
            raise ValueError(message)
        return self


class TextRange(ProposalValue):
    start: int = Field(ge=0, le=10_000)
    end: int = Field(gt=0, le=10_000)

    @model_validator(mode="after")
    def ordered(self) -> "TextRange":
        if self.end <= self.start:
            message = "A text range must end after it starts"
            raise ValueError(message)
        return self


class ProposalReviewItem(ProposalValue):
    id: StableId
    target: Literal["project", "identity", "service", "offer", "payments", "finding", "media"]
    targetId: StableId | None = None
    message: ShortText


class ProposalPage(ProposalValue):
    id: StableId
    category: Literal[
        "cover",
        "inspection",
        "scope",
        "pricing",
        "gallery",
        "map",
        "warranty",
        "payments",
        "appendix",
    ]
    layout: VersionReference
    title: ShortText = ""
    serviceIds: list[StableId] = Field(default_factory=list, max_length=100)
    serviceScopeIds: dict[StableId, list[StableId]] = Field(default_factory=dict, max_length=100)
    serviceMaterialIds: dict[StableId, list[StableId]] = Field(default_factory=dict, max_length=100)
    serviceInclusionIds: dict[StableId, list[StableId]] = Field(
        default_factory=dict, max_length=100
    )
    serviceExclusionIds: dict[StableId, list[StableId]] = Field(
        default_factory=dict, max_length=100
    )
    serviceImagePlacementIds: dict[StableId, StableId] = Field(default_factory=dict, max_length=100)
    offerIds: list[StableId] = Field(default_factory=list, max_length=100)
    offerServiceIds: dict[StableId, list[StableId]] = Field(default_factory=dict, max_length=100)
    findingIds: list[StableId] = Field(default_factory=list, max_length=100)
    warrantyIds: list[StableId] = Field(default_factory=list, max_length=100)
    warrantyTermIds: dict[StableId, list[StableId]] = Field(default_factory=dict, max_length=100)
    paymentIds: list[StableId] = Field(default_factory=list, max_length=40)
    placementIds: list[StableId] = Field(default_factory=list, max_length=200)
    annotationIds: list[StableId] = Field(default_factory=list, max_length=100)
    financingNoteIds: list[StableId] = Field(default_factory=list, max_length=20)
    showFinancing: bool = False
    showSummary: bool = True
    summaryRange: TextRange | None = None
    hidden: bool = False
    locked: bool = False
    overrideReason: ShortText = ""


def _unique(ids: list[str], name: str) -> None:
    if len(ids) != len(set(ids)):
        message = f"{name} must be unique"
        raise ValueError(message)


def _references(ids: list[str], valid: set[str], name: str) -> None:
    _unique(ids, name)
    if not set(ids).issubset(valid):
        message = f"{name} contains an unknown reference"
        raise ValueError(message)


class ProposalDocument(ProposalValue):
    documentType: Literal["composed-proposal"] = "composed-proposal"
    schemaVersion: Literal[1] = 1
    id: UUID = Field(default_factory=uuid4)
    revision: int = Field(default=1, ge=1)
    status: Literal["draft"] = "draft"
    currency: Literal["USD"] = "USD"
    title: ShortText = ""
    subtitle: ShortText = ""
    summary: str = Field(default="", max_length=10_000)
    customer: CustomerSnapshot = Field(default_factory=CustomerSnapshot)
    property: PropertySnapshot = Field(default_factory=PropertySnapshot)
    brand: BrandSnapshot
    company: CompanySnapshot = Field(default_factory=CompanySnapshot)
    findings: list[InspectionFinding] = Field(default_factory=list, max_length=100)
    services: list[ProposalService] = Field(default_factory=list, max_length=100)
    offers: list[ProposalOffer] = Field(default_factory=list, max_length=100)
    selection: ProposalSelection = Field(default_factory=ProposalSelection)
    warranties: list[WarrantySnapshot] = Field(default_factory=list, max_length=100)
    paymentSchedule: PaymentSchedule = Field(default_factory=PaymentSchedule)
    financingNotes: list[ScopeItem] = Field(default_factory=list, max_length=20)
    assets: list[ProposalAsset] = Field(default_factory=list, max_length=500)
    placements: list[ImagePlacement] = Field(default_factory=list, max_length=1000)
    annotations: list[MapAnnotation] = Field(default_factory=list, max_length=500)
    pages: list[ProposalPage] = Field(default_factory=list, max_length=200)
    pendingReview: list[ProposalReviewItem] = Field(default_factory=list, max_length=200)

    @model_validator(mode="after")
    def references(self) -> "ProposalDocument":
        collections = (
            "services",
            "offers",
            "warranties",
            "assets",
            "placements",
            "annotations",
            "pages",
            "findings",
            "financingNotes",
        )
        ids: dict[str, set[str]] = {}
        for name in collections:
            values = [str(item.id) for item in getattr(self, name)]
            _unique(values, f"{name} IDs")
            ids[name] = set(values)
        for service in self.services:
            _references(service.warrantyIds, ids["warranties"], "Service warranties")
        for offer in self.offers:
            _references(
                offer.serviceIds + offer.optionalServiceIds, ids["services"], "Offer services"
            )
        for item in [*self.placements, *self.annotations]:
            _references([item.assetId], ids["assets"], "Asset binding")
        for placement in self.placements:
            if placement.serviceId is not None:
                _references([placement.serviceId], ids["services"], "Placement service")
        for page in self.pages:
            self._page_references(page, ids)
        self._selection_references(ids["offers"])
        _unique([item.id for item in self.pendingReview], "Review IDs")
        return self

    def _page_references(self, page: ProposalPage, ids: dict[str, set[str]]) -> None:
        if page.summaryRange is not None and page.summaryRange.end > len(self.summary):
            message = "Page summary range exceeds the confirmed summary"
            raise ValueError(message)
        for field, collection in (
            ("serviceIds", "services"),
            ("offerIds", "offers"),
            ("placementIds", "placements"),
            ("annotationIds", "annotations"),
            ("findingIds", "findings"),
            ("warrantyIds", "warranties"),
            ("financingNoteIds", "financingNotes"),
        ):
            _references(getattr(page, field), ids[collection], f"Page {field}")
        _references(
            page.paymentIds, {item.id for item in self.paymentSchedule.milestones}, "Page payments"
        )
        offers = {offer.id: offer for offer in self.offers}
        _references(
            list(page.offerServiceIds), set(page.offerIds) or ids["offers"], "Page offer rows"
        )
        for offer_id, service_ids in page.offerServiceIds.items():
            offer = offers[offer_id]
            _references(
                service_ids, set(offer.serviceIds + offer.optionalServiceIds), "Offer service rows"
            )
        _references(
            list(page.serviceImagePlacementIds), set(page.serviceIds), "Page image services"
        )
        _references(
            list(page.serviceImagePlacementIds.values()),
            set(page.placementIds),
            "Service photo placements",
        )
        services = {service.id: service for service in self.services}
        for binding, field in (
            ("serviceScopeIds", "scope"),
            ("serviceMaterialIds", "materials"),
            ("serviceInclusionIds", "inclusions"),
            ("serviceExclusionIds", "exclusions"),
        ):
            values = getattr(page, binding)
            _references(list(values), set(page.serviceIds), f"Page {binding}")
            for service_id, item_ids in values.items():
                _references(
                    item_ids,
                    {item.id for item in getattr(services[service_id], field)},
                    f"Page {field} items",
                )
        policies = {policy.id: policy for policy in self.warranties}
        _references(
            list(page.warrantyTermIds),
            set(page.warrantyIds) or ids["warranties"],
            "Page policy terms",
        )
        for policy_id, term_ids in page.warrantyTermIds.items():
            _references(
                term_ids, {item.id for item in policies[policy_id].terms}, "Page warranty terms"
            )

    def _selection_references(self, offer_ids: set[str]) -> None:
        selected = self.selection
        if selected.offerId is None:
            if selected.addonServiceIds:
                message = "Select an offer before selecting add-ons"
                raise ValueError(message)
            return
        _references([selected.offerId], offer_ids, "Selected offer")
        offer = next(item for item in self.offers if item.id == selected.offerId)
        _references(selected.addonServiceIds, set(offer.optionalServiceIds), "Selected add-ons")
