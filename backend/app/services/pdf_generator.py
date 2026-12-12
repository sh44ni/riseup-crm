import base64
import os
import secrets
from datetime import datetime
from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader

from app.core.logger import get_logger

TEMPLATES_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "templates", "estimates"))
STATIC_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "static"))
STATIC_UPLOADS_DIR = os.path.join(STATIC_DIR, "uploads", "estimates")

os.makedirs(STATIC_UPLOADS_DIR, exist_ok=True)

jinja_env = Environment(loader=FileSystemLoader(TEMPLATES_DIR), autoescape=True)

from app.services.invoice_pdf_generator import (
    DEFAULT_HOUSE_IMAGE,
    DEFAULT_PRESSURE_WASHER_IMAGE,
    DEFAULT_PROPOSAL_DATA as DEFAULT_PROPOSAL_DATA,
    DEFAULT_UNDERLAYMENT_IMAGE,
    INVOICE_TEMPLATES_DIR as INVOICE_TEMPLATES_DIR,
    INVOICE_UPLOADS_DIR as INVOICE_UPLOADS_DIR,
    _format_price,
    get_invoice_logo_data_uri as get_invoice_logo_data_uri,
    merge_proposal_defaults,
    render_invoice_html as render_invoice_html,
    save_invoice_pdf_file as save_invoice_pdf_file,
)

jinja_env.filters['format_price'] = _format_price

import mimetypes


def _to_data_uri(path_or_url: str) -> str:
    if not path_or_url:
        return path_or_url
    if path_or_url.startswith("data:") or path_or_url.startswith("http://") or path_or_url.startswith("https://"):
        return path_or_url
    
    clean = path_or_url.lstrip("/")
    real_static_dir = os.path.realpath(STATIC_DIR)
    candidate_paths = [
        os.path.join(STATIC_DIR, clean.replace("static/", "", 1) if clean.startswith("static/") else clean),
        os.path.join(STATIC_DIR, "images", "estimates", os.path.basename(clean)),
        os.path.join(STATIC_DIR, clean),
    ]
    for p in candidate_paths:
        resolved_p = os.path.realpath(p)
        if Path(resolved_p).is_relative_to(real_static_dir) and os.path.isfile(resolved_p):
            mime, _ = mimetypes.guess_type(resolved_p)
            mime = mime or "image/jpeg"
            try:
                with open(resolved_p, "rb") as f:
                    b64 = base64.b64encode(f.read()).decode("utf-8")
                return f"data:{mime};base64,{b64}"
            except OSError:
                pass
    return path_or_url


TEMPLATE_MAP = {
    "multi_option_proposal": "multi_option_proposal.html",
    "standard_roofing_estimate": "standard_roofing_estimate.html",
    "two_options_estimate": "two_options_estimate.html",
}

async def render_proposal_html(proposal_data: dict[str, Any], template_key: str = "multi_option_proposal") -> str:
    from app.services.estimate_template_registry import require_renderable_template
    from app.services.estimate_document_formats import require_legacy_estimate_payload

    require_legacy_estimate_payload(proposal_data, template_key)
    template_key = require_renderable_template(template_key)
    if template_key == "two_options_estimate":
        return await render_two_options_html(proposal_data, settings={}, for_preview=False)

    if template_key not in TEMPLATE_MAP:
        from app.services.reference_estimate_renderer import render_reference_html

        return render_reference_html(proposal_data, validate_final=True)

    merged = merge_proposal_defaults(proposal_data)
    
    # Process Photos 1, 2, and 3 into data URIs for 100% offline self-contained PDF rendering
    if merged.get("hero_photo_url"):
        merged["hero_photo_url"] = _to_data_uri(merged["hero_photo_url"])
        
    if "addon_1" in merged and isinstance(merged["addon_1"], dict):
        img_val = merged["addon_1"].get("image_url") or merged["addon_1"].get("imageUrl") or DEFAULT_UNDERLAYMENT_IMAGE
        merged["addon_1"]["image_url"] = _to_data_uri(img_val)
        merged["addon_1"]["imageUrl"] = merged["addon_1"]["image_url"]
        
    if "addon_2" in merged and isinstance(merged["addon_2"], dict):
        img_val = merged["addon_2"].get("image_url") or merged["addon_2"].get("imageUrl") or DEFAULT_PRESSURE_WASHER_IMAGE
        merged["addon_2"]["image_url"] = _to_data_uri(img_val)
        merged["addon_2"]["imageUrl"] = merged["addon_2"]["image_url"]

    template_file = TEMPLATE_MAP[template_key]
    template = jinja_env.get_template(template_file)
    return template.render(proposal=merged)


from app.services.estimate_caps import (
    DEFAULT_ADDON_1,
    DEFAULT_ADDON_2,
    DEFAULT_PLAN_A,
    DEFAULT_PLAN_B,
    DEFAULT_PRICING,
)
from app.services.invoice_pdf_generator import (  # noqa: F401
    _embed_fonts_as_data_uris,
    _extract_warranties,
    _split_address,
)


def build_two_options_context(proposal_data: dict, db_settings: dict) -> dict:
    company = db_settings.get("company_profile", {})
    if not isinstance(company, dict):
        company = {}
        
    proposal_data = proposal_data or {}
    
    # 1. Company
    company_name = company.get('dba') or company.get('legalName') or 'Rise Up Roofing & Construction'
    raw_comp_addr = company.get('hqAddress') or '2182 S El Camino Real, Ste 202, Oceanside, CA 92054'
    comp_addr1, comp_addr2 = _split_address(raw_comp_addr)
    company_phone = company.get('publicPhone') or '(760) 622-1230'
    company_email = company.get('primaryEmail') or 'marc@riseuprac.com'
    company_website = company.get('websiteUrl') or 'https://riseuprac.com'
    
    # Logo Data URI
    logo_data_uri = ""
    REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
    logo_candidates = [
        os.path.join(REPO_ROOT, 'branding2.0', 'logo_logo_for_estimates.svg'),
        os.path.join(REPO_ROOT, 'branding2.0', 'logo_for_estimates.svg'),
        os.path.join(REPO_ROOT, 'branding', 'logo_logo_for_estimates.svg'),
        os.path.join(REPO_ROOT, 'branding', 'logo_for_estimates.svg'),
        os.path.join(REPO_ROOT, 'crm', 'public', 'logo.svg'),
        os.path.join(STATIC_DIR, 'images', 'estimates', 'riseup_arch_logo.svg'),
        os.path.join(REPO_ROOT, 'branding2.0', 'logo_logo_for_light_bg.svg'),
        os.path.join(STATIC_DIR, 'images', 'logo.svg')
    ]
    for lp in logo_candidates:
        if os.path.exists(lp):
            with open(lp, "rb") as f:
                b64 = base64.b64encode(f.read()).decode("utf-8")
            logo_data_uri = f"data:image/svg+xml;base64,{b64}"
            break
            
    # 2. Date
    raw_date = proposal_data.get("proposalDate") or proposal_data.get("proposal_date")
    if raw_date:
        try:
            if "T" in str(raw_date):
                dt = datetime.fromisoformat(str(raw_date).replace("Z", "+00:00"))
            else:
                dt = datetime.strptime(str(raw_date)[:10], "%Y-%m-%d")
            proposal_date = f"{dt.month}/{dt.day}/{dt.year}"
        except (ValueError, TypeError):
            proposal_date = str(raw_date)
    else:
        now = datetime.now()
        proposal_date = f"{now.month}/{now.day}/{now.year}"
        
    # 3. Client Details
    client = proposal_data.get("client") or {}
    raw_client_addr = (
        client.get("property") or client.get("address") or proposal_data.get("customer_address") or ""
    ).strip()
    cust_city = (client.get("city") or proposal_data.get("customer_city") or "").strip()
    if raw_client_addr and cust_city and cust_city.lower() not in raw_client_addr.lower():
        full_addr_str = f"{raw_client_addr}, {cust_city}"
    else:
        full_addr_str = raw_client_addr or cust_city

    client_addr1, client_addr2 = _split_address(full_addr_str) if full_addr_str else ("[Address Pending]", "")
    raw_phone = client.get("phone") or proposal_data.get("customer_phone")
    client_phone = str(raw_phone).strip() if raw_phone else "[Phone Pending]"
    raw_email = client.get("email") or proposal_data.get("customer_email")
    client_email = str(raw_email).strip() if raw_email else "[Email Pending]"
    
    # 4. Photos
    photo1_raw = proposal_data.get("photo1")
    photo1_x, photo1_y, photo1_zoom = 0, 0, 1.0
    if isinstance(photo1_raw, dict):
        photo1_url = photo1_raw.get("url") or DEFAULT_HOUSE_IMAGE
        photo1_x = photo1_raw.get("x") if photo1_raw.get("x") is not None else photo1_raw.get("position", {}).get("x", 0)
        photo1_y = photo1_raw.get("y") if photo1_raw.get("y") is not None else photo1_raw.get("position", {}).get("y", 0)
        photo1_zoom = photo1_raw.get("zoom") or 1.0
    elif isinstance(photo1_raw, str) and photo1_raw:
        photo1_url = photo1_raw
    else:
        photo1_url = proposal_data.get("hero_photo_url") or DEFAULT_HOUSE_IMAGE
    hero_photo_url = _to_data_uri(photo1_url)
    
    photo2_raw = proposal_data.get("photo2") or {}
    photo2_x, photo2_y, photo2_zoom = 0, 0, 1.0
    if isinstance(photo2_raw, dict) and photo2_raw.get("mode") == "upload" and photo2_raw.get("asset", {}).get("url"):
        asset = photo2_raw.get("asset") or {}
        page2_photo_url = _to_data_uri(asset.get("url"))
        photo2_x = asset.get("x") if asset.get("x") is not None else asset.get("position", {}).get("x", 0)
        photo2_y = asset.get("y") if asset.get("y") is not None else asset.get("position", {}).get("y", 0)
        photo2_zoom = asset.get("zoom") or 1.0
    elif isinstance(photo2_raw, str) and photo2_raw:
        page2_photo_url = _to_data_uri(photo2_raw)
    else:
        page2_photo_url, photo2_x, photo2_y, photo2_zoom = hero_photo_url, photo1_x, photo1_y, photo1_zoom
        
    # 5. Plans A & B
    plans_list = proposal_data.get("plans") or []
    plan_a_raw = plans_list[0] if len(plans_list) > 0 else (proposal_data.get("plan_a") or proposal_data.get("option_a") or {})
    plan_b_raw = plans_list[1] if len(plans_list) > 1 else (proposal_data.get("plan_b") or proposal_data.get("option_b") or {})
    
    w_work_a, w_mfg_a = _extract_warranties(plan_a_raw.get("warrantyChips") or plan_a_raw.get("warranty_chips"))
    w_work_b, w_mfg_b = _extract_warranties(plan_b_raw.get("warrantyChips") or plan_b_raw.get("warranty_chips"))

    plan_a = {
        "letter": "A",
        "name": plan_a_raw.get("name") or plan_a_raw.get("title") or DEFAULT_PLAN_A["name"],
        "subtitle": plan_a_raw.get("subtitle") or DEFAULT_PLAN_A["subtitle"],
        "price_badge_label": plan_a_raw.get("priceBadgeLabel") or plan_a_raw.get("price_badge_label") or DEFAULT_PLAN_A["price_badge_label"],
        "price": plan_a_raw.get("price") if plan_a_raw.get("price") is not None else (plan_a_raw.get("lock_in_price") if plan_a_raw.get("lock_in_price") is not None else DEFAULT_PLAN_A["price"]),
        "scope_items": plan_a_raw.get("scopeItems") or plan_a_raw.get("scope_items") or DEFAULT_PLAN_A["scope_items"],
        "warranty_workmanship": w_work_a,
        "warranty_manufacturer": w_mfg_a,
    }
    plan_b = {
        "letter": "B",
        "name": plan_b_raw.get("name") or plan_b_raw.get("title") or DEFAULT_PLAN_B["name"],
        "subtitle": plan_b_raw.get("subtitle") or DEFAULT_PLAN_B["subtitle"],
        "price_badge_label": plan_b_raw.get("priceBadgeLabel") or plan_b_raw.get("price_badge_label") or DEFAULT_PLAN_B["price_badge_label"],
        "price": plan_b_raw.get("price") if plan_b_raw.get("price") is not None else (plan_b_raw.get("lock_in_price") if plan_b_raw.get("lock_in_price") is not None else DEFAULT_PLAN_B["price"]),
        "scope_items": plan_b_raw.get("scopeItems") or plan_b_raw.get("scope_items") or DEFAULT_PLAN_B["scope_items"],
        "warranty_workmanship": w_work_b,
        "warranty_manufacturer": w_mfg_b,
    }
    
    # 6. Addons
    addons_list = proposal_data.get("addons") or []
    addon1_raw = addons_list[0] if len(addons_list) > 0 else (proposal_data.get("addon_1") or {})
    addon2_raw = addons_list[1] if len(addons_list) > 1 else (proposal_data.get("addon_2") or {})
    
    def _resolve_addon_image(addon_raw, default_image):
        icon_mode = addon_raw.get("iconMode") or "builtin"
        uploaded = addon_raw.get("uploadedImage")
        if icon_mode == "upload" and isinstance(uploaded, dict) and uploaded.get("url"):
            return _to_data_uri(uploaded["url"])
        legacy_url = addon_raw.get("image_url") or addon_raw.get("imageUrl")
        return _to_data_uri(legacy_url) if legacy_url else _to_data_uri(default_image)

    addon_1 = {
        "title": addon1_raw.get("title") or DEFAULT_ADDON_1["title"],
        "description": addon1_raw.get("description") or DEFAULT_ADDON_1["description"],
        "price": addon1_raw.get("price") if addon1_raw.get("price") is not None else DEFAULT_ADDON_1["price"],
        "price_prefix": addon1_raw.get("pricePrefix") if addon1_raw.get("pricePrefix") is not None else (addon1_raw.get("price_prefix") if addon1_raw.get("price_prefix") is not None else DEFAULT_ADDON_1.get("price_prefix", "+")),
        "image_url": _resolve_addon_image(addon1_raw, DEFAULT_UNDERLAYMENT_IMAGE),
    }
    addon_2 = {
        "title": addon2_raw.get("title") or DEFAULT_ADDON_2["title"],
        "description": addon2_raw.get("description") or DEFAULT_ADDON_2["description"],
        "price": addon2_raw.get("price") if addon2_raw.get("price") is not None else DEFAULT_ADDON_2["price"],
        "price_prefix": addon2_raw.get("pricePrefix") if addon2_raw.get("pricePrefix") is not None else (addon2_raw.get("price_prefix") if addon2_raw.get("price_prefix") is not None else DEFAULT_ADDON_2.get("price_prefix", "")),
        "image_url": _resolve_addon_image(addon2_raw, DEFAULT_PRESSURE_WASHER_IMAGE),
    }
    
    # 7. Pricing
    pricing_raw = proposal_data.get("pricing") or {}
    std_prices = pricing_raw.get("standardPrices") or pricing_raw.get("standard_prices") or DEFAULT_PRICING["standard_prices"]
    std_a = std_prices[0] if isinstance(std_prices, (list, tuple)) and len(std_prices) > 0 else 31500
    std_b = std_prices[1] if isinstance(std_prices, (list, tuple)) and len(std_prices) > 1 else 37200
    pricing = {
        "lock_in_days": pricing_raw.get("lockInDays") or pricing_raw.get("lock_in_days") or DEFAULT_PRICING["lock_in_days"],
        "standard_price_a": pricing_raw.get("standard_price_a") or std_a,
        "standard_price_b": pricing_raw.get("standard_price_b") or std_b,
        "important_note": pricing_raw.get("importantNote") or pricing_raw.get("important_note") or DEFAULT_PRICING["important_note"],
        "valid_days": pricing_raw.get("validDays") or pricing_raw.get("valid_days") or 30,
    }
    
    proposal_dict = {
        "company_name": company_name, "company_address": raw_comp_addr,
        "company_address_1": comp_addr1, "company_address_2": comp_addr2,
        "company_phone": company_phone, "company_email": company_email,
        "company_website": company_website, "logo_data_uri": logo_data_uri,
        "proposal_date": proposal_date, "client_property": raw_client_addr,
        "client_property_1": client_addr1, "client_property_2": client_addr2,
        "client_phone": client_phone, "client_email": client_email,
        "hero_photo_url": hero_photo_url,
        "hero_photo_x": round(float(photo1_x or 0), 2),
        "hero_photo_y": round(float(photo1_y or 0), 2),
        "hero_photo_zoom": round(float(photo1_zoom or 1.0), 2),
        "page2_photo_url": page2_photo_url,
        "page2_photo_x": round(float(photo2_x or 0), 2),
        "page2_photo_y": round(float(photo2_y or 0), 2),
        "page2_photo_zoom": round(float(photo2_zoom or 1.0), 2),
        "plan_a": plan_a, "plan_b": plan_b,
        "addon_1": addon_1, "addon_2": addon_2, "pricing": pricing,
    }
    return {"proposal": proposal_dict}

async def render_two_options_html(proposal_data: dict, settings: dict, for_preview: bool = False, preview_page: int = None) -> str:
    ctx = build_two_options_context(proposal_data, settings)
    ctx["preview_page"] = preview_page if for_preview else None
    template = jinja_env.get_template("two_options_estimate.html")
    html = template.render(**ctx)
    return html

import asyncio
import sys
from concurrent.futures import ThreadPoolExecutor

from playwright.sync_api import sync_playwright

logger = get_logger(__name__)

_PDF_SEMAPHORE: asyncio.Semaphore | None = None
_PDF_EXECUTOR = ThreadPoolExecutor(max_workers=2, thread_name_prefix="pdf_worker")

def _get_pdf_semaphore() -> asyncio.Semaphore:
    global _PDF_SEMAPHORE
    if _PDF_SEMAPHORE is None:
        _PDF_SEMAPHORE = asyncio.Semaphore(2)
    return _PDF_SEMAPHORE

def _sync_generate_pdf_worker(html_content: str) -> bytes:
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"]
        )
        page = browser.new_page()
        page.set_viewport_size({"width": 816, "height": 1056})
        page.set_content(html_content, wait_until="networkidle", timeout=30000)
        try:
            page.wait_for_function("document.fonts.ready.then(() => true)", timeout=10000)
        except (RuntimeError, TimeoutError, ValueError):
            pass
        import time
        start = time.time()
        pdf_bytes = page.pdf(
            format="Letter",
            print_background=True,
            margin={"top": "0mm", "right": "0mm", "bottom": "0mm", "left": "0mm"},
            prefer_css_page_size=True,
        )
        logger.info(f"Rendered PDF in {time.time() - start:.2f}s")
        browser.close()
        return pdf_bytes

async def generate_estimate_proposal_pdf(proposal_data: dict[str, Any], template_key: str = "multi_option_proposal") -> bytes:
    """Renders high-fidelity Letter PDF using Playwright headless Chromium."""
    html_content = await render_proposal_html(proposal_data, template_key=template_key)
    return await generate_pdf_from_html(html_content)


async def generate_pdf_from_html(html_content: str) -> bytes:
    """Run every estimate render through the same bounded Chromium executor."""
    sem = _get_pdf_semaphore()
    async with sem:
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(
            _PDF_EXECUTOR,
            lambda: _sync_generate_pdf_worker(html_content)
        )

def save_estimate_pdf_file(estimate_identifier: str, pdf_bytes: bytes) -> str:
    """Saves PDF bytes to static uploads directory and returns the public relative URL."""
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    clean_id = str(estimate_identifier).replace("/", "_").replace("\\", "_").replace(" ", "_")
    filename = f"Proposal_{clean_id}_{timestamp}_{secrets.token_urlsafe(16)}.pdf"
    file_path = os.path.join(STATIC_UPLOADS_DIR, filename)
    with open(file_path, "wb") as f:
        f.write(pdf_bytes)
    return f"/static/uploads/estimates/{filename}"


async def generate_invoice_pdf(invoice_data: dict[str, Any], client_data: dict[str, Any] | None = None) -> bytes:
    """Renders high-fidelity Letter PDF for an invoice using Playwright headless Chromium."""
    html_content = await render_invoice_html(invoice_data, client_data)
    sem = _get_pdf_semaphore()
    async with sem:
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(
            _PDF_EXECUTOR,
            lambda: _sync_generate_pdf_worker(html_content)
        )
