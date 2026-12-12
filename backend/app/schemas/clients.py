"""
Clients Pydantic Schemas
========================
Request and response models for Client 360 directory, client intake,
and existing homeowner onboarding with pipeline staging and staff attribution.
"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, model_validator


class CreateClientRequest(BaseModel):
    """
    Standard new client intake payload.
    """
    full_name: str | None = None
    fullName: str | None = None
    name: str | None = None

    phone: str | None = None
    email: str | None = None
    secondary_phone: str | None = None
    secondaryPhone: str | None = None

    address: str | None = None
    city: str | None = "Oceanside"
    state: str | None = "CA"
    zip: str | None = None
    zip_code: str | None = None

    property_type: str | None = "Single Family"
    propertyType: str | None = None
    roof_type: str | None = "Eagle Concrete Tile"
    roofType: str | None = None
    roof_sqf: int | None = 2400
    roofSqf: int | None = None
    roof_age: int | None = None
    roofAge: int | None = None
    stories: int | str | None = 1
    hoa: bool | None = False

    notes: str | None = None
    assigned_to_user_id: int | None = None
    assignedToUserId: int | None = None
    source_type: str | None = "website"
    sourceType: str | None = None
    acquired_by_user_id: int | None = None
    acquiredByUserId: int | None = None
    lead_source_detail: str | None = None
    leadSourceDetail: str | None = None

    model_config = ConfigDict(populate_by_name=True, extra="allow")

    @model_validator(mode="after")
    def normalize_aliases(self) -> "CreateClientRequest":
        self.full_name = (self.full_name or self.fullName or self.name or "").strip()
        self.secondary_phone = self.secondary_phone or self.secondaryPhone
        self.zip = self.zip or self.zip_code
        self.property_type = self.propertyType or self.property_type or "Single Family"
        self.roof_type = self.roofType or self.roof_type or "Eagle Concrete Tile"
        self.roof_sqf = self.roof_sqf or self.roofSqf or 2400
        self.roof_age = self.roof_age or self.roofAge
        self.assigned_to_user_id = self.assigned_to_user_id or self.assignedToUserId
        self.source_type = self.sourceType or self.source_type or "website"
        self.acquired_by_user_id = self.acquired_by_user_id or self.acquiredByUserId
        self.lead_source_detail = self.leadSourceDetail or self.lead_source_detail
        return self


class CreateExistingClientRequest(BaseModel):
    """
    Onboard an existing homeowner at any stage of the pipeline with full
    property/roof specs, historical context, contract value, and staff attribution.
    """
    full_name: str | None = None
    fullName: str | None = None
    name: str | None = None

    phone: str | None = None
    email: str | None = None
    secondary_phone: str | None = None
    secondaryPhone: str | None = None

    address: str | None = None
    city: str | None = None
    state: str | None = "CA"
    zip: str | None = None
    zip_code: str | None = None
    zipCode: str | None = None

    property_type: str | None = None
    propertyType: str | None = None
    roof_type: str | None = None
    roofType: str | None = None
    roof_sqf: int | None = None
    roofSqf: int | None = None
    roof_age: int | None = None
    roofAge: int | None = None
    stories: int | str | None = 1
    hoa: bool | None = False

    # Pipeline & Project Context
    pipeline_stage: str | None = None
    pipelineStage: str | None = None
    service_type: str | None = None
    serviceType: str | None = None
    contract_value: float | None = None
    contractValue: float | None = None
    estimated_value: float | None = None
    estimatedValue: float | None = None
    client_since: datetime | str | None = None
    clientSince: datetime | str | None = None
    notes: str | None = None

    # Staff Attribution & Assignment
    assigned_to_user_id: int | None = None
    assignedToUserId: int | None = None
    source_type: str | None = None
    sourceType: str | None = None
    acquired_by_user_id: int | None = None
    acquiredByUserId: int | None = None
    lead_source_detail: str | None = None
    leadSourceDetail: str | None = None

    model_config = ConfigDict(populate_by_name=True, extra="allow")

    @model_validator(mode="after")
    def normalize_aliases(self) -> "CreateExistingClientRequest":
        self.full_name = (self.full_name or self.fullName or self.name or "").strip()
        self.secondary_phone = self.secondary_phone or self.secondaryPhone
        self.city = self.city or "Oceanside"
        self.zip = self.zip or self.zip_code or self.zipCode or "92054"
        self.property_type = self.propertyType or self.property_type or "Single Family"
        self.roof_type = self.roofType or self.roof_type or "Eagle Concrete Tile"
        self.roof_sqf = self.roofSqf if self.roofSqf is not None else (self.roof_sqf if self.roof_sqf is not None else 2400)
        self.roof_age = self.roofAge if self.roofAge is not None else self.roof_age
        self.pipeline_stage = self.pipelineStage or self.pipeline_stage or "active_jobs"
        self.service_type = self.serviceType or self.service_type or "Roof Replacement"
        val = self.contractValue if self.contractValue is not None else (
            self.contract_value if self.contract_value is not None else (
                self.estimatedValue if self.estimatedValue is not None else (
                    self.estimated_value if self.estimated_value is not None else 0.0
                )
            )
        )
        self.contract_value = float(val)
        self.client_since = self.clientSince or self.client_since
        self.assigned_to_user_id = self.assignedToUserId if self.assignedToUserId is not None else self.assigned_to_user_id
        self.source_type = self.sourceType or self.source_type or "team_member"
        self.acquired_by_user_id = self.acquiredByUserId if self.acquiredByUserId is not None else self.acquired_by_user_id
        self.lead_source_detail = self.leadSourceDetail or self.lead_source_detail
        return self


class ClientResponse(BaseModel):
    ok: bool = True
    client: dict[str, Any]
    lead: dict[str, Any] | None = None
    job: dict[str, Any] | None = None
    message: str | None = None
