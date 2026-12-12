import pytest
from app.services.warranty_pdf_generator import render_warranty_html


@pytest.mark.asyncio
async def test_render_combined_30_10_warranty_html():
    warranty_data = {
        "warranty_number": "WAR-2026-0042",
        "warranty_type": "30-Year Material + 10-Year Workmanship Warranty",
        "template_key": "combined_30_10",
        "project_title": "Clay Tile Roof Re-Layment & Underlayment System",
        "material_subtitle": "WESTLAKE ROYAL™ TILESEAL™ HT UNDERLAYMENT",
        "representative_name": "Marc Sarellano",
        "representative_email": "marc@riseuprac.com",
        "start_date": "2026-10-16",
        "expiration_date": "2056-10-09",
    }
    client_data = {
        "name": "Elena Vance",
        "address": "123 Ocean View Dr",
        "city": "Carlsbad",
        "zip": "92008",
    }

    html = await render_warranty_html(warranty_data, client_data)
    assert "30-YEAR MATERIAL WARRANTY" in html
    assert "10-YEAR WORKMANSHIP WARRANTY" in html
    assert "WESTLAKE ROYAL™ TILESEAL™ HT UNDERLAYMENT" in html
    assert "CSLB #1096492" in html
    assert "B / C39 / C46" in html
    assert "Elena Vance" in html
    assert "123 Ocean View Dr, Carlsbad, CA 92008" in html
    assert "Marc Sarellano" in html
    assert "WAR-2026-0042" in html
