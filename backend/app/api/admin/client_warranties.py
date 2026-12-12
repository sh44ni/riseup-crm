import os
from typing import Any

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import require_any_permission
from app.services.warranty_service import (
    TEMPLATE_DEFAULTS as TEMPLATE_DEFAULTS,
    _clean_rep_name as _clean_rep_name,
    create_and_dispatch_client_warranty,
    fetch_user_warranty_signature,
    render_or_get_warranty_pdf,
    save_user_warranty_signature,
    send_existing_warranty_certificate,
)

router = APIRouter()

_SCHEMA_ENSURED = True


async def _ensure_warranty_schema(db: AsyncSession) -> None:
    return None


class WarrantySignatureUpdatePayload(BaseModel):
    signerName: str | None = None
    signatureType: str | None = "typed"
    signatureData: str | None = None


class CreateClientWarrantyPayload(BaseModel):
    templateKey: str | None = "combined_30_10"
    warrantyType: str | None = None
    yearsDuration: int | None = None
    startDate: str | None = None
    projectTitle: str | None = None
    materialSubtitle: str | None = "WESTLAKE ROYAL™ TILESEAL™ HT UNDERLAYMENT"
    representativeName: str | None = None
    representativeEmail: str | None = None
    signatureType: str | None = None
    signatureData: str | None = None
    coverageDetails: str | None = None
    customerName: str | None = None
    customerEmail: str | None = None
    customerPhone: str | None = None
    propertyAddress: str | None = None
    sendNow: bool | None = False
    customMessage: str | None = None


class SendWarrantyPayload(BaseModel):
    customerEmail: str | None = None
    customerPhone: str | None = None
    customerName: str | None = None
    customMessage: str | None = None


@router.get("/me/warranty-signature")
async def get_my_warranty_signature(
    user: dict[str, Any] = Depends(require_any_permission(["warranties.view", "warranties.issue", "clients.view"])),
    db: AsyncSession = Depends(get_db),
):
    return await fetch_user_warranty_signature(db, user.get("id"))


@router.put("/me/warranty-signature")
async def update_my_warranty_signature(
    payload: WarrantySignatureUpdatePayload,
    user: dict[str, Any] = Depends(require_any_permission(["warranties.issue", "warranties.create"])),
    db: AsyncSession = Depends(get_db),
):
    return await save_user_warranty_signature(db, user.get("id"), user.get("name"), payload)


@router.post("/clients/{client_id}/warranties")
async def issue_client_warranty(
    client_id: int,
    payload: CreateClientWarrantyPayload,
    user: dict[str, Any] = Depends(require_any_permission(["warranties.issue", "warranties.create"])),
    db: AsyncSession = Depends(get_db),
):
    return await create_and_dispatch_client_warranty(db, client_id, payload, user)


@router.get("/warranties/{warranty_id}/render-pdf")
async def render_warranty_pdf_endpoint(
    warranty_id: int,
    user: dict[str, Any] = Depends(require_any_permission(["warranties.view", "warranties.issue", "clients.view"])),
    db: AsyncSession = Depends(get_db),
):
    _war, pdf_url, _bytes = await render_or_get_warranty_pdf(db, warranty_id, force_bytes=False)
    return {"ok": True, "pdfUrl": pdf_url, "url": pdf_url, "filename": os.path.basename(pdf_url)}


@router.get("/warranties/{warranty_id}/pdf")
async def download_warranty_pdf_endpoint(
    warranty_id: int,
    user: dict[str, Any] = Depends(require_any_permission(["warranties.view", "warranties.issue", "clients.view"])),
    db: AsyncSession = Depends(get_db),
):
    war, _pdf_url, pdf_bytes = await render_or_get_warranty_pdf(db, warranty_id, force_bytes=True)
    return Response(
        content=pdf_bytes or b"",
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="RiseUp_Warranty_{war["warranty_number"]}.pdf"'},
    )


@router.post("/warranties/{warranty_id}/send")
async def send_warranty_certificate_endpoint(
    warranty_id: int,
    payload: SendWarrantyPayload,
    user: dict[str, Any] = Depends(require_any_permission(["warranties.issue", "warranties.create"])),
    db: AsyncSession = Depends(get_db),
):
    return await send_existing_warranty_certificate(db, warranty_id, payload, user)
