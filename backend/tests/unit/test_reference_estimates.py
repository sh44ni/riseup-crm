"""Pure tests; run with --confcutdir=tests/unit to avoid the integration DB fixture."""

import io
from decimal import Decimal

import pytest
from PIL import Image
from pydantic import ValidationError
from pypdf import PdfReader, PdfWriter

from app.schemas.reference_estimates import ReferenceEstimate
from app.services.estimate_pdf_geometry import preserve_page_sizes
from app.services.estimate_photo_assets import normalize_estimate_photo
from app.services.estimate_rendering import generate_saved_estimate_pdf, render_saved_estimate_html
from app.services.estimate_template_registry import get_all_templates, require_renderable_template
from app.services.reference_estimate_defaults import get_reference_defaults, photo_slots
from app.services.reference_estimate_renderer import build_reference_context, render_reference_html

IDS = [
    ("concrete-tile-leak-repair", 3),
    ("gutters-fascia-maintenance", 4),
    ("solar-tile-repair-maintenance", 5),
    ("roof-conversion-exterior", 4),
]


@pytest.mark.parametrize(("template_id", "page_count"), IDS)
def test_defaults_are_independent_and_have_no_previous_customer(template_id, page_count):
    data = get_reference_defaults(template_id)
    parsed = ReferenceEstimate.model_validate(data)
    assert parsed.client.name == ""
    assert parsed.client.property == ""
    assert all(photo is None for photo in parsed.photos.values())
    assert all(service.price is None for service in parsed.services)
    data["company"]["name"] = "Changed"
    assert get_reference_defaults(template_id)["company"]["name"] != "Changed"
    catalog = next(t for t in get_all_templates() if t["id"] == template_id)
    assert catalog["pageCount"] == page_count


@pytest.mark.parametrize(("template_id", "page_count"), IDS)
def test_all_pages_and_photograph_placements_are_reachable(template_id, page_count):
    data = get_reference_defaults(template_id)
    html = render_reference_html(data)
    assert html.count('class="sheet"') == page_count
    for slot in photo_slots(template_id):
        assert f'data-photo-slot="{slot["id"]}"' in html
    for number in range(1, page_count + 1):
        selected = render_reference_html(data, number)
        assert selected.count('class="sheet"') == 1
        assert f'data-page="{number}"' in selected


def test_unknown_and_unverified_templates_cannot_silently_render_as_two_options():
    with pytest.raises(ValueError, match="Unknown"):
        require_renderable_template("typo")
    with pytest.raises(ValueError, match="awaiting visual verification"):
        require_renderable_template("roof_conversion_exterior")
    require_renderable_template("two_options_estimate")
    require_renderable_template("standard_roofing_estimate")


def test_blanks_and_zero_prices_remain_distinct_and_copy_is_escaped():
    data = get_reference_defaults("gutters-fascia-maintenance")
    data["services"][0]["price"] = 0
    data["client"]["name"] = '<script>alert("x")</script>'
    html = render_reference_html(data)
    assert "$0" in html
    assert 'class="price blank"' in html
    assert '<script>alert("x")</script>' not in html
    assert "&lt;script&gt;" in html


def test_reuse_keeps_placement_crop_and_detects_cycles():
    data = get_reference_defaults("roof-conversion-exterior")
    data["photos"]["cover-aerial"] = {"url": "/static/uploads/estimates/client_photos/a.jpg"}
    data["photos"]["scope-header"] = {"url": "", "linkedTo": "cover-aerial", "x": 8, "zoom": 2}
    placement = build_reference_context(data)["proposal"]["photos"]["scope-header"]
    assert placement["x"] == 8
    assert placement["zoom"] == 2
    assert placement["url"] == data["photos"]["cover-aerial"]["url"]
    data["photos"]["cover-aerial"]["linkedTo"] = "scope-header"
    with pytest.raises(ValidationError, match="cycles"):
        ReferenceEstimate.model_validate(data)


def test_bundle_selection_does_not_sum_other_alternatives():
    data = get_reference_defaults("gutters-fascia-maintenance")
    for service in data["services"]:
        service["price"] = "1000.25"
    data["selectedServiceIds"] = ["package"]
    assert ReferenceEstimate.model_validate(data).calculated_total() == Decimal("1000.25")
    data["selectedServiceIds"].append("gutters")
    with pytest.raises(ValidationError, match="one alternative"):
        ReferenceEstimate.model_validate(data)


def test_mixed_fixed_and_percent_schedule_must_reconcile():
    data = get_reference_defaults("solar-tile-repair-maintenance")
    data["total"] = "6500"
    for index, stage in enumerate(data["payments"]):
        stage["kind"] = "fixed" if index == 0 else "percent"
        stage["value"] = "1000" if index == 0 else "30"
    assert any("reconcile" in err for err in ReferenceEstimate.model_validate(data).final_errors())
    data["payments"][-1]["kind"] = "balance"
    assert not any(
        "reconcile" in err for err in ReferenceEstimate.model_validate(data).final_errors()
    )


def test_invalid_page_and_infinite_money_are_rejected():
    data = get_reference_defaults("concrete-tile-leak-repair")
    with pytest.raises(ValueError, match="outside"):
        render_reference_html(data, 4)
    data["services"][0]["price"] = "NaN"
    with pytest.raises(ValidationError):
        ReferenceEstimate.model_validate(data)


def test_photo_bytes_are_decoded_and_really_transcoded():
    original = io.BytesIO()
    Image.new("RGB", (75, 40), "red").save(original, format="WEBP")
    normalized = normalize_estimate_photo(original.getvalue())
    assert normalized.extension == "jpg"
    assert normalized.content_type == "image/jpeg"
    with Image.open(io.BytesIO(normalized.content)) as reopened:
        assert reopened.format == "JPEG"
        assert reopened.size == (75, 40)
    with pytest.raises(ValueError, match="corrupt"):
        normalize_estimate_photo(b"not an image")


def test_photo_orientation_and_transparency_are_preserved():
    original = io.BytesIO()
    image = Image.new("RGB", (80, 40), "blue")
    exif = image.getexif()
    exif[274] = 6
    image.save(original, format="JPEG", exif=exif)
    normalized = normalize_estimate_photo(original.getvalue())
    assert (normalized.width, normalized.height) == (40, 80)
    original = io.BytesIO()
    Image.new("RGBA", (30, 20), (255, 0, 0, 50)).save(original, format="PNG")
    assert normalize_estimate_photo(original.getvalue()).extension == "png"


def test_custom_paper_size_is_preserved_after_chromium_rounding():
    writer = PdfWriter()
    writer.add_blank_page(width=827.04, height=1069.92)
    content = io.BytesIO()
    writer.write(content)
    normalized = preserve_page_sizes(content.getvalue(), [{"widthPt": 827.25, "heightPt": 1069.5}])
    page = PdfReader(io.BytesIO(normalized)).pages[0]
    assert float(page.mediabox.width) == 827.25
    assert float(page.mediabox.height) == 1069.5
    with pytest.raises(ValueError, match="page count"):
        preserve_page_sizes(content.getvalue(), [])


@pytest.mark.asyncio
async def test_saved_reference_dispatch_preserves_preview_and_blocks_unverified_export():
    estimate = {
        "template_key": "solar_tile_repair_maintenance",
        "proposal_data": get_reference_defaults("solar-tile-repair-maintenance"),
    }
    html = await render_saved_estimate_html(estimate, {}, 5, for_preview=True)
    assert 'data-page="5"' in html
    assert 'data-photo-slot="appendix"' in html
    with pytest.raises(ValueError, match="awaiting visual verification"):
        await generate_saved_estimate_pdf(estimate, {})
