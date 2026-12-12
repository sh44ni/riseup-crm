"""Reference fixtures and dynamic image/field contracts, without a database."""

import hashlib
import json
import re
from copy import deepcopy
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

import pytest
from pydantic import ValidationError

from app.schemas.reference_estimates import PhotoAnnotation, ReferenceEstimate
from app.services.reference_estimate_defaults import (
    get_reference_defaults,
    photo_geometry,
    photo_slots,
)
from app.services.reference_estimate_drafts import may_link_reference_client
from app.services.reference_estimate_renderer import build_reference_context, render_reference_html

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures/estimate_templates"
ROOT = Path(__file__).resolve().parents[3]
IDS = [
    "concrete-tile-leak-repair",
    "gutters-fascia-maintenance",
    "solar-tile-repair-maintenance",
    "roof-conversion-exterior",
]


@pytest.mark.parametrize("template_id", IDS)
def test_populated_fixtures_cover_real_slots_and_never_become_customer_defaults(template_id):
    fixture = json.loads((FIXTURES / f"{template_id}.json").read_text(encoding="utf-8"))
    ReferenceEstimate.model_validate(fixture["proposalData"])
    slots = [slot["id"] for slot in photo_slots(template_id)]
    assert len(slots) == len(set(slots))
    assert set(fixture["photoCrops"]) == set(slots)
    source = ROOT / "estimate_templates" / fixture["sourceFile"]
    if source.exists():
        assert hashlib.sha256(source.read_bytes()).hexdigest() == fixture["sourceSha256"]
    defaults = get_reference_defaults(template_id)
    assert defaults["client"]["name"] == ""
    assert not any(defaults["photos"].values())
    assert all(service["price"] is None for service in defaults["services"])


def test_preview_resolves_only_selected_page_photos_and_keeps_linked_image_dimensions():
    data = get_reference_defaults("roof-conversion-exterior")
    data["photos"]["cover-aerial"] = {
        "url": "/static/uploads/estimates/client_photos/a.jpg",
        "width": 1200,
        "height": 800,
    }
    data["photos"]["diagram"] = {
        "url": "",
        "linkedTo": "cover-aerial",
        "zoom": 2,
        "x": 10,
    }
    resolved = []

    def asset(url):
        resolved.append(url)
        return url

    context = build_reference_context(data, 3, asset_resolver=asset)
    assert resolved == [data["photos"]["cover-aerial"]["url"]]
    diagram = context["proposal"]["photos"]["diagram"]
    assert (diagram["imageWidth"], diagram["imageHeight"]) == (1200, 800)
    assert (diagram["zoom"], diagram["x"]) == (2, 10)
    assert "cover-aerial" not in context["proposal"]["photos"]


def test_crop_editor_uses_the_image_window_without_the_caption_strip():
    slot = next(s for s in photo_slots("roof-conversion-exterior") if s["id"] == "condition-1")
    frame = photo_geometry("roof-conversion-exterior")[slot["id"]]
    assert slot["aspectRatio"] == (frame["w"] - 4) / (frame["h"] - frame["captionHeight"] - 4)


def test_annotations_are_validated_and_render_in_original_image_coordinates():
    data = get_reference_defaults("roof-conversion-exterior")
    data["photos"]["diagram"] = {
        "url": "/static/uploads/estimates/client_photos/a.jpg",
        "width": 1200,
        "height": 800,
        "zoom": 2,
        "x": 10,
        "annotations": [
            {
                "id": "outline",
                "kind": "polygon",
                "color": "red",
                "points": [{"x": 0.1, "y": 0.1}, {"x": 0.8, "y": 0.2}, {"x": 0.5, "y": 0.9}],
            },
            {
                "id": "label",
                "kind": "label",
                "text": "<New address>",
                "points": [{"x": 0.25, "y": 0.5}],
            },
        ],
    }
    data = ReferenceEstimate.model_validate(data).model_dump(mode="json")
    html = render_reference_html(data, 3)
    assert 'viewBox="0 0 1200 800"' in html
    assert 'points="120.0,80.0 960.0,160.0 600.0,720.0 ' in html
    assert 'x="300.0" y="400.0"' in html
    assert "&lt;New address&gt;" in html
    with pytest.raises(ValidationError, match="at least 3 points"):
        PhotoAnnotation.model_validate(
            {"id": "invalid", "kind": "polygon", "points": [{"x": 0, "y": 0}]}
        )
    with pytest.raises(ValidationError):
        PhotoAnnotation.model_validate({"id": "invalid", "points": [{"x": 2, "y": 0}]})


def test_price_precision_and_debug_field_elements_preserve_source_format():
    data = get_reference_defaults("roof-conversion-exterior")
    data["services"][0]["price"] = "35750"
    data["client"]["name"] = "<different homeowner>"
    html = render_reference_html(data, inspect_fields=True)
    assert "$35,750.00" in html
    assert (
        '<estimate-field data-field-path="client.name">&lt;different homeowner&gt;</estimate-field>'
        in html
    )
    assert "<span data-field-path=" not in html
    assert "data-field-path" not in render_reference_html(data)


@pytest.mark.asyncio
async def test_client_prefill_links_require_access_to_the_actual_client():
    data = get_reference_defaults("roof-conversion-exterior")
    data["client"]["clientId"] = "17"
    proposal = ReferenceEstimate.model_validate(data)
    result = MagicMock()
    result.mappings.return_value.first.return_value = {
        "acquired_by_user_id": 7,
        "assigned_to_user_id": 9,
    }
    db = AsyncMock()
    db.execute.return_value = result
    user = {"id": 7, "role": "staff", "permissions": {"clients.view": "own"}}
    assert await may_link_reference_client(db, proposal, user)
    result.mappings.return_value.first.return_value["acquired_by_user_id"] = 8
    assert not await may_link_reference_client(db, proposal, user)
    result.mappings.return_value.first.return_value = None
    assert not await may_link_reference_client(db, proposal, {"id": 7, "role": "owner"})


@pytest.mark.parametrize("template_id", IDS)
def test_every_marked_source_binding_changes_the_printed_output(template_id):
    fixture = json.loads((FIXTURES / f"{template_id}.json").read_text(encoding="utf-8"))
    source = fixture["proposalData"]
    marked = render_reference_html(source, inspect_fields=True, asset_resolver=str)
    paths = sorted(set(re.findall(r'data-field-path="([^"]+)"', marked)))
    assert len(paths) > 60
    for index, path in enumerate(paths):
        changed = deepcopy(source)
        owner = changed
        parts = path.split(".")
        for part in parts[:-1]:
            owner = owner[int(part)] if isinstance(owner, list) else owner[part]
        key = parts[-1]
        if isinstance(owner, list):
            key = int(key)
        if path.startswith("services.") and key in {"price", "originalPrice"}:
            owner[key] = "98765.43"
            expected = "$98,765.43"
        else:
            expected = f"FIELDTEST{index:04d}"
            owner[key] = expected
        rendered = render_reference_html(changed, asset_resolver=str)
        assert expected in rendered, f"Missing dynamic field: {template_id} {path}"


@pytest.mark.parametrize("change", ["pricingMode", "payments", "photoSlot"])
def test_data_cannot_change_the_reference_selection_or_frame_structure(change):
    data = get_reference_defaults("gutters-fascia-maintenance")
    if change == "pricingMode":
        data[change] = "components"
    elif change == "payments":
        data[change].pop()
    else:
        data["services"][0][change] = "incorrect-photo"
    with pytest.raises(ValidationError, match="selected reference layout"):
        ReferenceEstimate.model_validate(data)


def test_earlier_solar_drafts_keep_their_values_and_assets_when_new_frames_are_added():
    data = get_reference_defaults("solar-tile-repair-maintenance")
    data["services"][0]["price"] = "1234.56"
    data["services"][1]["productSlot"] = "product-solar"
    data["services"][2].pop("secondaryProductSlot")
    data["services"][2].pop("secondaryAllowance")
    data["photos"].pop("product-repair-plywood")
    data["photos"]["product-solar"] = {
        "url": "/static/uploads/estimates/client_photos/older-upload.jpg",
    }
    parsed = ReferenceEstimate.model_validate(data)
    assert parsed.photos["product-solar"].url.endswith("older-upload.jpg")
    context = build_reference_context(data, asset_resolver=str)["proposal"]
    assert context["services"][0]["price"] == "1234.56"
    assert context["services"][1]["productSlot"] is None
    assert context["services"][2]["secondaryProductSlot"] == "product-repair-plywood"
    assert "3 PLYWOOD SHEETS" in context["services"][2]["secondaryAllowance"]
    assert "product-solar" not in context["photos"]
