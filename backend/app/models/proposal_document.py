"""Additive storage for composed drafts and immutable revision snapshots."""

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ProposalRecord(Base):
    __tablename__ = "proposal_documents"
    __table_args__ = (
        UniqueConstraint("id", "owner_id", name="uq_proposal_document_owner"),
        CheckConstraint("revision > 0", name="ck_proposal_revision_positive"),
        CheckConstraint("selected_total_cents >= 0", name="ck_proposal_total_nonnegative"),
        ForeignKeyConstraint(
            ["id", "revision"],
            ["proposal_revisions.document_id", "proposal_revisions.revision"],
            name="fk_proposal_current_revision",
            deferrable=True,
            initially="DEFERRED",
            use_alter=True,
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    owner_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), index=True)
    client_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("clients.id"), index=True)
    lead_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("leads.id"), index=True)
    revision: Mapped[int] = mapped_column(Integer, nullable=False)
    document: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    selected_total_cents: Mapped[int | None] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProposalRevision(Base):
    __tablename__ = "proposal_revisions"
    __table_args__ = (
        CheckConstraint("revision > 0", name="ck_proposal_snapshot_revision_positive"),
        CheckConstraint(
            "actor_kind IN ('manual', 'ai', 'restore', 'sync')", name="ck_proposal_actor_kind"
        ),
        CheckConstraint(
            "actor_id IS NOT NULL OR actor_kind = 'sync'", name="ck_proposal_actor_identity"
        ),
    )

    document_id: Mapped[UUID] = mapped_column(
        Uuid, ForeignKey("proposal_documents.id"), primary_key=True
    )
    revision: Mapped[int] = mapped_column(Integer, primary_key=True)
    document: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    actor_kind: Mapped[str] = mapped_column(String(16), nullable=False)
    summary: Mapped[str] = mapped_column(String(1000), nullable=False)
    restored_from: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProposalCatalogVersion(Base):
    __tablename__ = "proposal_catalog_versions"
    __table_args__ = (
        CheckConstraint("version > 0", name="ck_proposal_catalog_version_positive"),
        CheckConstraint(
            "kind IN ('service', 'warranty', 'payment', 'brand')", name="ck_proposal_catalog_kind"
        ),
    )

    kind: Mapped[str] = mapped_column(String(16), primary_key=True)
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    version: Mapped[int] = mapped_column(Integer, primary_key=True)
    definition: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    approved: Mapped[bool] = mapped_column(Boolean, nullable=False)
    actor_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProposalEstimateLink(Base):
    __tablename__ = "proposal_estimate_links"
    __table_args__ = (
        UniqueConstraint("owner_id", "creation_token", name="uq_proposal_creation_token"),
    )

    document_id: Mapped[UUID] = mapped_column(
        Uuid, ForeignKey("proposal_documents.id"), primary_key=True
    )
    estimate_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("estimates.id"), unique=True)
    creation_token: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    owner_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    creation_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProposalArtifact(Base):
    __tablename__ = "proposal_artifacts"
    __table_args__ = (
        ForeignKeyConstraint(
            ["document_id", "revision"],
            ["proposal_revisions.document_id", "proposal_revisions.revision"],
        ),
    )

    document_id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    revision: Mapped[int] = mapped_column(Integer, primary_key=True)
    source_fingerprint: Mapped[str] = mapped_column(String(64))
    renderer_fingerprint: Mapped[str] = mapped_column(String(64))
    renderer_manifest: Mapped[dict] = mapped_column(JSONB)
    html_key: Mapped[str] = mapped_column(String(500))
    html_sha256: Mapped[str] = mapped_column(String(64))
    html_size: Mapped[int] = mapped_column(BigInteger)
    pdf_key: Mapped[str] = mapped_column(String(500))
    pdf_sha256: Mapped[str] = mapped_column(String(64))
    pdf_size: Mapped[int] = mapped_column(BigInteger)
    page_count: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProposalMediaRecord(Base):
    __tablename__ = "proposal_media"
    __table_args__ = (
        UniqueConstraint("document_id", "upload_token", name="uq_proposal_media_upload_token"),
        ForeignKeyConstraint(
            ["document_id", "owner_id"],
            ["proposal_documents.id", "proposal_documents.owner_id"],
            name="fk_proposal_media_document_owner",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    document_id: Mapped[UUID] = mapped_column(Uuid, nullable=False, index=True)
    owner_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    upload_token: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    original_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    manifest: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProposalAiRun(Base):
    __tablename__ = "proposal_ai_runs"
    __table_args__ = (
        Index(
            "uq_proposal_ai_pending",
            "document_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
        UniqueConstraint("document_id", "request_token", name="uq_proposal_ai_request"),
        ForeignKeyConstraint(
            ["document_id", "owner_id"],
            ["proposal_documents.id", "proposal_documents.owner_id"],
            name="fk_proposal_ai_document_owner",
        ),
        ForeignKeyConstraint(
            ["document_id", "expected_revision"],
            ["proposal_revisions.document_id", "proposal_revisions.revision"],
            name="fk_proposal_ai_source_revision",
        ),
        ForeignKeyConstraint(
            ["document_id", "resulting_revision"],
            ["proposal_revisions.document_id", "proposal_revisions.revision"],
            name="fk_proposal_ai_result_revision",
        ),
        CheckConstraint(
            "status IN ('pending','completed','needs_input','failed')", name="ck_proposal_ai_status"
        ),
        CheckConstraint(
            (
                "(status IN ('pending','failed') AND resulting_revision IS NULL) OR "
                "(status IN ('completed','needs_input') AND resulting_revision IS NOT NULL)"
            ),
            name="ck_proposal_ai_result_state",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    document_id: Mapped[UUID] = mapped_column(Uuid, nullable=False, index=True)
    owner_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    actor_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), nullable=False)
    request_token: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    expected_revision: Mapped[int] = mapped_column(Integer, nullable=False)
    resulting_revision: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    model: Mapped[str] = mapped_column(String(100), nullable=False)
    user_message: Mapped[str] = mapped_column(Text, nullable=False)
    request_context: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    reply: Mapped[str] = mapped_column(Text, nullable=False, default="")
    questions: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    trace: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    usage: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    response_ids: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    error_code: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
