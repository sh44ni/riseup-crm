import base64
import hashlib
import io

import pytest
from PIL import Image
from pydantic import ValidationError

from app.schemas.proposal_document import ProposalDocument
from app.services import proposal_renderer
from app.services.proposal_finance import validate_proposal
from tests.proposal_foundation.test_renderer import document


def test_uploaded_map_image_is_preserved_and_needs_no_drawn_boundaries(tmp_path, monkeypatch):
    content = io.BytesIO()
    Image.new("RGB", (120, 90), "white").save(content, format="PNG")
    original = content.getvalue()
    (tmp_path / "provided-map.png").write_bytes(original)
    monkeypatch.setattr(proposal_renderer, "STATIC_ROOT", tmp_path)
    data = document().model_dump(mode="json")
    data["assets"] = [
        {
            "id": "provided-map",
            "storageKey": "provided-map.png",
            "sha256": hashlib.sha256(original).hexdigest(),
            "width": 120,
            "height": 90,
            "classification": "property_map",
            "classificationConfirmed": True,
        }
    ]
    data["placements"] = [{"id": "map", "assetId": "provided-map", "fit": "contain"}]
    data["pages"] = [
        {
            "id": "map-page",
            "category": "map",
            "layout": {"id": "map.full", "version": 1},
            "placementIds": ["map"],
        }
    ]
    html = proposal_renderer.render_composed_proposal(ProposalDocument.model_validate(data))
    assert base64.b64encode(original).decode() in html
    assert "object-fit:contain" in html
    assert "<polygon" not in html
    assert "<polyline" not in html
    assert 'src="http' not in html
    assert "unconfirmed_map" not in {
        issue.code for issue in validate_proposal(ProposalDocument.model_validate(data)).errors
    }


def test_payment_continuation_retains_full_project_calculations():
    data = document().model_dump(mode="json")
    data["paymentSchedule"] = {
        "approved": True,
        "milestones": [
            {
                "id": "deposit",
                "title": "Deposit",
                "trigger": "At signing",
                "kind": "fixed",
                "amountCents": 10000,
            },
            {
                "id": "progress",
                "title": "Progress",
                "trigger": "At the confirmed milestone",
                "kind": "percent",
                "basisPoints": 2000,
            },
            {
                "id": "installation",
                "title": "Installation",
                "trigger": "After installation",
                "kind": "percent",
                "basisPoints": 2000,
            },
            {
                "id": "completion",
                "title": "Completion",
                "trigger": "After the walkthrough",
                "kind": "balance",
            },
        ],
    }
    data["pages"] = [
        {
            "id": "payments-continuation",
            "category": "payments",
            "layout": {"id": "payments.extended", "version": 1},
            "paymentIds": ["progress", "completion"],
        }
    ]
    html = proposal_renderer.render_composed_proposal(ProposalDocument.model_validate(data))
    assert "$240.00" in html
    assert "$620.00" in html
    assert "At signing" not in html


def test_material_and_warranty_continuations_reference_stable_items():
    data = document().model_dump(mode="json")
    data["services"][0]["materials"] = [
        {"id": "first", "text": "First selected material"},
        {"id": "second", "text": "Second selected material"},
    ]
    data["warranties"] = [
        {
            "id": "coverage",
            "version": 1,
            "title": "Confirmed coverage",
            "terms": [
                {"id": "condition-a", "text": "First policy condition"},
                {"id": "condition-b", "text": "Second policy condition"},
            ],
        }
    ]
    data["pages"] = [
        {
            "id": "details",
            "category": "appendix",
            "layout": {"id": "appendix.text", "version": 1},
            "serviceIds": ["repair"],
            "serviceMaterialIds": {"repair": ["second"]},
            "warrantyIds": ["coverage"],
            "warrantyTermIds": {"coverage": ["condition-b"]},
            "showSummary": False,
        }
    ]
    doc = ProposalDocument.model_validate(data)
    html = proposal_renderer.render_composed_proposal(doc)
    assert "Second selected material" in html
    assert "First selected material" not in html
    assert "Second policy condition" in html
    assert "First policy condition" not in html
    assert len(doc.warranties[0].terms) == 2
    data["pages"][0]["warrantyTermIds"] = {"coverage": ["unknown"]}
    with pytest.raises(ValidationError):
        ProposalDocument.model_validate(data)


def test_inspection_suggestions_are_not_treated_as_confirmed_findings():
    data = document().model_dump(mode="json")
    data["findings"] = [
        {"id": "finding", "text": "A note that still needs contractor confirmation."}
    ]
    data["pages"] = [
        {
            "id": "inspection",
            "category": "inspection",
            "layout": {"id": "inspection.text", "version": 1},
            "findingIds": ["finding"],
        }
    ]
    doc = ProposalDocument.model_validate(data)
    html = proposal_renderer.render_composed_proposal(doc)
    assert "CONFIRMATION NEEDED" in html
    assert "unconfirmed_finding" in {issue.code for issue in validate_proposal(doc).errors}
