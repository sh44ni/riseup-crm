import pytest

from app.schemas.proposal_catalog import ServiceCatalogEntry
from app.services.proposal_ai_commands import ProposalCommandContext, apply_proposal_commands
from app.services.proposal_ai_questions import missing_proposal_questions
from app.services.proposal_finance import validate_proposal
from tests.proposal_foundation.test_ai_commands import batch
from tests.proposal_foundation.test_composition import composition_document
from tests.proposal_foundation.test_crm_integration import PREFIX, create
from tests.proposal_foundation.test_crm_integration import crm_db as crm_db
from tests.proposal_foundation.test_crm_integration import studio_api as studio_api


@pytest.mark.asyncio
async def test_approved_catalog_inputs_are_enforced_and_old_versions_stay_pinned(studio_api):
    client, state, _db = studio_api
    entry = {
        "kind": "service",
        "approved": True,
        "definition": {
            "id": "repair-standard",
            "version": 1,
            "title": "Defined repair",
            "requiredInputs": ["Repair area"],
            "defaultPriceCents": 75000,
            "scopeTemplate": [{"id": "repair-stage", "text": "Complete the confirmed repair."}],
        },
    }
    response = await client.post(PREFIX + "/catalog", json={"entry": entry, "expectedVersion": 0})
    assert response.status_code == 200, response.text
    initial = await create(client)
    path = PREFIX + "/" + initial["document"]["id"]
    added = await client.post(
        path + "/commands",
        json={
            "expectedRevision": 1,
            "command": {
                "action": "catalog_service",
                "reference": {"id": "repair-standard", "version": 1},
                "serviceId": "catalog-repair",
                "useCatalogPricing": False,
            },
        },
    )
    assert added.status_code == 200, added.text
    document = added.json()["document"]
    service = document["services"][0]
    assert service["fixedPriceCents"] is None
    assert service["requiredInputs"] == ["Repair area"]
    assert any(
        issue["code"] == "missing_service_input" for issue in added.json()["evaluation"]["errors"]
    )
    entry["definition"]["version"] = 2
    entry["definition"]["requiredInputs"] = ["Different material"]
    assert (
        await client.post(PREFIX + "/catalog", json={"entry": entry, "expectedVersion": 1})
    ).status_code == 200
    service["inputs"]["Repair area"] = "40 sq ft"
    saved = await client.put(path, json={"document": document, "expectedRevision": 2})
    assert saved.status_code == 200, saved.text
    assert saved.json()["document"]["services"][0]["catalog"]["version"] == 1
    document = saved.json()["document"]
    document["services"][0]["requiredInputs"] = []
    assert (
        await client.put(path, json={"document": document, "expectedRevision": 3})
    ).status_code == 422
    state.user.permissions.pop("settings.edit")
    entry["definition"]["version"] = 3
    assert (
        await client.post(PREFIX + "/catalog", json={"entry": entry, "expectedVersion": 2})
    ).status_code == 403


def test_catalog_inputs_are_not_invented_or_used_as_an_implicit_pricing_quantity():
    document = composition_document()
    entry = ServiceCatalogEntry(
        approved=True,
        definition={
            "id": "panel-service",
            "version": 1,
            "title": "Panel work",
            "pricingModel": "per_unit",
            "unit": "panels",
            "requiredInputs": ["Panel count"],
            "defaultPriceCents": 20000,
            "scopeTemplate": [{"id": "panels-stage", "text": "Complete the defined panel work."}],
        },
    )
    command = {
        "action": "service_text",
        "serviceId": "repair",
        "catalog": {"id": "panel-service", "version": 1},
    }
    changed = apply_proposal_commands(
        document,
        batch(command),
        ProposalCommandContext(message="Use the panel service", catalog=[entry]),
    )
    assert changed.services[0].requiredInputs == ["Panel count"]
    assert changed.services[0].quantity is None
    assert any(issue.code == "missing_service_input" for issue in validate_proposal(changed).errors)
    assert "Panel count" in missing_proposal_questions(changed, {"service_text"})[0]
    command = {
        "action": "service_text",
        "serviceId": "repair",
        "inputs": [{"name": "Panel count", "value": "12"}],
        "inputEvidence": "Use the panel service",
    }
    with pytest.raises(ValueError, match="supplied by the operator"):
        apply_proposal_commands(
            changed, batch(command), ProposalCommandContext(message="Use the panel service")
        )
    command["inputEvidence"] = "The panel count is 12"
    confirmed = apply_proposal_commands(
        changed, batch(command), ProposalCommandContext(message="The panel count is 12")
    )
    assert confirmed.services[0].inputs == {"Panel count": "12"}
    assert confirmed.services[0].quantity is None
