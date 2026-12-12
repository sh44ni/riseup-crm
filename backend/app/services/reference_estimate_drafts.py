"""Persistence for versioned reference-layout drafts, isolated from legacy adapters."""

import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

import orjson
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import check_resource_access
from app.core.uow import UnitOfWork
from app.schemas.reference_estimates import ReferenceEstimate
from app.shared.numbering import next_document_number


async def create_reference_draft(
    db: AsyncSession, data: ReferenceEstimate, user_id: int
) -> dict[str, Any]:
    number = await next_document_number(UnitOfWork(db), "estimate")
    client = data.client
    result = await db.execute(
        text("""
        INSERT INTO estimates (
            estimate_number, status, template_key, proposal_data, customer_name,
            customer_phone, customer_email, customer_address, customer_city,
            lead_id, client_id, service_type, roof_squares, roof_pitch, stories,
            tearoff_layers, material_type, material_cost, labor_cost, addons,
            subtotal, margin_pct, total, valid_until, access_token, created_by
        ) VALUES (
            :number, 'draft', :key, CAST(:data AS jsonb), :name, :phone, :email,
            :address, :city, :lead_id, :client_id, 'Roofing', 0, '4:12', 1,
            0, 'N/A', 0, 0, CAST('[]' AS jsonb), 0, 0, :total, :valid_until,
            :token, :user_id
        ) RETURNING *
    """),
        {
            "number": number,
            "key": data.templateId.replace("-", "_"),
            "data": orjson.dumps(data.model_dump(mode="json")).decode(),
            "name": client.name or "Draft",
            "phone": client.phone,
            "email": client.email,
            "address": client.property,
            "city": client.city,
            "lead_id": int(client.leadId) if client.leadId.isdigit() else None,
            "client_id": int(client.clientId) if client.clientId.isdigit() else None,
            "total": data.total if data.total is not None else data.calculated_total() or 0,
            "valid_until": (datetime.now(UTC) + timedelta(days=30)).date(),
            "token": secrets.token_hex(16),
            "user_id": user_id,
        },
    )
    return dict(result.mappings().one())


async def save_reference_draft(
    db: AsyncSession, estimate_id: int, version: int, data: ReferenceEstimate
) -> dict[str, Any] | None:
    client = data.client
    result = await db.execute(
        text("""
        UPDATE estimates SET proposal_data = CAST(:data AS jsonb), version = version + 1,
            pdf_url = NULL, customer_name = :name, customer_phone = :phone,
            customer_email = :email, customer_address = :address, customer_city = :city,
            lead_id = :lead_id, client_id = :client_id, total = :total, updated_at = NOW()
        WHERE id = :id AND version = :version AND status = 'draft' AND template_key = :key
        RETURNING *
    """),
        {
            "id": estimate_id,
            "version": version,
            "key": data.templateId.replace("-", "_"),
            "data": orjson.dumps(data.model_dump(mode="json")).decode(),
            "name": client.name or "Draft",
            "phone": client.phone,
            "email": client.email,
            "address": client.property,
            "city": client.city,
            "lead_id": int(client.leadId) if client.leadId.isdigit() else None,
            "client_id": int(client.clientId) if client.clientId.isdigit() else None,
            "total": data.total if data.total is not None else data.calculated_total() or 0,
        },
    )
    row = result.mappings().first()
    return dict(row) if row else None


async def read_reference_draft(db: AsyncSession, estimate_id: int) -> dict[str, Any] | None:
    result = await db.execute(text("SELECT * FROM estimates WHERE id = :id"), {"id": estimate_id})
    row = result.mappings().first()
    return dict(row) if row else None


async def may_link_reference_client(db: AsyncSession, data: ReferenceEstimate, user: dict) -> bool:
    """Do not attach a draft to another staff member's lead through a forged payload."""
    if data.client.leadId:
        if not data.client.leadId.isdigit():
            return False
        result = await db.execute(
            text("""
            SELECT created_by_user_id, assigned_to_user_id, client_id FROM leads WHERE id = :id
        """),
            {"id": int(data.client.leadId)},
        )
        lead = result.mappings().first()
        if not lead or not check_resource_access(
            user,
            "leads:view",
            creator_id=lead["created_by_user_id"],
            assigned_id=lead["assigned_to_user_id"],
        ):
            return False
        return not data.client.clientId or str(lead["client_id"]) == data.client.clientId
    if data.client.clientId:
        return await _may_link_client(db, data.client.clientId, user)
    return True


async def _may_link_client(db: AsyncSession, client_id: str, user: dict) -> bool:
    if not client_id.isdigit():
        return False
    result = await db.execute(
        text("SELECT acquired_by_user_id, assigned_to_user_id FROM clients WHERE id = :id"),
        {"id": int(client_id)},
    )
    client = result.mappings().first()
    return bool(client) and check_resource_access(
        user,
        "clients.view",
        creator_id=client["acquired_by_user_id"],
        assigned_id=client["assigned_to_user_id"],
    )
