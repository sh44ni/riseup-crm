"""Authoritative estimate catalog shared by the API, wizard and renderer."""

from copy import deepcopy
from typing import Any

LETTER = {"widthPt": 612, "heightPt": 792}
TWO_OPTIONS_STEPS = [
    {"id": "template", "label": "Choose Template", "previewPage": 1},
    {"id": "details", "label": "Client & Details", "previewPage": 1},
    {"id": "photo2", "label": "Page 2 Photo", "previewPage": 2},
    {"id": "plans", "label": "Plan Options", "previewPage": 2},
    {"id": "addons", "label": "Add-Ons", "previewPage": 2},
    {"id": "pricing", "label": "Special Pricing", "previewPage": 2},
    {"id": "review", "label": "Review & Send", "previewPage": 2},
]


def _reference(
    template_id: str, label: str, description: str, pages: list[str], source: str
) -> dict[str, Any]:
    size = (
        {"widthPt": 827.25, "heightPt": 1069.5}
        if template_id == "concrete-tile-leak-repair"
        else LETTER
    )
    return {
        "id": template_id,
        "label": label,
        "description": description,
        "templateKey": template_id.replace("-", "_"),
        "status": "soon",
        "version": 1,
        "schemaVersion": 1,
        "pageCount": len(pages),
        "pages": [
            {"number": i + 1, "role": role, **(size or LETTER)} for i, role in enumerate(pages)
        ],
        "sourceFile": source,
        "steps": [],
    }


TEMPLATE_REGISTRY: list[dict[str, Any]] = [
    {
        "id": "two-options",
        "label": "2 Options Estimate",
        "status": "active",
        "pageCount": 2,
        "description": "Two plan options, add-ons and special lock-in pricing.",
        "templateKey": "two_options_estimate",
        "version": 1,
        "schemaVersion": 1,
        "pages": [
            {"number": 1, "role": "cover", **LETTER},
            {"number": 2, "role": "options", **LETTER},
        ],
        "steps": TWO_OPTIONS_STEPS,
    },
    _reference(
        "concrete-tile-leak-repair",
        "Concrete Tile Leak Repair",
        "Repair scope, waterproofing, warranty and payment options.",
        ["cover", "repair-scope", "warranty-payments"],
        "418DCBD4-6F96-4AC8-B34C-AD38ABD37510.pdf",
    ),
    _reference(
        "gutters-fascia-maintenance",
        "Gutters, Fascia & Maintenance",
        "Four service options, eight inspection photographs and warranty details.",
        ["cover", "four-options", "conditions-eight", "warranty-payments"],
        "69B6CDCC-ABEA-4088-BBD3-43226FB277A6.pdf",
    ),
    _reference(
        "solar-tile-repair-maintenance",
        "Solar R&R & Tile Repair",
        "Roof conditions, three services, warranty and an aerial appendix.",
        ["cover", "conditions-diagram", "three-services", "warranty-payments", "aerial-appendix"],
        "F7FEB147-290C-4E64-A303-5E8EA93D6E57.pdf",
    ),
    _reference(
        "roof-conversion-exterior",
        "Roof Conversion & Exterior Upgrade",
        "Three service scopes, inspection gallery, roof diagram and warranty.",
        ["cover", "three-services", "conditions-diagram", "warranty-payments"],
        "FEF7456C-983F-404C-9059-991A0B804551.pdf",
    ),
]

LEGACY_TEMPLATE_KEYS = frozenset({"multi_option_proposal", "standard_roofing_estimate"})


def get_template(template_id: str) -> dict[str, Any] | None:
    return next(
        (deepcopy(t) for t in TEMPLATE_REGISTRY if template_id in (t["id"], t["templateKey"])), None
    )


def get_active_templates() -> list[dict[str, Any]]:
    return [deepcopy(t) for t in TEMPLATE_REGISTRY if t["status"] == "active"]


def get_all_templates() -> list[dict[str, Any]]:
    return deepcopy(TEMPLATE_REGISTRY)


def require_renderable_template(template_key: str) -> str:
    if template_key in LEGACY_TEMPLATE_KEYS:
        return template_key
    template = get_template(template_key)
    if template is None:
        message = f"Unknown estimate template: {template_key}"
        raise ValueError(message)
    if template["status"] != "active":
        message = f"Estimate template is awaiting visual verification: {template_key}"
        raise ValueError(message)
    return template["templateKey"]
