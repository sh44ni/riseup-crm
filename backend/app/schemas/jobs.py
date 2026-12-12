"""
Jobs Pydantic Schemas
=====================
Request and response models for roofing jobs, milestones, crew assignment,
and field operations.
"""

from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator


class JobCreate(BaseModel):
    """
    Schema for creating/dispatching a new project job.
    Supports snake_case and camelCase parameters.
    """
    lead_id: int | None = None
    leadId: int | None = None
    client_id: int | None = None
    clientId: int | None = None
    estimate_id: int | None = None
    estimateId: int | None = None

    customer_name: str | None = None
    customerName: str | None = None
    customer_phone: str | None = None
    customerPhone: str | None = None
    customer_email: str | None = None
    customerEmail: str | None = None
    address: str | None = None
    city: str | None = None
    zip: str | None = None

    service_type: str | None = "Residential Roofing"
    serviceType: str | None = None
    contract_value: float = Field(0.0, ge=0)
    contractValue: float | None = None

    scheduled_start: date | str | None = None
    scheduledStart: date | str | None = None
    estimated_days: int = Field(3, ge=1)
    estimatedDays: int | None = None
    crew_lead: str | None = None
    crewLead: str | None = None
    crew_members: list[str] = Field(default_factory=list)
    crewMembers: list[str] | None = None
    notes: str | None = None
    status: str | None = "permit_pending"
    milestones: list[dict[str, Any]] | str | None = None

    model_config = ConfigDict(populate_by_name=True, extra="allow")

    @model_validator(mode="after")
    def normalize_aliases(self) -> "JobCreate":
        self.lead_id = self.lead_id if self.lead_id is not None else self.leadId
        self.client_id = self.client_id if self.client_id is not None else self.clientId
        self.estimate_id = self.estimate_id if self.estimate_id is not None else self.estimateId
        self.customer_name = self.customer_name or self.customerName
        self.customer_phone = self.customer_phone or self.customerPhone
        self.customer_email = self.customer_email or self.customerEmail
        self.service_type = self.serviceType or self.service_type
        if self.contractValue is not None:
            self.contract_value = self.contractValue
        self.scheduled_start = self.scheduled_start or self.scheduledStart
        if self.estimatedDays is not None:
            self.estimated_days = self.estimatedDays
        self.crew_lead = self.crew_lead or self.crewLead
        if self.crewMembers is not None:
            self.crew_members = self.crewMembers

        if not self.customer_name:
            raise ValueError("Customer name is required to create a job.")
        return self


class JobUpdate(BaseModel):
    """
    Schema for updating job status, field notes, milestones, and permits.
    """
    status: str | None = None
    customer_name: str | None = None
    customer_phone: str | None = None
    customer_email: str | None = None
    address: str | None = None
    city: str | None = None
    zip: str | None = None
    service_type: str | None = None
    contract_value: float | None = None
    crew_lead: str | None = None
    crew_members: list[str] | None = None
    scheduled_start: date | str | None = None
    estimated_days: int | None = None
    actual_start: date | str | None = None
    actual_end: date | str | None = None
    weather_delays: int | None = None
    notes: str | None = None
    permit_status: str | None = None
    permit_number: str | None = None
    permit_filed_at: date | str | None = None
    permit_approved_at: date | str | None = None
    material_status: str | None = None
    material_ordered_at: date | str | None = None
    material_delivered_at: date | str | None = None
    milestones: list[dict[str, Any]] | dict[str, Any] | str | None = None

    model_config = ConfigDict(populate_by_name=True, extra="allow")


class JobResponse(BaseModel):
    """
    Typed response model representing a job.
    """
    id: int
    job_number: str
    status: str
    customer_name: str
    customer_phone: str | None = None
    customer_email: str | None = None
    address: str | None = None
    city: str | None = None
    zip: str | None = None
    service_type: str | None = None
    contract_value: float
    permit_status: str = "not_filed"
    permit_number: str | None = None
    material_status: str = "not_ordered"
    crew_lead: str | None = None
    crew_members: list[str] = Field(default_factory=list)
    scheduled_start: date | None = None
    estimated_days: int = 3
    actual_start: date | None = None
    actual_end: date | None = None
    weather_delays: int = 0
    milestones: Any | None = None
    notes: str | None = None
    lead_id: int | None = None
    client_id: int | None = None
    estimate_id: int | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True, extra="allow")
