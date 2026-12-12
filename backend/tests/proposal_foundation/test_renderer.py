import hashlib
import io
import re

import pytest
from PIL import Image
from pydantic import ValidationError

from app.schemas.proposal_document import ProposalDocument
from app.services import proposal_renderer
from app.services.proposal_brand import load_riseup_brand


def document():
    return ProposalDocument.model_validate(
        {
            "brand": load_riseup_brand().model_dump(mode="json"),
            "title": "A confirmed project",
            "services": [
                {
                    "id": "repair",
                    "title": "Roof repair",
                    "fixedPriceCents": 120000,
                    "scope": [
                        {"id": "inspect", "text": "Document the confirmed area."},
                        {"id": "repair-scope", "text": "Complete the agreed repair."},
                    ],
                }
            ],
            "offers": [{"id": "one", "serviceIds": ["repair"]}],
            "pages": [
                {
                    "id": "cover",
                    "category": "cover",
                    "layout": {"id": "cover.branded", "version": 1},
                },
                {
                    "id": "scope",
                    "category": "scope",
                    "layout": {"id": "scope.expanded", "version": 1},
                    "serviceIds": ["repair"],
                },
            ],
        }
    )


def test_single_page_preview_retains_full_document_number_and_escaped_content():
    doc = document()
    doc.services[0].scope[0].text = "<script>steal()</script>"
    html = proposal_renderer.render_composed_proposal(doc, "scope")
    assert len(re.findall(r'<article class="sheet', html)) == 1
    assert re.search(r"PROJECT PROPOSAL\s*&nbsp; / &nbsp;\s*02", html)
    assert "<script>steal()" not in html
    assert "&lt;script&gt;steal()" in html


def test_scope_continuation_binds_existing_items_without_mutating_the_document():
    doc = document()
    doc.pages[1].serviceScopeIds = {"repair": ["repair-scope"]}
    html = proposal_renderer.render_composed_proposal(doc, "scope")
    assert "Complete the agreed repair." in html
    assert "Document the confirmed area." not in html
    assert len(doc.services[0].scope) == 2
    doc.pages[1].serviceScopeIds = {"repair": ["unknown"]}
    with pytest.raises(ValidationError):
        proposal_renderer.render_composed_proposal(doc, "scope")


def test_layout_compatibility_and_unknown_versions_are_enforced():
    doc = document()
    doc.pages[1].layout.id = "scope.three-column"
    with pytest.raises(ValueError, match="Service count"):
        proposal_renderer.render_composed_proposal(doc, "scope")
    doc.pages[1].layout.id = "scope.expanded"
    doc.pages[1].layout.version = 99
    with pytest.raises(ValueError, match="unsupported"):
        proposal_renderer.render_composed_proposal(doc, "scope")


def test_brand_snapshot_colors_drive_the_render_and_are_not_live_settings():
    doc = document()
    doc.brand.colors["ink"] = "#112233"
    html = proposal_renderer.render_composed_proposal(doc, "cover")
    assert "--ink:#112233" in html
    assert doc.brand.colors["ink"] == "#112233"
    assert load_riseup_brand().colors["ink"] == "#1F1F1F"


def test_changed_asset_bytes_are_rejected_and_crop_configuration_reaches_html(
    tmp_path, monkeypatch
):
    root = tmp_path / "media"
    root.mkdir()
    output = io.BytesIO()
    Image.new("RGB", (50, 30), "blue").save(output, format="JPEG")
    content = output.getvalue()
    (root / "roof.jpg").write_bytes(content)
    monkeypatch.setattr(proposal_renderer, "STATIC_ROOT", root)
    doc = document()
    data = doc.model_dump(mode="json")
    data["assets"] = [
        {
            "id": "roof",
            "storageKey": "roof.jpg",
            "sha256": hashlib.sha256(content).hexdigest(),
            "width": 50,
            "height": 30,
        }
    ]
    data["placements"] = [{"id": "hero", "assetId": "roof", "x": 0.25, "y": 0.75, "zoom": 1.5}]
    data["pages"][0]["layout"]["id"] = "cover.hero"
    data["pages"][0]["placementIds"] = ["hero"]
    doc = ProposalDocument.model_validate(data)
    html = proposal_renderer.render_composed_proposal(doc, "cover")
    assert "object-position:25.0% 75.0%" in html
    assert "transform:scale(1.5)" in html
    (root / "roof.jpg").write_bytes(b"changed")
    with pytest.raises(ValueError, match="changed from"):
        proposal_renderer.render_composed_proposal(doc, "cover")


def test_package_components_without_individual_prices_are_not_rendered_as_zero():
    doc = document()
    data = doc.model_dump(mode="json")
    data["services"][0]["fixedPriceCents"] = None
    data["offers"][0].update({"pricingBasis": "package", "packagePriceCents": 120000})
    html = proposal_renderer.render_composed_proposal(
        ProposalDocument.model_validate(data), "scope"
    )
    assert "Included in selected package" in html
    assert "$0.00" not in html
    assert "Price needed" not in html


def test_unselected_package_component_has_a_clear_package_label():
    data = document().model_dump(mode="json")
    component = {**data["services"][0], "id": "component", "fixedPriceCents": None}
    data["services"].append(component)
    data["pages"][1]["serviceIds"].append("component")
    data["pages"][1]["layout"]["id"] = "scope.two-column"
    data["offers"].append({"id": "package", "serviceIds": ["component"],
                           "pricingBasis": "package", "packagePriceCents": 50000})
    data["selection"] = {"offerId": "one", "addonServiceIds": []}
    html = proposal_renderer.render_composed_proposal(ProposalDocument.model_validate(data), "scope")
    assert "Included in package option" in html
    assert "Price needed" not in html


def test_selected_addon_discount_and_tax_are_visible_with_the_offer_total():
    data = document().model_dump(mode="json")
    data["services"].append(
        {"id": "upgrade", "title": "Selected upgrade service", "fixedPriceCents": 10000}
    )
    data["offers"][0].update(
        {
            "optionalServiceIds": ["upgrade"],
            "discount": {"kind": "fixed", "amountCents": 5000},
            "taxBasisPoints": 1000,
        }
    )
    data["selection"] = {"offerId": "one", "addonServiceIds": ["upgrade"]}
    data["pages"][1]["layout"]["id"] = "scope.packages"
    html = proposal_renderer.render_composed_proposal(
        ProposalDocument.model_validate(data), "scope"
    )
    assert "Selected upgrade service" in html
    assert "selected upgrade" in html
    assert "Confirmed offer discount" in html
    assert "$50.00" in html
    assert "Tax" in html
    assert "$125.00" in html
    assert "$1,375.00" in html
