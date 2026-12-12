"""Context building for the source-specific, fixed-page HTML layouts."""

import base64
import json
from collections.abc import Callable
from datetime import datetime
from decimal import Decimal
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, StrictUndefined

from app.schemas.reference_estimates import ReferenceEstimate
from app.services.estimate_template_registry import get_template
from app.services.reference_estimate_defaults import (
    get_reference_defaults,
    photo_geometry,
    photo_slots,
)

APP = Path(__file__).resolve().parents[1]
STATIC = APP.parent / "static"
TEMPLATES = APP / "templates/estimates"


def _embed(path: Path) -> str:
    mime = "image/svg+xml" if path.suffix == ".svg" else "image/png"
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


def _fonts() -> str:
    rules = json.loads((TEMPLATES / "reference/fonts.json").read_text(encoding="utf-8"))
    for index, rule in enumerate(rules):
        name = f"reference-{index}.woff2"
        rules[index] = rule.replace(
            "{" + name + "}", base64.b64encode((STATIC / "fonts" / name).read_bytes()).decode()
        )
    for style, suffix in (("normal", ""), ("italic", "-Italic")):
        encoded = base64.b64encode(
            (STATIC / "fonts" / f"reference-Montserrat{suffix}-latin.woff2").read_bytes()
        ).decode()
        rules.append(
            f"@font-face{{font-family:Montserrat;font-weight:100 900;font-style:{style};"
            f"src:url(data:font/woff2;base64,{encoded}) format('woff2')}}"
        )
    encoded = base64.b64encode(
        (STATIC / "fonts/reference-RobotoCondensed-latin.woff2").read_bytes()
    ).decode()
    rules.append(
        "@font-face{font-family:'Roboto Condensed';font-weight:100 900;font-style:normal;"
        f"src:url(data:font/woff2;base64,{encoded}) format('woff2')}}"
    )
    return "\n".join(rules)


def _price(amount: Decimal | None, decimals: int | None = None) -> str:
    if amount is None:
        return ""
    if decimals is not None:
        return f"${amount:,.{decimals}f}"
    return f"${amount:,.0f}" if amount == amount.to_integral() else f"${amount:,.2f}"


def _date(value: str, template_id: str) -> str:
    if not value:
        return ""
    try:
        date = datetime.fromisoformat(value[:10])
    except ValueError:
        return value
    if template_id == "solar-tile-repair-maintenance":
        return f"{date:%B} {date.day}, {date.year}"
    return f"{date.month}/{date.day}/{date.year}"


def _photos(
    data: ReferenceEstimate, resolve_asset: Callable[[str], str], preview_page: int | None = None
) -> dict:
    resolved = {}
    for slot in photo_slots(data.templateId):
        if preview_page is not None and slot["page"] != preview_page:
            continue
        placement = data.photos.get(slot["id"])
        if placement is None:
            resolved[slot["id"]] = None
            continue
        source = placement
        while source.linkedTo:
            linked = data.photos.get(source.linkedTo)
            if linked is None:
                source = None
                break
            source = linked
        resolved[slot["id"]] = (
            {
                **placement.model_dump(),
                "url": resolve_asset(source.url),
                "imageWidth": source.width or placement.width or 1000,
                "imageHeight": source.height
                or placement.height
                or 1000 / slot.get("aspectRatio", 1),
            }
            if source and source.url
            else None
        )
    return resolved


def _services(payload: dict, values: list[dict], defaults: list[dict]) -> list[dict]:
    for index, service in enumerate(values):
        standard = defaults[index]
        for key in ("productSlot", "secondaryProductSlot"):
            service[key] = standard.get(key)
        original = payload["services"][index]
        for key in ("secondaryAllowance", "allowanceNote"):
            if key not in original:
                service[key] = standard.get(key, "")
    return values


def build_reference_context(
    payload: dict,
    preview_page: int | None = None,
    *,
    asset_resolver: Callable[[str], str] | None = None,
) -> dict:
    from app.services.pdf_generator import _to_data_uri

    resolve_asset = asset_resolver or _to_data_uri
    data = ReferenceEstimate.model_validate(payload)
    catalog = get_template(data.templateId)
    if catalog is None:
        message = "Unregistered reference layout"
        raise ValueError(message)
    if preview_page is not None and not 1 <= preview_page <= catalog["pageCount"]:
        message = "Preview page is outside this document"
        raise ValueError(message)
    defaults = get_reference_defaults(data.templateId)
    # Only missing content keys inherit defaults; blank strings and zero are intentional.
    values = data.model_dump(mode="json")
    values["proposalDate"] = _date(data.proposalDate, data.templateId)
    values["content"] = defaults["content"] | data.content
    values["company"] = defaults["company"] | data.company
    values["services"] = _services(payload, values["services"], defaults["services"])
    values["photos"] = _photos(data, resolve_asset, preview_page)
    for index, stage in enumerate(data.payments):
        if stage.display:
            continue
        if stage.kind == "fixed":
            values["payments"][index]["display"] = _price(stage.value)
        elif stage.kind == "percent" and stage.value is not None:
            values["payments"][index]["display"] = f"{stage.value.normalize():f}%"
        elif stage.kind == "balance":
            values["payments"][index]["display"] = "Balance"
    art = STATIC / "images/estimates/reference"
    artwork = {
        name: resolve_asset(data.branding[name])
        if data.branding.get(name)
        else _embed(art / f"{name}.png")
        for name in ("partner", "local", "bbb", "palm-edge")
    }
    for name in (
        "craft-icon",
        "materials-icon",
        "trust-icon",
        "conditions-swoosh",
        "repair-icon",
        "underlayment-icon",
    ):
        artwork[name] = _embed(art / f"{name}.png")
    for index in range(1, 7):
        artwork[f"inclusion-{index}"] = _embed(art / f"inclusion-{index}.png")
    return {
        "proposal": values,
        "catalog": catalog,
        "preview_page": preview_page,
        "photo_geometry": photo_geometry(data.templateId),
        "font_css": _fonts(),
        "art": artwork,
        "logo": resolve_asset(data.branding["logo"])
        if data.branding.get("logo")
        else _embed(art / "logo.png"),
    }


def render_reference_html(
    payload: dict,
    preview_page: int | None = None,
    *,
    validate_final: bool = False,
    asset_resolver: Callable[[str], str] | None = None,
    inspect_fields: bool = False,
) -> str:
    if validate_final:
        errors = ReferenceEstimate.model_validate(payload).final_errors()
        if errors:
            raise ValueError("; ".join(errors))
    environment = Environment(
        loader=FileSystemLoader(TEMPLATES), autoescape=True, undefined=StrictUndefined
    )
    from markupsafe import Markup, escape

    def field(value: object, path: str) -> object:
        if not inspect_fields:
            return value
        return Markup('<estimate-field data-field-path="{}">{}</estimate-field>').format(
            escape(path), escape(value)
        )

    environment.globals["field"] = field
    decimals = (
        2
        if payload["templateId"] in ("solar-tile-repair-maintenance", "roof-conversion-exterior")
        else None
    )
    environment.filters["price"] = lambda value: _price(
        Decimal(str(value)) if value is not None else None, decimals
    )
    context = build_reference_context(payload, preview_page, asset_resolver=asset_resolver)
    return environment.get_template("reference/document.html").render(**context)
