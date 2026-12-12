from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Estimate(Base):
    __tablename__ = "estimates"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    job_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True, index=True
    )
    lead_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("leads.id", ondelete="SET NULL"), nullable=True, index=True
    )
    client_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True
    )
    estimate_number: Mapped[str] = mapped_column(Text, unique=True, nullable=False, index=True)
    version: Mapped[int] = mapped_column(Integer, server_default="1", nullable=False)
    status: Mapped[str] = mapped_column(Text, server_default="draft", nullable=False, index=True)
    customer_name: Mapped[str] = mapped_column(Text, nullable=False)
    customer_phone: Mapped[str | None] = mapped_column(Text, nullable=True)
    customer_email: Mapped[str | None] = mapped_column(Text, nullable=True)
    customer_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    customer_city: Mapped[str | None] = mapped_column(Text, nullable=True)
    customer_zip: Mapped[str | None] = mapped_column(Text, nullable=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    roof_squares: Mapped[float | None] = mapped_column(Numeric(6, 2), nullable=True)
    roof_pitch: Mapped[str | None] = mapped_column(Text, server_default="4:12", nullable=True)
    stories: Mapped[int | None] = mapped_column(Integer, server_default="1", nullable=True)
    tearoff_layers: Mapped[int | None] = mapped_column(Integer, server_default="1", nullable=True)
    material_type: Mapped[str | None] = mapped_column(Text, nullable=True)
    material_cost: Mapped[float | None] = mapped_column(Numeric(10, 2), nullable=True)
    labor_cost: Mapped[float | None] = mapped_column(Numeric(10, 2), nullable=True)
    addons: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB, server_default="[]", nullable=True)
    subtotal: Mapped[float | None] = mapped_column(Numeric(10, 2), nullable=True)
    margin_pct: Mapped[float | None] = mapped_column(Numeric(5, 2), server_default="30.00", nullable=True)
    total: Mapped[float | None] = mapped_column(Numeric(12, 2), nullable=True)
    financing_months: Mapped[int | None] = mapped_column(Integer, server_default="60", nullable=True)
    monthly_payment: Mapped[float | None] = mapped_column(Numeric(10, 2), nullable=True)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    template_key: Mapped[str | None] = mapped_column(Text, server_default="multi_option_proposal", nullable=True)
    proposal_data: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    pdf_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    viewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    signature_name: Mapped[str | None] = mapped_column(Text, nullable=True)
    signature_data: Mapped[str | None] = mapped_column(Text, nullable=True)
    access_token: Mapped[str | None] = mapped_column(Text, unique=True, nullable=True, index=True)
    created_by: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    created_by_role_snapshot: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_archived: Mapped[bool] = mapped_column(
        Boolean, server_default="false", default=False, nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    __table_args__ = (
        Index("idx_estimates_created_status", "created_at", "status"),
        Index("idx_estimates_status_created", "status", "created_at"),
    )
