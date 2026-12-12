"""Private, durable Panther conversations and idempotent AI turns."""

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, LargeBinary, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class PantherConversation(Base):
    __tablename__ = "panther_conversations"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_activity_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    end_reason: Mapped[str | None] = mapped_column(String(64))
    entry_page: Mapped[str] = mapped_column(String(512), default="/")
    attribution: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    lead_id: Mapped[int | None] = mapped_column(
        ForeignKey("leads.id", ondelete="SET NULL"), index=True
    )
    lead_outcome: Mapped[str | None] = mapped_column(String(32))
    capture_failed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    blocked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PantherTurn(Base):
    __tablename__ = "panther_turns"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    conversation_id: Mapped[UUID] = mapped_column(
        ForeignKey("panther_conversations.id", ondelete="CASCADE"), index=True
    )
    user_text: Mapped[str] = mapped_column(Text)
    request_hash: Mapped[str] = mapped_column(String(64))
    assistant_text: Mapped[str | None] = mapped_column(Text)
    # The pinned PostgreSQL JSONB constructor lacks type annotations.
    result: Mapped[dict[str, Any] | None] = mapped_column(JSONB(none_as_null=True))  # type: ignore[no-untyped-call]
    lease_id: Mapped[UUID] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    __table_args__ = (UniqueConstraint("conversation_id", "id"),)


class PantherAttachment(Base):
    __tablename__ = "panther_attachments"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    turn_id: Mapped[UUID] = mapped_column(
        ForeignKey("panther_turns.id", ondelete="CASCADE"), index=True
    )
    content_type: Mapped[str] = mapped_column(String(32))
    # Binary images are stored separately from transcript JSON, never at public URLs.
    content: Mapped[bytes] = mapped_column(LargeBinary)


class PantherEvent(Base):
    __tablename__ = "panther_events"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    conversation_id: Mapped[UUID] = mapped_column(
        ForeignKey("panther_conversations.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
