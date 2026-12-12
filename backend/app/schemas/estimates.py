"""
Estimates Pydantic Schemas
===========================
Request and response models for estimate generation, options proposals,
and lifecycle operations.
"""

from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator


class EstimateCreate(BaseModel):
    """
    Schema for creating an estimate or multi-option proposal.
    Accepts both camelCase and snake_case payload attributes.
    """
    customer_name: str | None = Field(None, description="Full customer name")
    customerName: str | None = Field(None, description="CamelCase alias for customer_name")
    customer_phone: str | None = None
    customerPhone: str | None = None
    customer_email: str | None = None
    customerEmail: str | None = None
    customer_address: str | None = None
    customerAddress: str | None = None
    customer_city: str | None = None
    customerCity: str | None = None
    customer_zip: str | None = None
    customerZip: str | None = None

    lead_id: int | None = None
    leadId: int | None = None
    client_id: int | None = None
    clientId: int | None = None

    service_type: str = Field("Residential Roofing")
    serviceType: str | None = None
    roof_squares: float = Field(25.0, ge=0)
    roofSquares: float | None = None
    roof_pitch: str = Field("4:12")
    roofPitch: str | None = None
    stories: int = Field(1, ge=1)
    tearoff_layers: int = Field(1, ge=0)
    tearoffLayers: int | None = None
    material_id: str | None = "oc_duration"
    materialId: str | None = None
    material_type: str | None = None
    materialType: str | None = None

    addons: list[dict[str, Any]] | None = None
    margin_pct: float = Field(30.0, ge=0, le=100)
    marginPct: float | None = None
    financing_months: int = Field(60, ge=1)
    financingMonths: int | None = None
    valid_days: int = Field(30, ge=1)
    validDays: int | None = None
    notes: str | None = None
    status: str | None = "draft"
    total: float | None = Field(None, ge=0, description="Optional manual total override")

    template_key: str | None = "multi_option_proposal"
    templateKey: str | None = None
    proposal_data: dict[str, Any] | None = None
    proposalData: dict[str, Any] | None = None
    pdf_url: str | None = None
    pdfUrl: str | None = None

    model_config = ConfigDict(populate_by_name=True, extra="allow")

    @model_validator(mode="after")
    def normalize_aliases(self) -> "EstimateCreate":
        self.customer_name = self.customer_name or self.customerName
        self.customer_phone = self.customer_phone or self.customerPhone
        self.customer_email = self.customer_email or self.customerEmail
        self.customer_address = self.customer_address or self.customerAddress
        self.customer_city = self.customer_city or self.customerCity
        self.customer_zip = self.customer_zip or self.customerZip
        self.lead_id = self.lead_id if self.lead_id is not None else self.leadId
        self.client_id = self.client_id if self.client_id is not None else self.clientId
        self.service_type = self.serviceType or self.service_type
        if self.roofSquares is not None:
            self.roof_squares = self.roofSquares
        self.roof_pitch = self.roofPitch or self.roof_pitch
        if self.tearoffLayers is not None:
            self.tearoff_layers = self.tearoffLayers
        self.material_id = self.materialId or self.material_id
        self.material_type = self.materialType or self.material_type
        if self.marginPct is not None:
            self.margin_pct = self.marginPct
        if self.financingMonths is not None:
            self.financing_months = self.financingMonths
        if self.validDays is not None:
            self.valid_days = self.validDays
        self.template_key = self.templateKey or self.template_key
        self.proposal_data = self.proposal_data or self.proposalData
        self.pdf_url = self.pdf_url or self.pdfUrl

        if not self.customer_name:
            raise ValueError("Customer name is required to create an estimate.")
        return self


class EstimateUpdate(BaseModel):
    """
    Schema for partial estimate updates.
    """
    status: str | None = None
    customer_name: str | None = None
    customer_phone: str | None = None
    customer_email: str | None = None
    customer_address: str | None = None
    customer_city: str | None = None
    customer_zip: str | None = None
    service_type: str | None = None
    roof_squares: float | None = None
    roof_pitch: str | None = None
    stories: int | None = None
    tearoff_layers: int | None = None
    material_type: str | None = None
    material_cost: float | None = None
    labor_cost: float | None = None
    addons: list[dict[str, Any]] | dict[str, Any] | str | None = None
    subtotal: float | None = None
    margin_pct: float | None = None
    total: float | None = None
    financing_months: int | None = None
    monthly_payment: float | None = None
    valid_until: date | str | None = None
    notes: str | None = None
    sent_at: datetime | str | None = None
    template_key: str | None = None
    proposal_data: dict[str, Any] | str | None = None
    pdf_url: str | None = None

    model_config = ConfigDict(populate_by_name=True, extra="allow")


class EstimateResponse(BaseModel):
    """
    Typed response model representing an estimate.
    """
    id: int
    estimate_number: str
    version: int = 1
    status: str
    customer_name: str
    customer_phone: str | None = None
    customer_email: str | None = None
    customer_address: str | None = None
    customer_city: str | None = None
    customer_zip: str | None = None
    service_type: str
    roof_squares: float
    roof_pitch: str = "4:12"
    stories: int = 1
    tearoff_layers: int = 1
    material_type: str
    material_cost: float | None = None
    labor_cost: float | None = None
    addons: Any | None = None
    subtotal: float | None = None
    margin_pct: float | None = None
    total: float
    financing_months: int = 60
    monthly_payment: float | None = None
    valid_until: date | None = None
    notes: str | None = None
    template_key: str | None = None
    proposal_data: dict[str, Any] | None = None
    pdf_url: str | None = None
    sent_at: datetime | None = None
    viewed_at: datetime | None = None
    accepted_at: datetime | None = None
    signature_name: str | None = None
    signature_data: str | None = None
    access_token: str | None = None
    created_by: int | None = None
    is_archived: bool = False
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True, extra="allow")
