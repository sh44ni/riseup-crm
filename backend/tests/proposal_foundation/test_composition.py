from copy import deepcopy

import pytest

from app.schemas.proposal_document import ProposalDocument, ScopeItem
from app.services.proposal_brand import load_riseup_brand
from app.services.proposal_composition import make_page, plan_pages
from app.services.proposal_coverage import content_atoms, validate_content_coverage
from app.services.proposal_finance import calculate_proposal
from app.services.proposal_pagination import CompositionError, compose_proposal
from app.services.proposal_render_check import proposal_browser
from app.services.proposal_validation import validate_composed_proposal
from app.services.proposal_reconciliation import reconcile_proposal_pages


def composition_document():
    return ProposalDocument.model_validate(
        {
            "brand": load_riseup_brand().model_dump(mode="json"),
            "title": "Roof repair & maintenance",
            "summary": "A confirmed plan for this property.",
            "company": {"name": "RiseUp", "approved": True},
            "customer": {"name": "Synthetic customer"},
            "property": {"address": "Example property"},
            "services": [
                {
                    "id": "repair",
                    "title": "Roof repair",
                    "fixedPriceCents": 120000,
                    "confirmed": True,
                    "noWarrantyConfirmed": True,
                    "scope": [{"id": "repair-1", "text": "Complete the confirmed repair."}],
                }
            ],
            "offers": [{"id": "one", "title": "Repair scope", "serviceIds": ["repair"]}],
            "paymentSchedule": {
                "approved": True,
                "milestones": [
                    {
                        "id": "deposit",
                        "title": "Deposit",
                        "trigger": "At signing",
                        "kind": "percent",
                        "basisPoints": 2000,
                    },
                    {
                        "id": "completion",
                        "title": "Completion",
                        "trigger": "After walkthrough",
                        "kind": "balance",
                    },
                ],
            },
        }
    )


@pytest.mark.asyncio
async def test_shortening_scope_removes_empty_automatic_continuations_only():
    document = composition_document()
    document.services[0].scope = [ScopeItem(id=f"step-{index}", text="Confirmed scope detail. " * 12) for index in range(35)]
    composed = await compose_proposal(document)
    value = composed.document
    continuations = [page for page in value.pages if page.category == "scope" and page.title.endswith(" · continued")]
    assert len(continuations) > 1
    preserved_id = continuations[-1].id
    continuations[-1].overrideReason = "Operator retained this page"
    value.services[0].scope = value.services[0].scope[:1]
    for page in value.pages:
        if "repair" in page.serviceScopeIds:
            page.serviceScopeIds["repair"] = [identifier for identifier in page.serviceScopeIds["repair"] if identifier == "step-0"]
    reduced = reconcile_proposal_pages(value)
    assert preserved_id in {page.id for page in reduced.pages}
    assert not [page for page in reduced.pages if page.id != preserved_id and page.category == "scope" and page.title.endswith(" · continued")]


@pytest.mark.asyncio
async def test_no_photo_composition_is_complete_deterministic_and_preserves_manual_page():
    original = composition_document()
    before = original.model_dump(mode="json")
    async with proposal_browser() as browser:
        result = await compose_proposal(original, browser_page=browser)
        assert not result.coverage
        assert not any(item["problems"] for item in result.measurements)
        assert result.document.pages[0].layout.id == "cover.branded"
        result.document.pages[1].title = "My chosen heading"
        result.document.pages[1].locked = True
        again = await compose_proposal(result.document, browser_page=browser)
        assert again.document == result.document
        assert not again.changes
    assert original.model_dump(mode="json") == before
    assert calculate_proposal(result.document).totalCents == 120000


@pytest.mark.asyncio
async def test_long_scope_materials_and_summary_continue_without_losing_or_duplicating_text():
    document = composition_document()
    document.services[0].scope = [
        ScopeItem(
            id=f"stage-{index}",
            text=f"Stage {index}: " + "Preserve this confirmed scope wording. " * 5,
        )
        for index in range(35)
    ]
    document.services[0].materials = [
        ScopeItem(id=f"material-{index}", text="Confirmed material allowance. " * 5)
        for index in range(8)
    ]
    document.summary = "Project overview with all confirmed details retained. " * 100
    document = ProposalDocument.model_validate(document.model_dump())
    result = await compose_proposal(document)
    assert not result.coverage
    assert len(result.document.pages) > 6
    assert result.changes
    assert result.document.summary == document.summary
    assert result.document.services == document.services
    assert not any(item["problems"] for item in result.measurements)


@pytest.mark.asyncio
async def test_locked_overflow_is_reported_without_mutating_the_source():
    document = plan_pages(composition_document())
    document.pages[0].locked = True
    document.summary = "A long confirmed summary. " * 300
    before = document.model_dump()
    with pytest.raises(CompositionError, match="Unlock") as error:
        await compose_proposal(document)
    assert error.value.page_id == document.pages[0].id
    assert error.value.problems
    assert document.model_dump() == before


def test_coverage_detects_hidden_scope_missing_offer_and_duplicate_items():
    document = plan_pages(composition_document())
    assert not validate_content_coverage(document)
    scope = next(page for page in document.pages if page.category == "scope")
    duplicate = scope.model_copy(update={"id": "duplicate"}, deep=True)
    document.pages.append(duplicate)
    assert any(item["code"] == "duplicate_content" for item in validate_content_coverage(document))
    scope.hidden = duplicate.hidden = True
    next(page for page in document.pages if page.category == "pricing").hidden = True
    codes = {item["code"] for item in validate_content_coverage(document)}
    assert {"missing_content", "missing_offer"} <= codes
    assert not validate_composed_proposal(document).ready


@pytest.mark.asyncio
async def test_six_services_and_mutually_exclusive_package_offers_do_not_sum_alternatives():
    document = composition_document()
    services = []
    for index in range(6):
        service = deepcopy(document.services[0].model_dump())
        service.update(id=f"service-{index}", title=f"Confirmed service {index + 1}")
        services.append(service)
    data = document.model_dump()
    data.update(
        services=services,
        offers=[
            {
                "id": "base",
                "title": "Base project",
                "serviceIds": [service["id"] for service in services[:3]],
            },
            {
                "id": "package",
                "title": "Complete project",
                "serviceIds": [service["id"] for service in services],
                "pricingBasis": "package",
                "packagePriceCents": 600000,
            },
        ],
        selection={"offerId": "package"},
    )
    result = await compose_proposal(ProposalDocument.model_validate(data))
    assert not result.coverage
    assert calculate_proposal(result.document).totalCents == 600000
    assert len([page for page in result.document.pages if page.category == "scope"]) >= 2


@pytest.mark.asyncio
async def test_long_investment_rows_continue_with_the_same_financial_total():
    document = composition_document()
    data = document.model_dump()
    data["services"] = [
        {
            **deepcopy(data["services"][0]),
            "id": f"service-{index}",
            "title": f"Service {index}: " + "Confirmed project work and material allowance " * 3,
        }
        for index in range(24)
    ]
    data["offers"][0]["serviceIds"] = [service["id"] for service in data["services"]]
    data["pages"] = [make_page("pricing.offers", "investments", offerIds=["one"]).model_dump()]
    result = await compose_proposal(ProposalDocument.model_validate(data))
    assert len(result.document.pages) > 1
    atoms = [
        atom for page in result.document.pages for atom in content_atoms(result.document, page)
    ]
    assert len(atoms) == len(set(atoms)) == 24
    assert calculate_proposal(result.document).totalCents == 2_880_000


@pytest.mark.asyncio
async def test_long_warranty_terms_split_and_retain_exact_source_references():
    data = composition_document().model_dump()
    data["services"][0].update(warrantyIds=["policy"], noWarrantyConfirmed=False)
    data["warranties"] = [
        {
            "id": "policy",
            "version": 1,
            "title": "Confirmed warranty",
            "durationMonths": 24,
            "approved": True,
            "terms": [
                {"id": f"term-{index}", "text": "Confirmed policy condition. " * 8}
                for index in range(25)
            ],
        }
    ]
    result = await compose_proposal(ProposalDocument.model_validate(data))
    assert not result.coverage
    assert len([page for page in result.document.pages if page.category == "warranty"]) > 1
    assert (
        result.document.warranties[0].terms
        == ProposalDocument.model_validate(data).warranties[0].terms
    )
