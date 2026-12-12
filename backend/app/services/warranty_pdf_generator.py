"""
Branded Warranty Certificate HTML/PDF rendering and email delivery service.
"""
import asyncio
import base64
import html
import os
import secrets
from datetime import datetime
from typing import Any

import httpx
from jinja2 import Environment, FileSystemLoader

from app.core.config import settings
from app.services.invoice_pdf_generator import get_invoice_logo_data_uri
from app.services.pdf_generator import _PDF_EXECUTOR, _get_pdf_semaphore, _sync_generate_pdf_worker

STATIC_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "static"))
WARRANTY_TEMPLATES_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "templates", "warranties"))
WARRANTY_UPLOADS_DIR = os.path.join(STATIC_DIR, "uploads", "warranties")
os.makedirs(WARRANTY_UPLOADS_DIR, exist_ok=True)

warranty_jinja_env = Environment(loader=FileSystemLoader(WARRANTY_TEMPLATES_DIR), autoescape=True)

RESEND_API_URL = "https://api.resend.com/emails"


def _format_display_date(raw_date: Any) -> str:
    if not raw_date:
        return datetime.now().strftime("%m/%d/%Y")
    s = str(raw_date).strip()
    try:
        if "T" in s:
            dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        else:
            dt = datetime.strptime(s[:10], "%Y-%m-%d")
        return dt.strftime("%m/%d/%Y")
    except (ValueError, TypeError):
        return s


async def render_warranty_html(warranty_data: dict[str, Any], client_data: dict[str, Any] | None = None) -> str:
    template = warranty_jinja_env.get_template("combined_30_10_template.html")
    logo_data_uri = get_invoice_logo_data_uri()
    client = dict(client_data or warranty_data.get("client") or {})

    addr_parts = [
        str(client.get("address") or "").strip(),
        str(client.get("city") or "").strip(),
    ]
    zip_str = str(client.get("zip") or "").strip()
    base_addr = ", ".join([p for p in addr_parts if p and p.lower() != "address pending"])
    if base_addr and zip_str:
        full_address = f"{base_addr}, CA {zip_str}" if "CA" not in base_addr else f"{base_addr} {zip_str}"
    else:
        full_address = base_addr or zip_str or "San Diego County, CA"

    client["name"] = client.get("name") or client.get("full_name") or "Valued Homeowner"
    client["full_address"] = client.get("full_address") or full_address

    w = dict(warranty_data)
    w["start_date_formatted"] = _format_display_date(w.get("start_date"))
    w["expiration_date_formatted"] = _format_display_date(w.get("expiration_date"))
    subtitle = str(w.get("material_subtitle") or "WESTLAKE ROYAL™ TILESEAL™ HT UNDERLAYMENT").strip()
    w["material_subtitle"] = subtitle.upper()
    w["material_subtitle_inline"] = (
        "Westlake Royal™ TileSeal™ HT Underlayment"
        if "WESTLAKE" in subtitle.upper()
        else subtitle.title()
    )

    return template.render(
        warranty=w,
        client=client,
        logo_data_uri=logo_data_uri,
    )


async def generate_warranty_pdf(warranty_data: dict[str, Any], client_data: dict[str, Any] | None = None) -> bytes:
    """Renders high-fidelity Letter PDF for a warranty certificate using Playwright headless Chromium."""
    html_content = await render_warranty_html(warranty_data, client_data)
    sem = _get_pdf_semaphore()
    async with sem:
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(
            _PDF_EXECUTOR,
            lambda: _sync_generate_pdf_worker(html_content),
        )


def save_warranty_pdf_file(warranty_number: str, pdf_bytes: bytes) -> str:
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    clean_id = str(warranty_number).replace("/", "_").replace("\\", "_").replace(" ", "_")
    filename = f"Warranty_{clean_id}_{timestamp}_{secrets.token_urlsafe(10)}.pdf"
    file_path = os.path.join(WARRANTY_UPLOADS_DIR, filename)
    with open(file_path, "wb") as f:
        f.write(pdf_bytes)
    return f"/static/uploads/warranties/{filename}"


async def send_warranty_certificate_email(
    to_email: str,
    customer_name: str,
    warranty_number: str,
    warranty_type: str,
    expiration_date: str,
    representative_name: str,
    pdf_bytes: bytes,
    pdf_filename: str | None = None,
    custom_message: str | None = None,
    api_key: str | None = None,
) -> dict[str, Any]:
    """Sends a branded Warranty Certificate email with the official PDF attached via Resend."""
    key = api_key or getattr(settings, "RESEND_API_KEY", "") or os.environ.get("RESEND_API_KEY", "")
    if not key:
        return {
            "success": False,
            "missing_key": True,
            "error": "Resend API key is not configured in server environment (RESEND_API_KEY).",
            "recipient": to_email,
        }

    cust = html.escape(str(customer_name or "Valued Homeowner"))
    wnum = html.escape(str(warranty_number or ""))
    wtype = html.escape(str(warranty_type or "30-Year Material & 10-Year Workmanship Warranty"))
    exp_str = html.escape(_format_display_date(expiration_date))
    rep_str = html.escape(str(representative_name or "Marc Sarellano"))
    clean_msg = html.escape(str(custom_message.strip())) if custom_message and custom_message.strip() else ""

    if not pdf_filename:
        pdf_filename = f"RiseUp_Roofing_Warranty_{wnum}.pdf"
    else:
        pdf_filename = html.escape(str(pdf_filename))

    subject = f"Your Official Roofing Warranty Certificate ({wnum}) - Rise Up Roofing & Construction"
    encoded_pdf = base64.b64encode(pdf_bytes).decode("utf-8")

    custom_note_html = ""
    if clean_msg:
        custom_note_html = f"""
        <div style="background-color: #f8fafc; border-left: 4px solid #0284c7; padding: 14px 18px; margin: 20px 0; border-radius: 4px; color: #334155; font-size: 14px;">
          {clean_msg}
        </div>
        """

    html_body = f"""
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>{subject}</title>
    </head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #0f172a; margin: 0; padding: 24px; background-color: #f1f5f9;">
      <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;">
        <div style="background: linear-gradient(135deg, #091b36 0%, #0c4a6e 100%); padding: 30px 36px; text-align: left; border-bottom: 3px solid #f59e0b;">
          <div style="font-size: 22px; font-weight: 900; color: #ffffff; letter-spacing: 0.5px;">RISE UP ROOFING &amp; CONSTRUCTION</div>
          <div style="font-size: 11px; font-weight: 700; color: #38bdf8; letter-spacing: 1.2px; text-transform: uppercase; margin-top: 4px;">
            OFFICIAL WARRANTY CERTIFICATE &bull; CSLB #1096492 (B / C39 / C46)
          </div>
        </div>

        <div style="padding: 32px 36px 28px 36px;">
          <h2 style="font-size: 20px; font-weight: 800; color: #091b36; margin-top: 0; margin-bottom: 8px;">
            {wtype}
          </h2>
          <p style="font-size: 14.5px; color: #334155; margin-top: 0; margin-bottom: 18px;">
            Dear <strong>{cust}</strong>,
          </p>
          <p style="font-size: 14px; color: #475569; margin-bottom: 22px;">
            Thank you for choosing <strong>Rise Up Roofing &amp; Construction</strong>. Your official signed Warranty Certificate is attached to this email as a high-resolution PDF for your permanent home records.
          </p>

          <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 22px; margin-bottom: 22px;">
            <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
              <tr>
                <td style="color: #64748b; padding: 5px 0;">Certificate Number:</td>
                <td style="text-align: right; font-weight: 800; color: #091b36; font-family: monospace;">{wnum}</td>
              </tr>
              <tr>
                <td style="color: #64748b; padding: 5px 0;">Coverage Protection:</td>
                <td style="text-align: right; font-weight: 700; color: #0284c7;">{wtype}</td>
              </tr>
              <tr>
                <td style="color: #64748b; padding: 5px 0;">Coverage Valid Through:</td>
                <td style="text-align: right; font-weight: 700; color: #059669;">{exp_str}</td>
              </tr>
              <tr>
                <td style="color: #64748b; padding: 5px 0;">Authorized Representative:</td>
                <td style="text-align: right; font-weight: 700; color: #0f172a;">{rep_str}</td>
              </tr>
            </table>
          </div>

          {custom_note_html}

          <p style="font-size: 13.5px; color: #475569; margin-top: 20px; margin-bottom: 0;">
            We proudly stand behind our work. If you ever have any questions or need assistance, please contact our office at <strong>(760) 622-1230</strong>.
          </p>
        </div>

        <div style="background-color: #091b36; padding: 18px 36px; font-size: 11.5px; color: #cbd5e1; text-align: left;">
          <strong style="color: #ffffff;">Rise Up Roofing &amp; Construction, Inc.</strong><br>
          2182 S El Camino Real, Ste 202, Oceanside, CA 92054 &bull; CSLB #1096492<br>
          Phone: (760) 622-1230 &bull; Website: <a href="https://riseuprac.com" style="color: #38bdf8; text-decoration: none;">riseuprac.com</a>
        </div>
      </div>
    </body>
    </html>
    """

    from_email = getattr(settings, "RESEND_FROM_EMAIL", "Rise Up Roofing <estimates@riseuprac.com>")
    payload = {
        "from": from_email,
        "to": [to_email],
        "subject": subject,
        "html": html_body,
        "attachments": [{"filename": pdf_filename, "content": encoded_pdf}],
    }
    headers = {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=25.0) as http_client:
            resp = await http_client.post(RESEND_API_URL, json=payload, headers=headers)
            if resp.status_code in (200, 201):
                return {"success": True, "data": resp.json(), "recipient": to_email, "filename": pdf_filename}
            return {"success": False, "status_code": resp.status_code, "error": resp.text, "recipient": to_email}
    except Exception as e:
        return {"success": False, "error": str(e), "recipient": to_email}
