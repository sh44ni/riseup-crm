"""Editable reference content; presentation remains in the HTML templates."""

import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from app.services.estimate_template_registry import get_template

DEFAULTS_DIR = Path(__file__).resolve().parents[1] / "templates/estimates/reference/defaults"


def _read(template_id: str) -> dict:
    template = get_template(template_id)
    if template is None or template["id"] == "two-options":
        message = f"Unknown reference template: {template_id}"
        raise ValueError(message)
    path = DEFAULTS_DIR / (template["id"] + ".json")
    return json.loads(path.read_text(encoding="utf-8"))


def get_reference_defaults(template_id: str) -> dict:
    """Return independent defaults without any previous customer, prices or photographs."""
    data = _read(template_id)["proposalData"]
    data["proposalDate"] = datetime.now(ZoneInfo("America/Los_Angeles")).date().isoformat()
    return data


def photo_slots(template_id: str) -> list[dict]:
    slots = _read(template_id)["photoSlots"]
    geometry = photo_geometry(template_id)
    for slot in slots:
        frame = geometry.get(slot["id"])
        if frame:
            height = frame["h"] - (
                0 if frame.get("captionOverlay") else frame.get("captionHeight", 0)
            )
            slot["aspectRatio"] = (frame["w"] - 4) / (height - 4)
            if frame.get("clip"):
                slot["clipPath"] = frame["clip"]
    return slots


def photo_geometry(template_id: str) -> dict:
    path = DEFAULTS_DIR.parent / "photo-geometry.json"
    return json.loads(path.read_text(encoding="utf-8")).get(template_id, {})
