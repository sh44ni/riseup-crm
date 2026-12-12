"""
Default proposal data and Invoice PDF rendering service.
Extracted from `app/services/pdf_generator.py` for modularity.
"""
import base64
import os
import secrets
from datetime import datetime
from typing import Any

from jinja2 import Environment, FileSystemLoader

STATIC_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "static"))
INVOICE_TEMPLATES_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "templates", "invoices"))
INVOICE_UPLOADS_DIR = os.path.join(STATIC_DIR, "uploads", "invoices")
os.makedirs(INVOICE_UPLOADS_DIR, exist_ok=True)

DEFAULT_HOUSE_IMAGE = "https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=800&q=80"
DEFAULT_UNDERLAYMENT_IMAGE = "/static/images/estimates/underlayment_roll.jpg"
DEFAULT_PRESSURE_WASHER_IMAGE = "/static/images/estimates/pressure_washer.jpg"

DEFAULT_PROPOSAL_DATA: dict[str, Any] = {
    "proposal_date": datetime.now().strftime("%m/%d/%Y"),
    "customer_name": "",
    "customer_address": "",
    "customer_city": "",
    "roof_squares": 25.0,
    "roof_pitch": "4:12 Pitch",
    "stories": "1 Story",
    "hero_photo_url": DEFAULT_HOUSE_IMAGE,
    "option_a": {
        "title": "TILE ROOF LIFT & RELAY",
        "subtitle": "REUSE EXISTING TILES",
        "lock_in_price": 26870,
        "standard_price": 31500,
        "warranty": "10 YEAR WORKMANSHIP | 30 YEAR MANUFACTURER",
        "scope_items": [
            "Remove and carefully stage existing roof tiles for reuse.",
            "Remove and dispose of existing underlayment.",
            "Inspect decking and replace up to 3 sheets of plywood as needed.",
            "Install new tile roof underlayment.",
            "Install new flashings, drip edge metal, valley metals, and other necessary metals.",
            "Reinstall existing roof tiles.",
            "Replace broken or unusable tiles up to 10% of existing tiles.",
            "Reseal all roof vents and penetrations.",
            "Paint vent components to match existing tile color.",
            "Clean up and remove all debris.",
            "Final inspection and quality walkthrough.",
        ],
    },
    "option_b": {
        "title": "COMPLETE NEW TILE ROOF SYSTEM",
        "subtitle": "100% NEW TILE INSTALLATION",
        "lock_in_price": 32410,
        "standard_price": 37200,
        "warranty": "10 YEAR WORKMANSHIP | 30 YEAR MANUFACTURER",
        "scope_items": [
            "Remove and dispose of 100% of existing roof tiles.",
            "Remove and dispose of existing underlayment.",
            "Inspect decking and replace up to 4 sheets of plywood as needed.",
            "Install new tile roof underlayment.",
            "Install new flashings, drip edge metal, valley metals, and other necessary metals.",
            "Install 100% brand-new roof tiles (homeowner to select style & color).",
            "Properly install and secure new tile roofing system.",
            "Reseal all roof vents and penetrations.",
            "Paint vent components to match new tile color.",
            "Clean up and remove all debris.",
            "Final inspection and quality walkthrough.",
        ],
    },
    "addon_1": {
        "title": "PREMIUM PSU / PEEL-AND-STICK (TILESEAL) UNDERLAYMENT UPGRADE",
        "description": "Upgrade the standard underlayment to a premium self-adhered peel-and-stick system, such as TileSeal or approved equivalent. Provides a fully adhered secondary water-resistant barrier and improved sealing around fastener penetrations.",
        "price": 2000,
        "image_url": DEFAULT_UNDERLAYMENT_IMAGE,
    },
    "addon_2": {
        "title": "PRESSURE WASHING ADD-ON",
        "description": "Professional soft wash of roof tiles, exterior surfaces, walkways, and driveway to remove dirt, mold, mildew, and algae.",
        "price": 3500,
        "image_url": DEFAULT_PRESSURE_WASHER_IMAGE,
    },
}


def merge_proposal_defaults(user_data: dict[str, Any]) -> dict[str, Any]:
    merged = dict(DEFAULT_PROPOSAL_DATA)
    if not user_data:
        return merged
    for key, val in user_data.items():
        if isinstance(val, dict) and key in merged and isinstance(merged[key], dict):
            sub_merged = dict(merged[key])
            sub_merged.update(val)
            merged[key] = sub_merged
        else:
            merged[key] = val
    return merged


def _format_price(value: Any) -> str:
    try:
        if value is None or value == "" or "Undefined" in type(value).__name__:
            return "$0"
        if isinstance(value, str):
            value = value.strip().replace("$", "").replace(",", "")
        if not value:
            return "$0"
        v = float(value)
        sign = "-" if v < 0 else ""
        v = abs(v)
        if v == int(v):
            return f"{sign}${int(v):,}"
        return f"{sign}${v:,.2f}"
    except (ValueError, TypeError):
        return "$0"


invoice_jinja_env = Environment(loader=FileSystemLoader(INVOICE_TEMPLATES_DIR), autoescape=True)
invoice_jinja_env.filters["format_price"] = _format_price


def get_invoice_logo_data_uri() -> str:
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
    candidates = [
        os.path.join(repo_root, "crm", "public", "logo.svg"),
        os.path.join(repo_root, "branding2.0", "logo_logo_for_estimates.svg"),
        os.path.join(repo_root, "branding2.0", "logo_logo_for_light_bg.svg"),
        os.path.join(STATIC_DIR, "images", "estimates", "riseup_arch_logo.svg"),
        os.path.join(repo_root, "branding2.0", "logo.svg"),
    ]
    for p in candidates:
        if os.path.exists(p):
            with open(p, "rb") as f:
                b64 = base64.b64encode(f.read()).decode("utf-8")
            return f"data:image/svg+xml;base64,{b64}"
    return ""


async def render_invoice_html(invoice_data: dict[str, Any], client_data: dict[str, Any] | None = None) -> str:
    template = invoice_jinja_env.get_template("invoice_template.html")
    logo_data_uri = get_invoice_logo_data_uri()
    client = client_data or invoice_data.get("client") or {}
    return template.render(
        invoice=invoice_data,
        client=client,
        logo_data_uri=logo_data_uri,
    )


import re


def _embed_fonts_as_data_uris(html: str) -> str:
    """Replace @font-face url() references with inline base64 data URIs."""
    def repl(m):
        font_path = m.group(1).strip("'\"")
        clean_path = font_path.lstrip("/")
        full_path = os.path.join(STATIC_DIR, clean_path.replace("static/", "", 1) if clean_path.startswith("static/") else clean_path)
        if os.path.exists(full_path):
            with open(full_path, "rb") as f:
                b64 = base64.b64encode(f.read()).decode("utf-8")
            return f"url('data:font/woff2;charset=utf-8;base64,{b64}')"
        return m.group(0)
    return re.sub(r"url\(([^)]+\.woff2)\)", repl, html)


def _split_address(addr: str):
    if not addr:
        return ("", "")
    if "\n" in addr:
        parts = addr.split("\n", 1)
        return (parts[0].strip(), parts[1].strip())
    parts = [p.strip() for p in addr.split(",") if p.strip()]
    if len(parts) >= 3:
        return (", ".join(parts[:-1]) + ",", parts[-1])
    if len(parts) == 2:
        return (parts[0] + ",", parts[1])
    return (addr, "")


def _extract_warranties(chips) -> tuple:
    work, mfg = "30 YEAR", "30 YEAR"
    if not chips or not isinstance(chips, list):
        return (work, mfg)
    for c in chips:
        s = str(c).upper()
        if "WORKMANSHIP" in s or "LABOR" in s:
            val = re.sub(r"\s*(WORKMANSHIP|LABOR).*", "", s).strip()
            work = val if ("YEAR" in val or "YR" in val) else f"{val} YEAR" if val else "30 YEAR"
        elif "MANUFACTURER" in s or "MFG" in s or "MATERIAL" in s:
            val = re.sub(r"\s*(MANUFACTURER|MFG|MATERIAL).*", "", s).strip()
            mfg = val if ("YEAR" in val or "YR" in val) else f"{val} YEAR" if val else "30 YEAR"
    return (work, mfg)


def save_invoice_pdf_file(invoice_number: str, pdf_bytes: bytes) -> str:
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    clean_id = str(invoice_number).replace("/", "_").replace("\\", "_").replace(" ", "_")
    filename = f"Invoice_{clean_id}_{timestamp}_{secrets.token_urlsafe(12)}.pdf"
    file_path = os.path.join(INVOICE_UPLOADS_DIR, filename)
    with open(file_path, "wb") as f:
        f.write(pdf_bytes)
    return f"/static/uploads/invoices/{filename}"
