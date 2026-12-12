from datetime import date, datetime
from typing import Any

from sqlalchemy import BigInteger, Date, DateTime, ForeignKey, Index, Integer, Numeric, Text, func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Job(Base):
    __tablename__ = "jobs"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    lead_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("leads.id", ondelete="SET NULL"), nullable=True, index=True
    )
    client_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True
    )
    estimate_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("estimates.id", ondelete="SET NULL"), nullable=True, index=True
    )
    job_number: Mapped[str] = mapped_column(Text, unique=True, nullable=False, index=True)
    status: Mapped[str] = mapped_column(Text, server_default="permit_pending", nullable=False, index=True)
    customer_name: Mapped[str] = mapped_column(Text, nullable=False)
    customer_phone: Mapped[str | None] = mapped_column(Text, nullable=True)
    customer_email: Mapped[str | None] = mapped_column(Text, nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    city: Mapped[str | None] = mapped_column(Text, nullable=True)
    zip: Mapped[str | None] = mapped_column(Text, nullable=True)
    service_type: Mapped[str | None] = mapped_column(Text, nullable=True)
    contract_value: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False)
    permit_status: Mapped[str] = mapped_column(Text, server_default="not_filed", nullable=False)
    permit_number: Mapped[str | None] = mapped_column(Text, nullable=True)
    permit_filed_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    permit_approved_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    material_status: Mapped[str] = mapped_column(Text, server_default="not_ordered", nullable=False)
    material_ordered_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    material_delivered_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    crew_lead: Mapped[str | None] = mapped_column(Text, nullable=True)
    crew_members: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default="{}", nullable=False)
    scheduled_start: Mapped[date | None] = mapped_column(Date, nullable=True)
    estimated_days: Mapped[int] = mapped_column(Integer, server_default="3", nullable=False)
    actual_start: Mapped[date | None] = mapped_column(Date, nullable=True)
    actual_end: Mapped[date | None] = mapped_column(Date, nullable=True)
    weather_delays: Mapped[int] = mapped_column(Integer, server_default="0", nullable=False)
    milestones: Mapped[Any | None] = mapped_column(JSONB, server_default="[]", nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    project_manager_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    foreman_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    created_by: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    created_by_role_snapshot: Mapped[str | None] = mapped_column(Text, nullable=True)
    assigned_to: Mapped[str | None] = mapped_column(Text, nullable=True, index=True)
    assigned_to_user_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    stage: Mapped[str | None] = mapped_column(Text, nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    __table_args__ = (
        Index("idx_jobs_stage_created_at", "stage", "created_at"),
        Index("idx_jobs_status_created_at", "status", "created_at"),
        Index("idx_jobs_created_at", "created_at"),
    )
