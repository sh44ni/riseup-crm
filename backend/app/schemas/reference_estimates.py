"""Versioned payloads for the four reference layouts; drafts may be incomplete."""

from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ReferenceTemplateId = Literal[
    "concrete-tile-leak-repair",
    "gutters-fascia-maintenance",
    "solar-tile-repair-maintenance",
    "roof-conversion-exterior",
]
Money = Decimal


class ReferenceModel(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class AnnotationPoint(ReferenceModel):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)


class PhotoAnnotation(ReferenceModel):
    id: str = Field(min_length=1, max_length=80)
    kind: Literal["polygon", "polyline", "label"] = "polyline"
    color: Literal["blue", "red", "yellow"] = "blue"
    points: list[AnnotationPoint] = Field(min_length=1, max_length=100)
    stroke: float = Field(default=6, ge=1, le=20)
    text: str = Field(default="", max_length=160)

    @model_validator(mode="after")
    def check_points(self) -> "PhotoAnnotation":
        minimum = {"label": 1, "polyline": 2, "polygon": 3}[self.kind]
        if len(self.points) < minimum:
            message = f"{self.kind} needs at least {minimum} points"
            raise ValueError(message)
        if self.kind == "label" and not self.text.strip():
            message = "Photo label cannot be empty"
            raise ValueError(message)
        return self


class PhotoPlacement(ReferenceModel):
    url: str = Field(max_length=2048)
    filename: str = Field(default="", max_length=255)
    width: int | None = Field(default=None, gt=0)
    height: int | None = Field(default=None, gt=0)
    x: float = Field(default=0, ge=-100, le=100)
    y: float = Field(default=0, ge=-100, le=100)
    zoom: float = Field(default=1, ge=1, le=3)
    fit: Literal["cover", "contain"] = "cover"
    linkedTo: str | None = None
    annotations: list[PhotoAnnotation] = Field(default_factory=list, max_length=50)

    @field_validator("url")
    @classmethod
    def check_asset_path(cls, value: str) -> str:
        allowed = (
            "/static/uploads/estimates/client_photos/",
            "/static/images/estimates/reference/",
        )
        if value and (not value.startswith(allowed) or ".." in value or "\\" in value):
            message = "Choose an uploaded estimate image"
            raise ValueError(message)
        return value


class ReferenceClient(ReferenceModel):
    name: str = ""
    property: str = ""
    city: str = ""
    phone: str = ""
    email: str = ""
    leadId: str = ""
    clientId: str = ""


class ScopeStage(ReferenceModel):
    title: str
    bullets: list[str] = Field(default_factory=list, max_length=12)


class ReferenceService(ScopeStage):
    id: str
    subtitle: str = ""
    price: Money | None = Field(default=None, ge=0, le=999999999)
    originalPrice: Money | None = Field(default=None, ge=0, le=999999999)
    priceCaption: str = ""
    badge: str = ""
    allowance: str = ""
    warranty: str = ""
    photoSlot: str
    productSlot: str | None = None
    secondaryProductSlot: str | None = None
    secondaryAllowance: str = ""
    allowanceNote: str = ""
    bulletNotes: dict[str, str] = Field(default_factory=dict)


class PaymentStage(ReferenceModel):
    title: str
    subtitle: str = ""
    description: str = ""
    kind: Literal["fixed", "percent", "balance", "blank"] = "blank"
    value: Money | None = Field(default=None, ge=0)
    display: str = ""


class ReferenceEstimate(ReferenceModel):
    schemaVersion: Literal[1] = 1
    templateVersion: Literal[1] = 1
    templateId: ReferenceTemplateId
    proposalDate: str = ""
    client: ReferenceClient = Field(default_factory=ReferenceClient)
    company: dict[str, str] = Field(default_factory=dict)
    content: dict[str, str] = Field(default_factory=dict)
    services: list[ReferenceService] = Field(default_factory=list, max_length=4)
    stages: list[ScopeStage] = Field(default_factory=list, max_length=6)
    payments: list[PaymentStage] = Field(default_factory=list, max_length=4)
    photos: dict[str, PhotoPlacement | None] = Field(default_factory=dict)
    captions: dict[str, str] = Field(default_factory=dict)
    branding: dict[str, str] = Field(default_factory=dict)
    pricingMode: Literal["alternative", "components"] = "components"
    selectedServiceIds: list[str] = Field(default_factory=list)
    total: Money | None = Field(default=None, ge=0, le=999999999)
    wizardStep: int = Field(default=0, ge=0)

    @field_validator("branding")
    @classmethod
    def check_branding_paths(cls, value: dict[str, str]) -> dict[str, str]:
        for url in value.values():
            PhotoPlacement.check_asset_path(url)
        return value

    @model_validator(mode="after")
    def check_structure(self) -> "ReferenceEstimate":
        expected_services = {
            "concrete-tile-leak-repair": 1,
            "gutters-fascia-maintenance": 4,
            "solar-tile-repair-maintenance": 3,
            "roof-conversion-exterior": 3,
        }
        if len(self.services) != expected_services[self.templateId]:
            message = "Service cards must match the selected reference layout"
            raise ValueError(message)
        expected_stages = 6 if self.templateId == "concrete-tile-leak-repair" else 0
        if len(self.stages) != expected_stages:
            message = "Scope stages must match the selected reference layout"
            raise ValueError(message)
        ids = [service.id for service in self.services]
        if len(ids) != len(set(ids)):
            message = "Service IDs must be unique"
            raise ValueError(message)
        if not set(self.selectedServiceIds).issubset(ids):
            message = "Selected service is not part of this estimate"
            raise ValueError(message)
        if self.pricingMode == "alternative" and len(self.selectedServiceIds) > 1:
            message = "Choose one alternative or the combined package"
            raise ValueError(message)
        self._check_layout_bindings()
        for name in self.photos:
            visited: set[str] = set()
            current: str | None = name
            while current:
                if current in visited or current not in self.photos:
                    message = "Photo reuse links must resolve without cycles"
                    raise ValueError(message)
                visited.add(current)
                photo = self.photos[current]
                current = photo.linkedTo if photo else None
        return self

    def _check_layout_bindings(self) -> None:
        from app.services.reference_estimate_defaults import get_reference_defaults, photo_slots

        defaults = get_reference_defaults(self.templateId)
        if self.pricingMode != defaults["pricingMode"]:
            message = "Pricing selection mode must match the selected reference layout"
            raise ValueError(message)
        if len(self.payments) != len(defaults["payments"]):
            message = "Payment columns must match the selected reference layout"
            raise ValueError(message)
        bindings = ("id", "photoSlot")
        for service, expected in zip(self.services, defaults["services"], strict=True):
            if any(getattr(service, key) != expected.get(key) for key in bindings):
                message = "Service image bindings must match the selected reference layout"
                raise ValueError(message)
        allowed = {slot["id"] for slot in photo_slots(self.templateId)}
        if self.templateId == "solar-tile-repair-maintenance":
            # Retain assets from an earlier, unapproved draft layout without printing them.
            allowed.add("product-solar")
        if set(self.photos) - allowed:
            message = "Photo placements must belong to the selected reference layout"
            raise ValueError(message)

    def calculated_total(self) -> Money | None:
        selected = [s for s in self.services if s.id in self.selectedServiceIds]
        if not selected or any(s.price is None for s in selected):
            return None
        return sum((s.price for s in selected if s.price is not None), Decimal(0))

    def final_errors(self) -> list[str]:
        errors = []
        for key in ("name", "property", "email"):
            if not getattr(self.client, key).strip():
                errors.append(f"client.{key} is required")
        if not self.proposalDate:
            errors.append("Proposal date is required")
        errors.extend(self._missing_photos())
        amount = self.total if self.total is not None else self.calculated_total()
        if amount is None:
            errors.append("Select priced services or enter the agreed total")
        if not self.payments or any(stage.kind == "blank" for stage in self.payments):
            errors.append("Complete the payment schedule")
        elif amount is not None:
            fixed = sum(
                (p.value or Decimal(0) for p in self.payments if p.kind == "fixed"), Decimal(0)
            )
            percent = sum(
                (p.value or Decimal(0) for p in self.payments if p.kind == "percent"), Decimal(0)
            )
            allocated = fixed + amount * percent / 100
            balances = sum(p.kind == "balance" for p in self.payments)
            if balances > 1 or allocated > amount or (not balances and allocated != amount):
                errors.append("Payment stages must reconcile to the agreed total")
        return errors

    def _missing_photos(self) -> list[str]:
        from app.services.reference_estimate_defaults import photo_slots

        errors = []
        for slot in photo_slots(self.templateId):
            source = self.photos.get(slot["id"])
            while source and source.linkedTo:
                source = self.photos.get(source.linkedTo)
            if source is None or not source.url:
                errors.append(f"{slot['label']} is required on page {slot['page']}")
        return errors
