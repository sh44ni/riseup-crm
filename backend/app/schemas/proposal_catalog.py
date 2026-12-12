"""Versioned, company-maintained knowledge. No model prompt is an authoritative catalog."""

from typing import Annotated, Literal

from pydantic import Field, TypeAdapter

from app.schemas.proposal_document import (
    BrandSnapshot,
    Cents,
    PaymentSchedule,
    ProposalValue,
    ScopeItem,
    ShortText,
    VersionReference,
    WarrantySnapshot,
)


class ServiceDefinition(VersionReference):
    title: ShortText
    aliases: list[ShortText] = Field(default_factory=list, max_length=50)
    scopeTemplate: list[ScopeItem] = Field(default_factory=list, max_length=100)
    pricingModel: Literal["fixed", "per_unit"] = "fixed"
    defaultPriceCents: Cents | None = None
    unit: ShortText = ""
    requiredInputs: list[ShortText] = Field(default_factory=list, max_length=30)
    materials: list[ScopeItem] = Field(default_factory=list, max_length=50)
    warranties: list[VersionReference] = Field(default_factory=list, max_length=30)
    compatibleAssetTypes: list[ShortText] = Field(default_factory=list, max_length=50)
    inclusions: list[ScopeItem] = Field(default_factory=list, max_length=50)
    exclusions: list[ScopeItem] = Field(default_factory=list, max_length=50)


class PaymentPolicyDefinition(VersionReference):
    title: ShortText
    schedule: PaymentSchedule


class ServiceCatalogEntry(ProposalValue):
    kind: Literal["service"] = "service"
    definition: ServiceDefinition
    approved: bool = False


class WarrantyCatalogEntry(ProposalValue):
    kind: Literal["warranty"] = "warranty"
    definition: WarrantySnapshot
    approved: bool = False


class PaymentCatalogEntry(ProposalValue):
    kind: Literal["payment"] = "payment"
    definition: PaymentPolicyDefinition
    approved: bool = False


class BrandCatalogEntry(ProposalValue):
    kind: Literal["brand"] = "brand"
    definition: BrandSnapshot
    approved: bool = False


CatalogEntry = Annotated[
    ServiceCatalogEntry | WarrantyCatalogEntry | PaymentCatalogEntry | BrandCatalogEntry,
    Field(discriminator="kind"),
]
CATALOG_ADAPTER: TypeAdapter[CatalogEntry] = TypeAdapter(CatalogEntry)
