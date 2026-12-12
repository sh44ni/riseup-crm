import pytest
from app.services.warranty_pdf_generator import render_warranty_html
from app.api.admin.client_warranties import _clean_rep_name
from app.core.permissions import normalize_permission_key


@pytest.mark.asyncio
async def test_render_warranty_html_with_drawn_and_typed_signature():
    fake_png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    drawn_html = await render_warranty_html(
        {
            "warranty_number": "WAR-2026-0099",
            "template_key": "combined_30_10",
            "project_title": "Clay Tile Roof Re-Layment & Underlayment System",
            "material_subtitle": "WESTLAKE ROYAL™ TILESEAL™ HT UNDERLAYMENT",
            "representative_name": "Marc Sarellano",
            "representative_email": "marc@riseuprac.com",
            "signature_type": "drawn",
            "signature_data": fake_png,
            "start_date": "2026-10-16",
            "expiration_date": "2056-10-16",
        },
        {
            "name": "Elena Vance",
            "address": "123 Ocean View Dr",
            "city": "Carlsbad",
            "zip": "92008",
        },
    )
    assert 'class="sig-drawn-img"' in drawn_html
    assert fake_png in drawn_html
    assert "Marc Sarellano" in drawn_html

    typed_html = await render_warranty_html(
        {
            "warranty_number": "WAR-2026-0100",
            "template_key": "combined_30_10",
            "representative_name": "Marc Sarellano",
            "signature_type": "typed",
            "signature_data": "Marc Sarellano",
            "start_date": "2026-10-16",
            "expiration_date": "2056-10-16",
        },
        {"name": "Elena Vance"},
    )
    assert 'class="sig-script"' in typed_html
    assert "Marc Sarellano" in typed_html


def test_clean_rep_name_rejects_generic_staff_labels():
    assert _clean_rep_name("Staff") is None
    assert _clean_rep_name("staff") is None
    assert _clean_rep_name("Developer Admin") is None
    assert _clean_rep_name("Unassigned") is None
    assert _clean_rep_name("Marc Sarellano") == "Marc Sarellano"


def test_warranty_issue_permission_alias():
    assert normalize_permission_key("warranties.issue") == "warranties.create"
    assert normalize_permission_key("warranties:issue") == "warranties.create"
