"""
Contracts Pydantic Schemas
===========================
Request and response models for public and administrative contract workflows,
including California CSLB statutory compliance validation (BPC 7159).
"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator


class PublicSignContractRequest(BaseModel):
    """
    Public electronic execution request schema.
    Enforces mandatory California CSLB statutory disclosures under BPC 7159.
    """
    client_initials: str = Field(..., min_length=1, max_length=10, description="Homeowner initials")
    signer_name: str | None = Field(None, min_length=2, max_length=100, description="Full legal name of the signing homeowner")
    signature_name: str | None = Field(None, min_length=2, max_length=100, description="Alias for signer_name")
    signature_type: str = Field("typed", description="'typed' | 'drawn' | 'uploaded'")
    signature_svg: str | None = Field(None, description="Vector SVG signature data")
    signature_data: str | None = Field(None, description="Base64 PNG or font representation of signature")
    is_senior_citizen: bool = Field(False, description="Flag for California 5-day senior cancellation right")
    agreed_terms: bool = Field(True, description="Standard terms agreement")

    # 5 Mandatory California CSLB Statutory Disclosure Flags (CSLB BPC 7159)
    agreed_scope: bool = Field(False, description="Acknowledgment of complete scope of work and materials")
    agreed_milestones: bool = Field(False, description="Acknowledgment of progress payment milestones and down payment limits")
    agreed_refund: bool = Field(False, description="Acknowledgment of refund policy and extra work / change order requirements")
    agreed_disclosures: bool = Field(False, description="Acknowledgment of CSLB license notification, workers comp, and liability insurance")
    agreed_cancellation: bool = Field(False, description="Acknowledgment of statutory 3-day / 5-day Notice of Right to Cancel")

    model_config = ConfigDict(populate_by_name=True, extra="allow")

    @model_validator(mode="after")
    def validate_statutory_and_signature(self) -> "PublicSignContractRequest":
        # 1. Enforce California CSLB Statutory Disclosures
        statutory_flags = [
            self.agreed_scope,
            self.agreed_milestones,
            self.agreed_refund,
            self.agreed_disclosures,
            self.agreed_cancellation,
        ]
        if not all(bool(f) is True for f in statutory_flags):
            raise ValueError(
                "All California statutory consumer protection disclosures and terms must be acknowledged prior to executing this home improvement contract (CSLB BPC 7159)."
            )

        # 2. Validate Signer Name
        resolved_name = (self.signer_name or self.signature_name or "").strip()
        if not resolved_name or len(resolved_name) < 2:
            raise ValueError("Signer name is required and must be at least 2 characters.")
        self.signer_name = resolved_name
        self.signature_name = resolved_name

        # 3. Ensure valid signature payload is present
        resolved_sig = (self.signature_svg or self.signature_data or "").strip()
        if not resolved_sig:
            raise ValueError("A valid signature ('signature_svg' or 'signature_data') is required.")

        return self


class ContractSignatureSchema(BaseModel):
    """
    Structured record of the executed contract signature and statutory audit trail.
    """
    client_initials: str
    signer_name: str
    signature_type: str = "typed"
    signature_data: str | None = None
    signature_svg: str | None = None
    agreed_scope: bool = True
    agreed_milestones: bool = True
    agreed_refund: bool = True
    agreed_disclosures: bool = True
    agreed_cancellation: bool = True
    is_senior_citizen: bool = False
    signed_ip: str | None = None
    signed_at: datetime | None = None
    compliance_reference: str = "CSLB BPC 7159"

    model_config = ConfigDict(from_attributes=True, extra="allow")


class ContractResponse(BaseModel):
    """
    Standard response schema representing a contract.
    """
    id: int
    contract_number: str | None = None
    lead_id: int | None = None
    estimate_id: int | None = None
    client_id: int | None = None
    job_id: int | None = None
    status: str
    signing_token: str | None = None
    client_signed_at: datetime | None = None
    counter_signed_at: datetime | None = None
    counter_signed_by: int | None = None
    client_initials: str | None = None
    signature_name: str | None = None
    signature_type: str | None = None
    signed_pdf_url: str | None = None
    signed_ip: str | None = None
    contract_data: dict[str, Any] | None = None
    is_archived: bool = False
    created_at: datetime | None = None
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True, extra="allow")


class ContractBuildRequest(BaseModel):
    lead_id: int | None = None
    contract_id: int | None = None
    estimate_id: int | None = None
    client_id: int | None = None
    contract_data: dict[str, Any] = Field(default_factory=dict)

    model_config = ConfigDict(populate_by_name=True, extra="allow")


BuildContractRequest = ContractBuildRequest


class SendContractRequest(BaseModel):
    to_email: str | None = None
    email: str | None = None
    subject: str | None = None
    custom_message: str | None = None
    message: str | None = None

    model_config = ConfigDict(populate_by_name=True, extra="allow")


class SendContractSmsRequest(BaseModel):
    phone: str | None = None
    custom_message: str | None = None
    message: str | None = None

    model_config = ConfigDict(populate_by_name=True, extra="allow")
