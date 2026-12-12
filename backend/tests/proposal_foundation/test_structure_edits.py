import pytest

from app.schemas.proposal_ai_commands import ProposalCommandBatch
from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_ai_commands import ProposalCommandContext, apply_proposal_commands
from app.services.proposal_composition import make_page, plan_pages
from app.services.proposal_coverage import validate_content_coverage
from tests.proposal_foundation.test_composition import composition_document


def document_with_options():
    document = composition_document()
    second = document.services[0].model_copy(deep=True)
    second.id, second.title = "maintenance", "Maintenance"
    document.services.append(second)
    document.offers.append(
        document.offers[0].model_copy(
            update={
                "id": "complete",
                "serviceIds": ["repair", "maintenance"],
                "pricingBasis": "package",
                "packagePriceCents": 200000,
            }
        )
    )
    document.selection.offerId = "complete"
    return plan_pages(ProposalDocument.model_validate(document.model_dump()))


def execute(document, action, **values):
    message = "Apply the requested structural change"
    return apply_proposal_commands(
        document,
        ProposalCommandBatch.model_validate(
            {
                "commands": [{"action": action, "evidence": message, **values}],
                "summary": message,
            }
        ),
        ProposalCommandContext(message=message),
    )


def test_removing_component_clears_package_price_and_preserves_unrelated_page():
    document = document_with_options()
    extra = make_page("scope.expanded", "manual", serviceIds=["repair"], title="My heading")
    document.pages.append(extra)
    result = execute(document, "remove_service", serviceId="maintenance")
    assert result.offers[1].packagePriceCents is None
    assert result.selection.offerId == "complete"
    assert next(page for page in result.pages if page.id == extra.id) == extra
    assert document.offers[1].packagePriceCents == 200000
    assert result.pendingReview


def test_remove_offer_keeps_shared_work_and_clears_removed_selection():
    document = document_with_options()
    result = execute(document, "remove_offer", offerId="complete", removeExclusiveServices=True)
    assert [service.id for service in result.services] == ["repair"]
    assert [offer.id for offer in result.offers] == ["one"]
    assert result.selection.offerId is None
    assert not validate_content_coverage(result)


def test_grouping_continuations_preserves_every_scope_item_once_and_first_page_id():
    document = document_with_options()
    document.pages = [page for page in document.pages if page.category != "scope"]
    first = make_page(
        "scope.detailed", "first", serviceIds=["repair"], serviceScopeIds={"repair": []}
    )
    second = make_page(
        "scope.expanded",
        "continued",
        serviceIds=["repair"],
        serviceScopeIds={"repair": ["repair-1"]},
    )
    third = make_page("scope.detailed", "maintenance", serviceIds=["maintenance"])
    document.pages[1:1] = [first, second, third]
    result = execute(
        document, "group_services", serviceIds=["repair", "maintenance"], title="Included work"
    )
    scopes = [page for page in result.pages if page.category == "scope"]
    assert len(scopes) == 1
    assert scopes[0].id == first.id
    assert scopes[0].layout.id == "scope.two-column"
    assert result.services == document.services
    assert not validate_content_coverage(result)


def test_structural_edits_cannot_remove_or_regroup_locked_work():
    document = document_with_options()
    document.services[1].locked = True
    with pytest.raises(ValueError, match="locked"):
        execute(document, "remove_service", serviceId="maintenance")
    document.services[1].locked = False
    next(page for page in document.pages if page.category == "scope").locked = True
    with pytest.raises(ValueError, match="locked"):
        execute(document, "group_services", serviceIds=["repair", "maintenance"])
