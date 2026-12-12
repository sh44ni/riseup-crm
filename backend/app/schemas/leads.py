"""
Leads Pydantic Schemas
======================
Request and response models for lead ingestion, CRM pipeline staging,
assignment, and tracking.
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, model_validator


class LeadCreate(BaseModel):
    """
    Schema for creating a new CRM lead.
    Normalizes snake_case and camelCase parameters.
    """
    full_name: str | None = None
    fullName: str | None = None
    name: str | None = None

    phone: str | None = None
    email: str | None = None
    address: str | None = None
    city: str | None = "San Diego"
    state: str | None = "CA"
    zip: str | None = None

    service_type: str | None = "Residential Roofing"
    serviceType: str | None = None
    notes: str | None = None
    form_type: str | None = "manual"
    lead_source: str | None = "manual"
    source_type: str | None = "manual"
    lead_source_detail: str | None = None

    status: str | None = "new"
    priority: str | None = "cool"
    pipeline_stage: str | None = "stage_1_lead_gen"

    roof_sqf: int | None = None
    roofSqf: int | None = None
    sqf: int | None = None
    roof_squares: float | None = None
    roofSquares: float | None = None
    roof_pitch: str | None = "4:12"
    pitch: str | None = None
    stories: int | str | None = 1
    roof_type: str | None = "Spanish Tile"
    roofType: str | None = None
    estimated_value: float | None = None
    estimatedValue: float | None = None

    model_config = ConfigDict(populate_by_name=True, extra="allow")

    @model_validator(mode="after")
    def normalize_aliases(self) -> "LeadCreate":
        self.full_name = self.full_name or self.fullName or self.name
        self.service_type = self.serviceType or self.service_type
        self.roof_sqf = self.roof_sqf or self.roofSqf or self.sqf
        self.roof_squares = self.roof_squares or self.roofSquares
        self.roof_pitch = self.pitch or self.roof_pitch
        self.roof_type = self.roofType or self.roof_type
        self.estimated_value = self.estimated_value if self.estimated_value is not None else self.estimatedValue

        if not self.full_name or not self.full_name.strip():
            raise ValueError("Full name is required to create a lead.")
        self.full_name = self.full_name.strip()
        return self


class LeadUpdate(BaseModel):
    """
    Schema for partial lead updates.
    """
    full_name: str | None = None
    fullName: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    city: str | None = None
    state: str | None = None
    zip: str | None = None
    service_type: str | None = None
    serviceType: str | None = None
    notes: str | None = None

    status: str | None = None
    priority: str | None = None
    pipeline_stage: str | None = None
    assigned_to_user_id: int | None = None
    assigned_to: str | None = None

    roof_sqf: int | None = None
    roofSqf: int | None = None
    roof_squares: float | None = None
    roofSquares: float | None = None
    roof_pitch: str | None = None
    stories: int | str | None = None
    property_type: str | None = None
    propertyType: str | None = None
    hoa: bool | str | None = None
    roof_age: int | None = None
    roofAge: int | None = None
    roof_type: str | None = None
    roofType: str | None = None
    estimated_value: float | None = None
    estimatedValue: float | None = None
    lost_reason: str | None = None
    discount_applied: str | None = None
    financing_interested: bool | None = None
    address_confirmed: bool | None = None

    # Appointment scheduling
    site_visit_scheduled_at: datetime | None = None
    site_visit_completed_at: datetime | None = None

    model_config = ConfigDict(populate_by_name=True, extra="allow")

    @model_validator(mode="after")
    def normalize_update_aliases(self) -> "LeadUpdate":
        if "fullName" in self.model_fields_set and "full_name" not in self.model_fields_set:
            self.full_name = self.fullName
        if "serviceType" in self.model_fields_set and "service_type" not in self.model_fields_set:
            self.service_type = self.serviceType
        if "roofSqf" in self.model_fields_set and "roof_sqf" not in self.model_fields_set:
            self.roof_sqf = self.roofSqf
        if "roofSquares" in self.model_fields_set and "roof_squares" not in self.model_fields_set:
            self.roof_squares = self.roofSquares
        if "roofType" in self.model_fields_set and "roof_type" not in self.model_fields_set:
            self.roof_type = self.roofType
        if "propertyType" in self.model_fields_set and "property_type" not in self.model_fields_set:
            self.property_type = self.propertyType
        if "roofAge" in self.model_fields_set and "roof_age" not in self.model_fields_set:
            self.roof_age = self.roofAge
        if "estimatedValue" in self.model_fields_set and "estimated_value" not in self.model_fields_set:
            self.estimated_value = self.estimatedValue
        return self


class LeadResponse(BaseModel):
    """
    Typed response model representing a CRM lead.
    """
    id: int
    client_id: int | None = None
    form_type: str | None = None
    full_name: str
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    city: str | None = None
    state: str | None = None
    zip: str | None = None
    service_type: str | None = None
    notes: str | None = None
    status: str
    priority: str
    lead_score: int = 0
    lead_source: str | None = None
    pipeline_stage: str
    estimated_value: float | None = None
    roof_sqf: int | None = None
    roof_squares: float | None = None
    assigned_to_user_id: int | None = None
    assigned_to: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True, extra="allow")


class LeadActivityCreatePayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    title: str | None = "Note Logged"
    description: str | None = None
    activity_type: str | None = "note"
    activityType: str | None = None
    authorName: str | None = None
    authorRole: str | None = None

    def canonical_activity_type(self) -> str:
        return self.activityType or self.activity_type or "note"
