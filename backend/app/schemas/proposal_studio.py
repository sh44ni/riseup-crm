"""Server-created drafts and revision-checked editor requests."""

from uuid import UUID

from pydantic import Field

from app.schemas.proposal_document import (
    CustomerSnapshot,
    PropertySnapshot,
    ProposalDocument,
    ProposalValue,
    StableId,
)


class StudioCreate(ProposalValue):
    token: UUID
    customer: CustomerSnapshot = Field(default_factory=CustomerSnapshot)
    property: PropertySnapshot = Field(default_factory=PropertySnapshot)


class StudioSave(ProposalValue):
    document: ProposalDocument
    expectedRevision: int = Field(ge=1)


class StudioPreview(ProposalValue):
    document: ProposalDocument
    pageId: StableId


class StudioRestore(ProposalValue):
    revision: int = Field(ge=1)
    expectedRevision: int = Field(ge=1)
