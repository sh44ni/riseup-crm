import pytest
from pydantic import ValidationError

from app.schemas.proposal_manual import ProposalManualRequest
from app.services.proposal_composition import plan_pages
from app.services.proposal_finance import validate_proposal
from app.services.proposal_manual import apply_manual_proposal_command
from tests.proposal_foundation.test_composition import composition_document


def policy_document():
    document = composition_document()
    document.warranties = [
        {
            "id": "labor",
            "version": 1,
            "title": "QA coverage",
            "durationMonths": 12,
            "terms": [{"id": "term", "text": "Only the stated repair is covered."}],
            "approved": True,
        }
    ]
    return plan_pages(type(document).model_validate(document.model_dump(warnings=False)))


def test_unassigned_policy_blocks_export_until_assigned_to_covered_services():
    document = policy_document()
    assert "unassigned_warranty" in {issue.code for issue in validate_proposal(document).errors}
    document.services[0].warrantyIds, document.services[0].noWarrantyConfirmed = ["labor"], False
    assert "unassigned_warranty" not in {issue.code for issue in validate_proposal(document).errors}


def test_manual_policy_removal_repairs_pages_and_requires_new_coverage_confirmation():
    document = policy_document()
    document.services[0].warrantyIds, document.services[0].noWarrantyConfirmed = ["labor"], False
    request = ProposalManualRequest(
        command={"action": "remove_warranty", "warrantyId": "labor"}, expectedRevision=1
    )
    result = apply_manual_proposal_command(document, request.command)
    assert not result.warranties
    assert not result.services[0].warrantyIds
    assert not result.services[0].confirmed
    assert not result.services[0].noWarrantyConfirmed
    assert all("labor" not in page.warrantyIds for page in result.pages)
    assert document.warranties
    assert "missing_warranty" in {issue.code for issue in validate_proposal(result).errors}


def test_manual_structural_requests_are_closed_and_protect_locked_dependencies():
    document = policy_document()
    document.services[0].warrantyIds, document.services[0].noWarrantyConfirmed = ["labor"], False
    document.services[0].locked = True
    request = ProposalManualRequest(
        command={"action": "remove_warranty", "warrantyId": "labor"}, expectedRevision=1
    )
    with pytest.raises(ValueError, match="locked"):
        apply_manual_proposal_command(document, request.command)
    assert document.services[0].warrantyIds == ["labor"]
    with pytest.raises(ValidationError):
        ProposalManualRequest(
            command={"action": "remove_service", "serviceId": "repair", "approved": True},
            expectedRevision=1,
        )


def test_unselected_optional_service_still_needs_a_real_nonnegative_price():
    document = plan_pages(composition_document())
    optional = document.services[0].model_copy(deep=True)
    optional.id, optional.fixedPriceCents = "maintenance", None
    document.services.append(optional)
    document.offers[0].optionalServiceIds = [optional.id]
    result = validate_proposal(document)
    assert result.totalCents == 120000
    assert any(
        issue.code == "missing_price" and issue.path == "services.maintenance"
        for issue in result.errors
    )
    optional.fixedPriceCents = 10000
    from app.schemas.proposal_document import Discount

    optional.discount = Discount(kind="fixed", amountCents=20000)
    assert any(
        issue.code == "excess_discount" and issue.path == "services.maintenance"
        for issue in validate_proposal(document).errors
    )


def test_package_only_components_can_remain_unpriced_without_becoming_zero_cost():
    document = plan_pages(composition_document())
    document.services[0].fixedPriceCents = None
    document.offers[0].pricingBasis, document.offers[0].packagePriceCents = "package", 120000
    result = validate_proposal(document)
    assert result.totalCents == 120000
    assert not any(issue.code == "missing_price" for issue in result.errors)
