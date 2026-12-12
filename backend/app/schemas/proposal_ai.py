"""Bounded conversational requests, tool inputs and user-visible progress receipts."""

from typing import Literal
from uuid import UUID, uuid4

from pydantic import Field

from app.schemas.proposal_document import ProposalValue, ShortText, StableId, VersionReference


class ProposalAiMessage(ProposalValue):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=20_000)


class ProposalAiRequest(ProposalValue):
    turnId: UUID = Field(default_factory=uuid4)
    message: str = Field(min_length=1, max_length=20_000)
    expectedRevision: int = Field(ge=1)
    targetPageId: StableId | None = None
    targetServiceId: StableId | None = None
    targetPlacementId: StableId | None = None
    guidedVersion: int | None = Field(default=None, ge=0)
    mode: Literal["edit", "prepare", "generate"] = "edit"


class GuidePageTool(ProposalValue):
    action: Literal["view", "suggest_next"]
    pageId: StableId
    reason: ShortText


class ReadDocumentTool(ProposalValue):
    section: Literal[
        "project", "services", "offers", "pages", "warranties", "payments", "findings", "images"
    ]
    ids: list[StableId] = Field(default_factory=list, max_length=10)


class CatalogSearchTool(ProposalValue):
    kind: Literal["service", "warranty", "payment"]
    query: str = Field(default="", max_length=200)


class EmptyTool(ProposalValue):
    pass


class ReadCatalogTool(ProposalValue):
    kind: Literal["service", "warranty", "payment"]
    reference: VersionReference


class InspectImagesTool(ProposalValue):
    assetIds: list[StableId] = Field(min_length=1, max_length=4)


class FinishTool(ProposalValue):
    message: str = Field(min_length=1, max_length=4000)
    questions: list[ShortText] = Field(default_factory=list, max_length=3)
    draftReady: bool = False


class ReadBriefSourcesTool(ProposalValue):
    ids: list[StableId] = Field(min_length=1, max_length=3)


class ProposalAiEvent(ProposalValue):
    sequence: int = Field(ge=1)
    tool: str
    status: Literal["started", "completed", "rejected"]
    detail: ShortText = ""
