"""Immutable customer-visible proposal and accepted business snapshots."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Integer,
    String,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ProposalPublication(Base):
    __tablename__ = "proposal_publications"
    __table_args__ = (
        UniqueConstraint("document_id", "revision", name="uq_proposal_publication_revision"),
        ForeignKeyConstraint(
            ["document_id", "revision"],
            ["proposal_artifacts.document_id", "proposal_artifacts.revision"],
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    document_id: Mapped[UUID] = mapped_column(Uuid)
    revision: Mapped[int] = mapped_column(Integer)
    estimate_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("estimates.id"))
    token: Mapped[str] = mapped_column(String(100), unique=True)
    created_by: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProposalAcceptance(Base):
    __tablename__ = "proposal_acceptances"
    __table_args__ = (
        ForeignKeyConstraint(
            ["document_id", "revision"],
            ["proposal_revisions.document_id", "proposal_revisions.revision"],
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    document_id: Mapped[UUID] = mapped_column(Uuid)
    revision: Mapped[int] = mapped_column(Integer)
    estimate_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("estimates.id"), unique=True)
    publication_id: Mapped[UUID | None] = mapped_column(
        Uuid, ForeignKey("proposal_publications.id")
    )
    channel: Mapped[str] = mapped_column(String(30))
    signature_name: Mapped[str] = mapped_column(String(300))
    document: Mapped[dict] = mapped_column(JSONB)
    fingerprint: Mapped[str] = mapped_column(String(64))
    total_cents: Mapped[int] = mapped_column(BigInteger)
    client_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("clients.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProposalDelivery(Base):
    __tablename__ = "proposal_deliveries"
    __table_args__ = (
        UniqueConstraint("owner_id", "request_token", name="uq_proposal_delivery_request"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    publication_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("proposal_publications.id"))
    owner_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"))
    request_token: Mapped[UUID] = mapped_column(Uuid)
    fingerprint: Mapped[str] = mapped_column(String(64))
    message: Mapped[dict] = mapped_column(JSONB)
    status: Mapped[str] = mapped_column(String(20))
    provider_id: Mapped[str | None] = mapped_column(String(200))
    error_code: Mapped[str | None] = mapped_column(String(80))
    attempted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
