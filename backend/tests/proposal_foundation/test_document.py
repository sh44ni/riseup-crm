from copy import deepcopy
from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_finance import calculate_proposal, validate_proposal


def proposal(**updates):
    data = {
        "brand": {"id": "riseup", "version": 1},
        "services": [
            {
                "id": "solar",
                "title": "Solar R&R",
                "pricingModel": "per_unit",
                "quantity": "9",
                "unitPriceCents": 20000,
            },
            {"id": "repair", "title": "Tile repair", "fixedPriceCents": 395000},
            {"id": "maintenance", "title": "Maintenance", "fixedPriceCents": 75000},
        ],
        "offers": [{"id": "included", "serviceIds": ["solar", "repair", "maintenance"]}],
        "paymentSchedule": {
            "milestones": [
                {"id": "deposit", "kind": "fixed", "amountCents": 100000},
                {"id": "progress", "kind": "percent", "basisPoints": 3000},
                {"id": "finish", "kind": "balance"},
            ]
        },
    }
    return ProposalDocument.model_validate({**data, **updates})


def test_three_service_total_and_payments_are_exact():
    result = calculate_proposal(proposal())
    assert result.totalCents == 650000
    assert result.paymentAmountsCents == {"deposit": 100000, "progress": 195000, "finish": 355000}
    assert result.errors == []


def test_alternatives_and_package_never_double_count_services():
    document = proposal(
        offers=[
            {"id": "repair-only", "serviceIds": ["repair"]},
            {
                "id": "package",
                "serviceIds": ["repair", "maintenance"],
                "pricingBasis": "package",
                "packagePriceCents": 420000,
                "optionalServiceIds": ["solar"],
            },
        ],
        selection={"offerId": "package", "addonServiceIds": ["solar"]},
    )
    result = calculate_proposal(document)
    assert [item.totalCents for item in result.offers] == [395000, 600000]
    assert result.totalCents == 600000
    assert result.totalCents != sum(item.totalCents for item in result.offers)


def test_multiple_offers_require_selection_and_missing_price_stays_unknown():
    document = proposal(
        offers=[{"id": "a", "serviceIds": ["repair"]}, {"id": "b", "serviceIds": ["solar"]}]
    )
    assert calculate_proposal(document).totalCents is None
    data = document.model_dump(mode="json")
    data["selection"]["offerId"] = "a"
    data["services"][1]["fixedPriceCents"] = None
    result = calculate_proposal(ProposalDocument.model_validate(data))
    assert result.totalCents is None
    assert "missing_price" in {error.code for error in result.errors}


def test_zero_price_is_valid_and_different_from_missing():
    document = proposal(
        services=[{"id": "complimentary", "fixedPriceCents": 0}],
        offers=[{"id": "one", "serviceIds": ["complimentary"]}],
        paymentSchedule={},
    )
    assert calculate_proposal(document).totalCents == 0
    assert not any(error.code == "missing_price" for error in calculate_proposal(document).errors)


def test_package_does_not_require_component_prices():
    document = proposal(
        services=[{"id": "repair"}],
        offers=[
            {
                "id": "package",
                "serviceIds": ["repair"],
                "pricingBasis": "package",
                "packagePriceCents": 50000,
            }
        ],
        paymentSchedule={},
    )
    assert calculate_proposal(document).totalCents == 50000
    assert not any(error.code == "missing_price" for error in calculate_proposal(document).errors)


def test_fractional_quantity_rounds_half_up_to_a_cent():
    document = proposal(
        services=[
            {"id": "one", "pricingModel": "per_unit", "quantity": "0.125", "unitPriceCents": 100}
        ],
        offers=[{"id": "one", "serviceIds": ["one"]}],
        paymentSchedule={},
    )
    assert document.services[0].quantity == Decimal("0.125")
    assert calculate_proposal(document).totalCents == 13


def test_discounts_and_tax_round_in_defined_order():
    document = proposal(
        services=[
            {
                "id": "one",
                "fixedPriceCents": 10001,
                "discount": {"kind": "fixed", "amountCents": 1000},
            }
        ],
        offers=[
            {
                "id": "one",
                "serviceIds": ["one"],
                "discount": {"kind": "percent", "basisPoints": 1000},
                "taxBasisPoints": 825,
            }
        ],
        paymentSchedule={},
    )
    result = calculate_proposal(document)
    assert result.offers[0].subtotalCents == 9001
    assert result.offers[0].discountCents == 900
    assert result.offers[0].taxCents == 668
    assert result.totalCents == 8769


def test_over_discount_and_payment_overallocation_block_readiness():
    document = proposal()
    data = document.model_dump(mode="json")
    data["offers"][0]["discount"] = {"kind": "fixed", "amountCents": 999999}
    assert "excess_discount" in {
        issue.code for issue in calculate_proposal(ProposalDocument.model_validate(data)).errors
    }
    data = document.model_dump(mode="json")
    data["paymentSchedule"]["milestones"][0]["amountCents"] = 999999
    assert "payment_overallocation" in {
        issue.code for issue in calculate_proposal(ProposalDocument.model_validate(data)).errors
    }


def test_percentage_rounding_remainder_belongs_to_balance():
    document = proposal(
        services=[{"id": "one", "fixedPriceCents": 101}],
        offers=[{"id": "one", "serviceIds": ["one"]}],
        paymentSchedule={
            "milestones": [
                {"id": "a", "kind": "percent", "basisPoints": 3333},
                {"id": "b", "kind": "percent", "basisPoints": 3333},
                {"id": "c", "kind": "balance"},
            ]
        },
    )
    assert calculate_proposal(document).paymentAmountsCents == {"a": 34, "b": 34, "c": 33}


@pytest.mark.parametrize(
    "change",
    [
        {"schemaVersion": 2},
        {"documentType": "legacy"},
        {"html": "<script>bad()</script>"},
        {"selection": {"offerId": "unknown"}},
        {"selection": {"offerId": "included", "addonServiceIds": ["repair"]}},
        {"services": [{"id": "repeat"}, {"id": "repeat"}]},
        {"offers": [{"id": "one", "serviceIds": ["solar", "solar"]}]},
        {"offers": [{"id": "one", "serviceIds": ["unknown"]}]},
        {
            "services": [
                {"id": "solar", "fixedPriceCents": -1},
                {"id": "repair"},
                {"id": "maintenance"},
            ]
        },
        {
            "services": [
                {"id": "solar", "fixedPriceCents": 1.1},
                {"id": "repair"},
                {"id": "maintenance"},
            ]
        },
        {"services": [{"id": "solar", "quantity": "NaN"}, {"id": "repair"}, {"id": "maintenance"}]},
        {
            "services": [
                {"id": "solar", "unitPriceCents": 1},
                {"id": "repair"},
                {"id": "maintenance"},
            ]
        },
        {
            "paymentSchedule": {
                "milestones": [
                    {"id": "balance", "kind": "balance"},
                    {"id": "fixed", "kind": "fixed", "amountCents": 1},
                ]
            }
        },
    ],
)
def test_ambiguous_or_unsafe_data_is_rejected(change):
    with pytest.raises(ValidationError):
        proposal(**change)


def test_sparse_draft_is_allowed_but_not_commercially_ready():
    document = ProposalDocument(brand={"id": "riseup", "version": 1})
    result = validate_proposal(document)
    assert not result.ready
    assert {
        "missing_offers",
        "missing_field",
        "unapproved_company",
        "missing_brand",
        "unapproved_payments",
        "missing_pages",
    }.issubset({issue.code for issue in result.errors})


def test_json_roundtrip_preserves_manual_layouts_crops_and_terms():
    data = proposal().model_dump(mode="json")
    data["assets"] = [
        {
            "id": "roof",
            "storageKey": "originals/roof.jpg",
            "sha256": "a" * 64,
            "width": 1200,
            "height": 800,
        }
    ]
    data["placements"] = [{"id": "hero", "assetId": "roof", "x": 0.25, "zoom": 1.5}]
    data["pages"] = [
        {
            "id": "cover",
            "category": "cover",
            "layout": {"id": "cover.hero", "version": 1},
            "placementIds": ["hero"],
            "locked": True,
        }
    ]
    document = ProposalDocument.model_validate(data)
    copied = ProposalDocument.model_validate_json(document.model_dump_json())
    assert copied == document
    before = deepcopy(copied)
    copied.title = "Manual change"
    assert copied.pages == before.pages
    assert copied.placements == before.placements


@pytest.mark.parametrize(
    "storage_key", ["https://host/image.jpg", "../secret.jpg", "/absolute.jpg", "a/../secret.jpg"]
)
def test_assets_are_references_not_arbitrary_fetch_urls(storage_key):
    with pytest.raises(ValidationError):
        proposal(
            assets=[
                {
                    "id": "roof",
                    "storageKey": storage_key,
                    "sha256": "a" * 64,
                    "width": 10,
                    "height": 10,
                }
            ]
        )
