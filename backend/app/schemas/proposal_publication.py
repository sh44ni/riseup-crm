"""Only identities and selected IDs cross the public acceptance boundary; never prices."""

from typing import Literal
from uuid import UUID

from pydantic import Field

from app.schemas.proposal_document import ProposalSelection, ProposalValue, ShortText


class ProposalPublish(ProposalValue):
    expectedRevision: int = Field(ge=1)
    channel: Literal["link", "email"] = "link"


class ProposalAccept(ProposalValue):
    signatureName: str = Field(min_length=1, max_length=300, pattern=r"\S")
    agreed: bool
    selection: ProposalSelection


class ProposalSend(ProposalValue):
    requestId: UUID
    publicationId: UUID
    recipient: str = Field(min_length=3, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    subject: ShortText = ""
    message: str = Field(default="", max_length=5000)
