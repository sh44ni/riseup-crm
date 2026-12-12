"""Bounded wire contracts for the website gateway and the CRM inbox."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class PantherCreate(BaseModel):
    id: UUID
    token: str = Field(min_length=64, max_length=64, pattern=r"^[a-f0-9]{64}$")
    entryPage: str = Field(default="/", max_length=512)
    attribution: dict[str, Any] = Field(default_factory=dict)


class PantherImage(BaseModel):
    mediaType: Literal["image/jpeg", "image/png", "image/webp"]
    base64Data: str = Field(max_length=1_230_000)


class PantherBegin(BaseModel):
    turnId: UUID
    text: str = Field(min_length=1, max_length=3500)
    images: list[PantherImage] = Field(default_factory=list, max_length=3)


class PantherFinish(BaseModel):
    leaseId: UUID
    reply: str = Field(min_length=1, max_length=12000)
    # Only display fields; the database is the authority for lead capture receipts.
    ballparkCard: dict[str, Any] | None = None
    visionSummary: dict[str, Any] | None = None
    leadPrefill: dict[str, Any] | None = None
    degraded: bool = False


class PantherLeadInfo(BaseModel):
    id: int
    name: str
    city: str | None
    service: str | None
    stage: str | None
    assignedTo: str | None
    brief: str | None


class PantherSummary(BaseModel):
    id: UUID
    createdAt: datetime
    lastActivityAt: datetime
    endedAt: datetime | None
    endReason: str | None
    status: Literal["active", "ended", "interrupted", "blocked"]
    outcome: Literal["new_lead", "existing_lead", "pending", "no_lead", "capture_failed", "screening_pending", "spam_filtered"]
    lead: PantherLeadInfo | None
    entryPage: str
    attribution: dict[str, Any]
    preview: str
    messageCount: int
    photoCount: int


class PantherMessage(BaseModel):
    id: str
    turnId: UUID
    role: Literal["user", "assistant", "system"]
    text: str
    createdAt: datetime
    attachments: list[UUID] = Field(default_factory=list)
    result: dict[str, Any] | None = None


class PantherDetail(PantherSummary):
    messages: list[PantherMessage]
    requestReceived: dict[str, str] | None = None


class PantherStartResult(BaseModel):
    state: Literal["started", "complete"]
    leaseId: UUID | None = None
    result: dict[str, Any] | None = None
    history: list[dict[str, str]] = Field(default_factory=list)
    images: list[PantherImage] = Field(default_factory=list)
    hasPriorVision: bool = False


class PantherList(BaseModel):
    items: list[PantherSummary]
    total: int
    page: int
    perPage: int
    counts: dict[str, int]
    services: list[str] = Field(default_factory=list)
    assignees: list[str] = Field(default_factory=list)


class PantherInboxFilters(BaseModel):
    page: int = Field(default=1, ge=1)
    per_page: int = Field(default=25, ge=1, le=100)
    days: int = Field(default=30, ge=0, le=3650)
    search: str = Field(default="", max_length=128)
    outcome: Literal["new_lead", "existing_lead", "pending", "no_lead", "capture_failed", "screening_pending", "spam_filtered"] | None = (
        None
    )
    status: Literal["active", "ended", "interrupted", "blocked"] | None = None
    lead_id: int | None = Field(default=None, ge=1)
    service: str | None = Field(default=None, max_length=128)
    assignee: str | None = Field(default=None, max_length=128)


class PantherOk(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ok: bool = True
