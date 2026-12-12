import os
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logger import get_logger
from app.core.uow import UnitOfWork
from app.services.warranty_pdf_generator import (
    STATIC_DIR,
    generate_warranty_pdf,
    render_warranty_html,
    save_warranty_pdf_file,
    send_warranty_certificate_email,
)
from app.shared.numbering import next_document_number

logger = get_logger(__name__)
_GENERIC_NAMES = {"staff", "admin", "developer admin", "unassigned", "system"}

TEMPLATE_DEFAULTS: dict[str, dict[str, Any]] = {
    "combined_30_10": {
        "warranty_type": "30-Year Material + 10-Year Workmanship Warranty",
        "years": 30,
        "coverage": (
            "10-Year Workmanship Guarantee by Rise Up Roofing & Construction + "
            "30-Year Manufacturer's Limited Material Warranty on Westlake Royal™ TileSeal™ HT Underlayment."
        ),
    },
    "material_30": {
        "warranty_type": "30-Year Manufacturer's Limited Material Warranty",
        "years": 30,
        "coverage": "30-Year Manufacturer's Limited Material Warranty on Westlake Royal™ TileSeal™ HT Underlayment.",
    },
    "workmanship_10": {
        "warranty_type": "10-Year Workmanship Warranty",
        "years": 10,
        "coverage": "10-Year Workmanship Guarantee by Rise Up Roofing & Construction (CSLB #1096492).",
    },
}


def _clean_rep_name(candidate: str | None) -> str | None:
    if not candidate:
        return None
    s = candidate.strip()
    return None if (not s or s.lower() in _GENERIC_NAMES) else s


async def load_warranty_and_client(db: AsyncSession, warranty_id: int) -> tuple[dict[str, Any], dict[str, Any]]:
    w_row = (await db.execute(text("SELECT * FROM warranties WHERE id = :id"), {"id": warranty_id})).first()
    if not w_row:
        raise HTTPException(status_code=404, detail="Warranty certificate not found")
    war = dict(w_row._mapping)
    client: dict[str, Any] = {}
    if war.get("client_id"):
        c_row = (await db.execute(text("SELECT * FROM clients WHERE id = :id"), {"id": war["client_id"]})).first()
        if c_row:
            client = dict(c_row._mapping)
    return war, client


async def fetch_user_warranty_signature(db: AsyncSession, uid: int | None) -> dict[str, Any]:
    if not uid:
        return {"signerName": "Marc Sarellano", "signatureType": "typed", "signatureData": None}
    row = (
        await db.execute(
            text("SELECT name, warranty_signer_name, warranty_signature_type, warranty_signature_data FROM users WHERE id = :id"),
            {"id": int(uid)},
        )
    ).first()
    if not row:
        return {"signerName": "Marc Sarellano", "signatureType": "typed", "signatureData": None}
    m = dict(row._mapping)
    signer = _clean_rep_name(m.get("warranty_signer_name")) or _clean_rep_name(m.get("name")) or "Marc Sarellano"
    return {
        "signerName": signer,
        "signatureType": m.get("warranty_signature_type") or "typed",
        "signatureData": m.get("warranty_signature_data"),
    }


async def save_user_warranty_signature(
    db: AsyncSession, uid: int | None, user_name: str | None, payload: Any
) -> dict[str, Any]:
    if not uid:
        raise HTTPException(status_code=401, detail="User session required")
    sig_type = (payload.signatureType or "typed").strip().lower()
    if sig_type not in ("typed", "drawn"):
        sig_type = "typed"
    signer = (payload.signerName or "").strip() or _clean_rep_name(user_name) or "Marc Sarellano"
    await db.execute(
        text(
            "UPDATE users SET warranty_signer_name = :sname, warranty_signature_type = :stype, "
            "warranty_signature_data = :sdata, updated_at = NOW() WHERE id = :id"
        ),
        {"sname": signer, "stype": sig_type, "sdata": payload.signatureData, "id": int(uid)},
    )
    await db.commit()
    return {"ok": True, "signerName": signer, "signatureType": sig_type, "signatureData": payload.signatureData}


async def create_and_dispatch_client_warranty(
    db: AsyncSession, client_id: int, payload: Any, user: dict[str, Any]
) -> dict[str, Any]:
    c_row = (
        await db.execute(
            text(
                "SELECT c.*, u.name as assigned_rep_name, u.email as assigned_rep_email "
                "FROM clients c LEFT JOIN users u ON c.assigned_to_user_id = u.id WHERE c.id = :id"
            ),
            {"id": client_id},
        )
    ).first()
    if not c_row:
        raise HTTPException(status_code=404, detail="Client not found")
    client = dict(c_row._mapping)

    user_sig: dict[str, Any] = {}
    if user.get("id"):
        u_row = (
            await db.execute(
                text("SELECT warranty_signer_name, warranty_signature_type, warranty_signature_data FROM users WHERE id = :id"),
                {"id": int(user["id"])},
            )
        ).first()
        if u_row:
            user_sig = dict(u_row._mapping)

    job_row = (
        await db.execute(
            text("SELECT id, lead_id, service_type FROM jobs WHERE client_id = :cid ORDER BY created_at DESC LIMIT 1"),
            {"cid": client_id},
        )
    ).first()
    job_id = int(job_row.id) if job_row else None
    lead_id = int(job_row.lead_id) if (job_row and job_row.lead_id) else None
    if not lead_id:
        l_row = (
            await db.execute(text("SELECT id FROM leads WHERE client_id = :cid ORDER BY created_at DESC LIMIT 1"), {"cid": client_id})
        ).first()
        if l_row:
            lead_id = int(l_row.id)

    tpl_key = (payload.templateKey or "combined_30_10").strip().lower()
    if tpl_key not in TEMPLATE_DEFAULTS:
        tpl_key = "combined_30_10"
    tpl_meta = TEMPLATE_DEFAULTS[tpl_key]
    warranty_type = (payload.warrantyType or tpl_meta["warranty_type"]).strip()
    years = int(payload.yearsDuration or tpl_meta["years"])

    start_dt = datetime.now(UTC).date()
    if payload.startDate:
        try:
            start_dt = datetime.fromisoformat(payload.startDate.replace("Z", "+00:00")).date()
        except ValueError:
            pass

    exp_dt = start_dt + timedelta(days=years * 365)
    warranty_number = await next_document_number(UnitOfWork(db), "warranty")
    if (await db.execute(text("SELECT 1 FROM warranties WHERE warranty_number = :wn"), {"wn": warranty_number})).first():
        warranty_number = f"{warranty_number}-{secrets.token_hex(2).upper()}"

    rep_name = (
        _clean_rep_name(payload.representativeName)
        or _clean_rep_name(user_sig.get("warranty_signer_name"))
        or _clean_rep_name(client.get("assigned_rep_name"))
        or _clean_rep_name(user.get("name"))
        or "Marc Sarellano"
    )
    rep_email = (payload.representativeEmail or client.get("assigned_rep_email") or "marc@riseuprac.com").strip()
    sig_type = (payload.signatureType or user_sig.get("warranty_signature_type") or "typed").strip().lower()
    sig_data = payload.signatureData if payload.signatureData is not None else user_sig.get("warranty_signature_data")
    if sig_type == "drawn" and not sig_data:
        sig_type = "typed"

    project_title = (
        payload.projectTitle
        or (job_row.service_type if job_row and job_row.service_type else None)
        or (f"{client.get('roof_type')} Roof Re-Layment & Underlayment System" if client.get("roof_type") else None)
        or "Tile Roof Re-Layment & Underlayment System"
    ).strip()
    material_subtitle = (payload.materialSubtitle or "WESTLAKE ROYAL™ TILESEAL™ HT UNDERLAYMENT").strip()
    coverage = (payload.coverageDetails or tpl_meta["coverage"]).strip()

    res = await db.execute(
        text(
            "INSERT INTO warranties (job_id, lead_id, client_id, warranty_number, warranty_type, template_key, "
            "project_title, material_subtitle, representative_name, representative_email, signature_type, signature_data, "
            "start_date, expiration_date, coverage_details, status, checkin_6mo_due, checkin_1yr_due, access_token) "
            "VALUES (:jid, :lid, :cid, :wnum, :wtype, :tkey, :ptitle, :msub, :rname, :remail, :stype, :sdata, "
            ":sdate, :edate, :cov, 'active', :c6, :c1, :token) RETURNING *"
        ),
        {
            "jid": job_id, "lid": lead_id, "cid": client_id, "wnum": warranty_number, "wtype": warranty_type,
            "tkey": tpl_key, "ptitle": project_title, "msub": material_subtitle, "rname": rep_name, "remail": rep_email,
            "stype": sig_type, "sdata": sig_data, "sdate": start_dt, "edate": exp_dt, "cov": coverage,
            "c6": start_dt + timedelta(days=182), "c1": start_dt + timedelta(days=365), "token": secrets.token_hex(16),
        },
    )
    war = dict(res.first()._mapping)

    client_ctx = {
        "name": payload.customerName or client.get("full_name") or "Valued Homeowner",
        "address": payload.propertyAddress or client.get("address") or "",
        "city": client.get("city") or "Oceanside",
        "zip": client.get("zip") or "92054",
        "email": payload.customerEmail or client.get("email") or "",
        "phone": payload.customerPhone or client.get("phone") or "",
    }
    if payload.propertyAddress:
        client_ctx["full_address"] = payload.propertyAddress

    pdf_bytes: bytes | None = None
    pdf_url: str | None = None
    try:
        pdf_bytes = await generate_warranty_pdf(war, client_ctx)
        pdf_url = save_warranty_pdf_file(warranty_number, pdf_bytes)
        await db.execute(text("UPDATE warranties SET pdf_url = :url, updated_at = NOW() WHERE id = :id"), {"url": pdf_url, "id": war["id"]})
        war["pdf_url"] = pdf_url
    except (SQLAlchemyError, OSError, ValueError, RuntimeError) as e:
        logger.warning(f"Warranty PDF render notice for {warranty_number}: {e}")

    staff_name = _clean_rep_name(user.get("name")) or rep_name
    await db.execute(
        text(
            "INSERT INTO activities (entity_type, entity_id, client_id, activity_type, title, description, performed_by, user_id, user_name) "
            "VALUES ('client', :cid, :cid, 'system', :title, :desc, :pby, :uid, :uname)"
        ),
        {
            "cid": client_id,
            "title": f"Warranty Certificate Issued: {warranty_number}",
            "desc": f"{warranty_type} ({material_subtitle}) issued by {rep_name}. Valid through {exp_dt.isoformat()}.",
            "pby": staff_name, "uid": user.get("id"), "uname": staff_name,
        },
    )

    email_result: dict[str, Any] | None = None
    target_email = (payload.customerEmail or client.get("email") or "").strip()
    if payload.sendNow and target_email:
        if not pdf_bytes:
            pdf_bytes = (await render_warranty_html(war, client_ctx)).encode("utf-8")
        email_result = await send_warranty_certificate_email(
            to_email=target_email, customer_name=client_ctx["name"], warranty_number=warranty_number,
            warranty_type=warranty_type, expiration_date=exp_dt.isoformat(),
            representative_name=rep_name, pdf_bytes=pdf_bytes, custom_message=payload.customMessage,
        )
        await db.execute(
            text("UPDATE warranties SET sent_at = NOW(), sent_to_email = :em, updated_at = NOW() WHERE id = :id"),
            {"em": target_email, "id": war["id"]},
        )
        war["sent_to_email"] = target_email
        war["sent_at"] = datetime.now(UTC).isoformat()
        await db.execute(
            text(
                "INSERT INTO activities (entity_type, entity_id, client_id, activity_type, title, description, performed_by, user_id, user_name) "
                "VALUES ('client', :cid, :cid, 'email', :title, :desc, :pby, :uid, :uname)"
            ),
            {
                "cid": client_id,
                "title": f"Warranty Certificate Sent ({warranty_number})",
                "desc": f"Dispatched via Email to {target_email} (SMS queued pending SMS gateway configuration).",
                "pby": staff_name, "uid": user.get("id"), "uname": staff_name,
            },
        )

    await db.commit()
    return {
        "ok": True, "warranty": war, "pdfUrl": pdf_url, "emailResult": email_result,
        "smsStatus": "queued_pending_provider" if payload.sendNow else None,
    }


async def render_or_get_warranty_pdf(
    db: AsyncSession, warranty_id: int, *, force_bytes: bool = False
) -> tuple[dict[str, Any], str, bytes | None]:
    war, client = await load_warranty_and_client(db, warranty_id)
    pdf_url = war.get("pdf_url")
    if pdf_url and not force_bytes:
        disk_path = os.path.join(STATIC_DIR, pdf_url.lstrip("/").replace("static/", "", 1))
        if os.path.exists(disk_path):
            return war, pdf_url, None

    pdf_bytes = await generate_warranty_pdf(war, client)
    pdf_url = save_warranty_pdf_file(war["warranty_number"], pdf_bytes)
    await db.execute(text("UPDATE warranties SET pdf_url = :url, updated_at = NOW() WHERE id = :id"), {"url": pdf_url, "id": warranty_id})
    await db.commit()
    return war, pdf_url, pdf_bytes


async def send_existing_warranty_certificate(
    db: AsyncSession, warranty_id: int, payload: Any, user: dict[str, Any]
) -> dict[str, Any]:
    war, client = await load_warranty_and_client(db, warranty_id)
    target_email = (payload.customerEmail or war.get("sent_to_email") or client.get("email") or "").strip()
    if not target_email or target_email.lower() == "no email":
        raise HTTPException(status_code=400, detail="Client email address is required to send the warranty certificate.")

    customer_name = (payload.customerName or client.get("full_name") or "Valued Homeowner").strip()
    pdf_bytes: bytes | None = None
    pdf_url = war.get("pdf_url")
    if pdf_url:
        disk_path = os.path.join(STATIC_DIR, pdf_url.lstrip("/").replace("static/", "", 1))
        if os.path.exists(disk_path):
            with open(disk_path, "rb") as f:
                pdf_bytes = f.read()

    if not pdf_bytes:
        try:
            pdf_bytes = await generate_warranty_pdf(war, client)
            pdf_url = save_warranty_pdf_file(war["warranty_number"], pdf_bytes)
        except (OSError, ValueError, RuntimeError):
            pdf_bytes = (await render_warranty_html(war, client)).encode("utf-8")

    email_result = await send_warranty_certificate_email(
        to_email=target_email, customer_name=customer_name, warranty_number=war["warranty_number"],
        warranty_type=war["warranty_type"], expiration_date=str(war.get("expiration_date") or ""),
        representative_name=war.get("representative_name") or "Marc Sarellano",
        pdf_bytes=pdf_bytes, custom_message=payload.customMessage,
    )
    await db.execute(
        text("UPDATE warranties SET pdf_url = COALESCE(:url, pdf_url), sent_at = NOW(), sent_to_email = :em, updated_at = NOW() WHERE id = :id"),
        {"url": pdf_url, "em": target_email, "id": warranty_id},
    )
    if war.get("client_id"):
        staff_name = _clean_rep_name(user.get("name")) or war.get("representative_name") or "Marc Sarellano"
        await db.execute(
            text(
                "INSERT INTO activities (entity_type, entity_id, client_id, activity_type, title, description, performed_by, user_id, user_name) "
                "VALUES ('client', :cid, :cid, 'email', :title, :desc, :pby, :uid, :uname)"
            ),
            {
                "cid": war["client_id"],
                "title": f"Warranty Certificate Sent ({war['warranty_number']})",
                "desc": f"Dispatched via Email to {target_email} (SMS queued pending SMS gateway configuration).",
                "pby": staff_name, "uid": user.get("id"), "uname": staff_name,
            },
        )
    await db.commit()
    return {
        "ok": True,
        "message": f"Warranty certificate {war['warranty_number']} sent to {target_email}",
        "emailResult": email_result,
        "smsStatus": "queued_pending_provider",
        "pdfUrl": pdf_url,
    }
