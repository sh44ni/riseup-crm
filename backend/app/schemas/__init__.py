"""
Application Pydantic Schemas
============================
Central export registry for API request/response validation models.
"""

from app.schemas.auth import (
    LoginRequest,
    LoginResponse,
    TokenResponse,
    UserProfileResponse,
)
from app.schemas.clients import (
    ClientResponse,
    CreateClientRequest,
    CreateExistingClientRequest,
)
from app.schemas.contracts import (
    BuildContractRequest,
    ContractBuildRequest,
    ContractResponse,
    ContractSignatureSchema,
    PublicSignContractRequest,
    SendContractRequest,
    SendContractSmsRequest,
)
from app.schemas.estimates import (
    EstimateCreate,
    EstimateResponse,
    EstimateUpdate,
)
from app.schemas.jobs import (
    JobCreate,
    JobResponse,
    JobUpdate,
)
from app.schemas.leads import (
    LeadCreate,
    LeadResponse,
    LeadUpdate,
)

__all__ = [
    # Contracts
    "PublicSignContractRequest",
    "ContractSignatureSchema",
    "ContractResponse",
    "ContractBuildRequest",
    "SendContractRequest",
    "SendContractSmsRequest",
    # Estimates
    "EstimateCreate",
    "EstimateUpdate",
    "EstimateResponse",
    # Leads
    "LeadCreate",
    "LeadUpdate",
    "LeadResponse",
    # Jobs
    "JobCreate",
    "JobUpdate",
    "JobResponse",
    # Auth
    "LoginRequest",
    "TokenResponse",
    "UserProfileResponse",
    "LoginResponse",
    # Clients
    "CreateClientRequest",
    "CreateExistingClientRequest",
    "ClientResponse",
]
