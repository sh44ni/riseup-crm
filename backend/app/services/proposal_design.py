"""Development print-design studies; shared assets are pinned to the current brand."""

import base64
import hashlib
from pathlib import Path
from typing import Literal

from jinja2 import Environment, FileSystemLoader

from app.schemas.proposal_document import BrandSnapshot
from app.services.proposal_brand import STATIC_ROOT, load_riseup_brand

TEMPLATE_ROOT = Path(__file__).resolve().parents[1] / "templates/proposals"
DESIGN_ENV = Environment(loader=FileSystemLoader(TEMPLATE_ROOT), autoescape=True)
MONTHS_PER_YEAR = 12


def format_cents(amount: int | None) -> str:
    if amount is None:
        return "Price needed"
    return f"${amount // 100:,}.{amount % 100:02d}"


def format_duration(months: int | None) -> tuple[str, str]:
    if months is None:
        return "—", "TERMS"
    if months and months % MONTHS_PER_YEAR == 0:
        return str(months // MONTHS_PER_YEAR), "YEAR" if months == MONTHS_PER_YEAR else "YEARS"
    return str(months), "MONTH" if months == 1 else "MONTHS"


def placement_style(image: dict) -> str:
    return (
        f"object-position:{image.get('x', 0.5) * 100}% {image.get('y', 0.5) * 100}%;"
        f"object-fit:{image.get('fit', 'cover')};transform:scale({image.get('zoom', 1)});"
    )


DESIGN_ENV.filters["money"] = format_cents
DESIGN_ENV.filters["duration"] = format_duration
DESIGN_ENV.filters["placement_style"] = placement_style


def _data_uri(content: bytes, mime: str) -> str:
    return f"data:{mime};base64,{base64.b64encode(content).decode()}"


def design_assets(brand: BrandSnapshot | None = None) -> dict[str, str]:
    brand = load_riseup_brand() if brand is None else brand
    assets = {}
    for asset in brand.assets:
        content = (STATIC_ROOT / asset.storageKey).read_bytes()
        if hashlib.sha256(content).hexdigest() != asset.sha256:
            message = "Brand artwork changed from its pinned document revision"
            raise ValueError(message)
        assets[asset.role] = _data_uri(content, "image/svg+xml")
    if not {"logo_light", "logo_dark", "mark"}.issubset(assets):
        message = "Choose the complete versioned brand profile before rendering"
        raise ValueError(message)
    for role, name in (
        ("heading_font", "reference-Montserrat-latin.woff2"),
        ("body_font", "reference-RobotoCondensed-latin.woff2"),
    ):
        assets[role] = _data_uri((STATIC_ROOT / "fonts" / name).read_bytes(), "font/woff2")
    return assets


def render_design_study(
    direction: Literal["editorial", "framed", "architectural"],
    photo: str = "",
) -> str:
    if direction not in {"editorial", "framed", "architectural"}:
        message = "Unknown print design direction"
        raise ValueError(message)
    if photo and not photo.startswith("data:image/"):
        message = "Design studies accept only embedded fixture photographs"
        raise ValueError(message)
    return DESIGN_ENV.get_template("design-study.html.j2").render(
        direction=direction,
        photo=photo,
        assets=design_assets(),
    )


def render_primitive_gallery(photo: str = "") -> str:
    return DESIGN_ENV.get_template("primitive-gallery.html.j2").render(
        assets=design_assets(),
        photo=photo,
        customer={
            "name": "Example Customer",
            "email": "example-customer-with-a-long-address@example.invalid",
            "phone": "Sample contact",
        },
        property={
            "address": "Example property with a longer building and unit description",
            "city": "San Diego County",
            "postalCode": "",
        },
        scope=[
            "Protect the confirmed work area before beginning.",
            "Perform the agreed repair scope.",
            "Document completion and clean the project area.",
        ],
        long_scope=[
            "Coordinate the confirmed work sequence, including access arrangements "
            "and protection of adjoining finished surfaces.",
            "Retain every approved scope obligation when the content continues onto another page.",
            "Confirm any additional work before adjusting the agreed scope or investment.",
        ],
        company={
            "name": "RISEUP ROOFING & CONSTRUCTION INC.",
            "approved": True,
            "licenseNumbers": ["SYNTHETIC QA LICENSE"],
            "credentials": ["Synthetic credential fixture", "Coverage terms from approved records"],
        },
        payments=[
            {"title": "Deposit", "amount": 65000, "trigger": "At the agreed signing milestone."},
            {
                "title": "Mobilization & preparation",
                "amount": 195000,
                "trigger": "After the confirmed preparation stage.",
            },
            {
                "title": "Roofing progress",
                "amount": 195000,
                "trigger": "After the agreed installation milestone.",
            },
            {"title": "Completion", "amount": 195000, "trigger": "After the final walkthrough."},
        ],
        legend=[
            {"label": "Confirmed work area", "color": "#5BC3EF"},
            {"label": "Confirmed leak location", "color": "#E63A2E"},
            {"label": "Solar removal area", "color": "#F8C512"},
        ],
    )


def render_composite_gallery(photo: str, photographs: list[str]) -> str:
    from app.services.proposal_design_fixtures import composite_fixtures

    return DESIGN_ENV.get_template("composite-gallery.html.j2").render(
        assets=design_assets(),
        **composite_fixtures(photo, photographs),
    )
