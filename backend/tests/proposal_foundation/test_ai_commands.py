from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.schemas.proposal_ai_commands import ProposalCommandBatch
from app.schemas.proposal_catalog import ServiceCatalogEntry, WarrantyCatalogEntry
from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_ai_commands import ProposalCommandContext, apply_proposal_commands
from app.services.proposal_ai_questions import missing_proposal_questions
from app.services.proposal_composition import plan_pages
from app.services.proposal_finance import calculate_proposal, validate_proposal
from app.services.proposal_locks import enforce_ai_locks
from app.services.proposal_validation import validate_composed_proposal
from tests.proposal_foundation.test_composition import composition_document


def batch(*commands):
    return ProposalCommandBatch.model_validate(
        {"commands": list(commands), "summary": "Requested document edit"}
    )


def test_ai_image_caption_and_crop_require_human_review_before_delivery():
    from uuid import uuid4

    from app.schemas.proposal_media import MediaAttachment
    from app.services.proposal_image_processing import prepare_proposal_image
    from app.services.proposal_media_edits import attach_media
    from tests.proposal_foundation.test_media import image_bytes, upload_options

    document = plan_pages(composition_document())
    prepared = prepare_proposal_image(image_bytes(), upload_options(document.id), uuid4())
    document = attach_media(document, prepared.manifest, MediaAttachment(placementId="photo"))
    changed = apply_proposal_commands(
        document,
        batch(
            {
                "action": "adjust_image",
                "placementId": "photo",
                "adjustment": {"caption": "Suggested condition", "zoom": 2},
            }
        ),
        ProposalCommandContext(message="Caption and crop the photo"),
    )
    assert not document.pendingReview
    assert any(
        item.target == "media" and item.targetId == "photo" for item in changed.pendingReview
    )
    assert not validate_composed_proposal(changed).ready


def test_targeted_price_change_preserves_scope_pages_identity_and_all_unrelated_values():
    document = plan_pages(composition_document())
    before = document.model_dump(mode="json")
    changed = apply_proposal_commands(
        document,
        batch(
            {
                "action": "service_price",
                "serviceId": "repair",
                "pricingModel": "fixed",
                "amountCents": 75000,
                "evidence": "Change repair to $750",
            }
        ),
        ProposalCommandContext(message="Change repair to $750"),
    )
    assert changed.services[0].fixedPriceCents == 75000
    assert changed.services[0].scope == document.services[0].scope
    assert changed.pages == document.pages
    assert changed.customer == document.customer
    assert document.model_dump(mode="json") == before
    assert changed.pendingReview
    assert not validate_composed_proposal(changed).ready


def test_invented_prices_are_rejected_atomically_even_after_an_earlier_valid_command():
    document = composition_document()
    with pytest.raises(ValueError, match="not provided"):
        apply_proposal_commands(
            document,
            batch(
                {"action": "project_text", "title": "New proposed title"},
                {
                    "action": "service_price",
                    "serviceId": "repair",
                    "pricingModel": "fixed",
                    "amountCents": 999900,
                    "evidence": "Use $750 for repair",
                },
            ),
            ProposalCommandContext(message="Use $750 for repair"),
        )
    assert document.title == "Roof repair & maintenance"
    assert document.services[0].fixedPriceCents == 120000


def test_unknown_unit_quantity_stays_unknown_and_does_not_default_to_one():
    document = composition_document()
    changed = apply_proposal_commands(
        document,
        batch(
            {
                "action": "service_price",
                "serviceId": "repair",
                "pricingModel": "per_unit",
                "amountCents": 20000,
                "unit": "panels",
                "evidence": "$200 per panel",
            }
        ),
        ProposalCommandContext(message="$200 per panel"),
    )
    assert changed.services[0].quantity is None
    assert calculate_proposal(changed).totalCents is None
    assert "missing_quantity" in {item.code for item in validate_proposal(changed).errors}
    quantified = apply_proposal_commands(
        changed,
        batch(
            {
                "action": "service_price",
                "serviceId": "repair",
                "pricingModel": "per_unit",
                "amountCents": 20000,
                "quantity": "9",
                "unit": "panels",
                "evidence": "9 panels at $200 each",
            }
        ),
        ProposalCommandContext(message="9 panels at $200 each"),
    )
    assert quantified.services[0].quantity == Decimal(9)
    assert calculate_proposal(quantified).totalCents == 180000


@pytest.mark.parametrize(
    "command",
    [
        {"action": "service_text", "serviceId": "repair", "confirmed": True},
        {"action": "project_text", "company": {"approved": True}},
        {"action": "run_sql", "sql": "DELETE FROM estimates"},
        {"action": "payments", "milestones": [], "approved": True},
        {"action": "project_text", "pendingReview": []},
        {"action": "project_text", "html": "<script>bad()</script>"},
    ],
    ids=["scope-approval", "company-approval", "sql", "payment-approval", "review-bypass", "html"],
)
def test_command_allowlist_rejects_approval_execution_and_arbitrary_markup_fields(command):
    with pytest.raises(ValidationError):
        batch(command)


def test_unapproved_or_invented_warranties_are_rejected_and_catalog_versions_are_pinned():
    document = composition_document()
    command = {
        "action": "service_warranty",
        "serviceId": "repair",
        "policy": {"id": "labor", "version": 1},
    }
    with pytest.raises(ValueError, match="approved catalog"):
        apply_proposal_commands(
            document, batch(command), ProposalCommandContext(message="Use standard coverage")
        )
    entry = WarrantyCatalogEntry(
        approved=True,
        definition={
            "id": "labor",
            "version": 1,
            "title": "Labor warranty",
            "durationMonths": 24,
            "approved": True,
            "terms": [{"id": "term", "text": "Exact approved coverage."}],
        },
    )
    result = apply_proposal_commands(
        document,
        batch(command),
        ProposalCommandContext(message="Use standard coverage", catalog=[entry]),
    )
    assert result.warranties[0] == entry.definition
    assert result.services[0].warrantyIds == ["labor"]
    assert not result.services[0].confirmed


def test_identity_requires_actual_operator_values_and_never_guesses_a_linked_customer():
    document = composition_document()
    with pytest.raises(ValueError, match="Identity values"):
        apply_proposal_commands(
            document,
            batch(
                {
                    "action": "identity_text",
                    "customerName": "Invented Person",
                    "evidence": "Use the existing customer",
                }
            ),
            ProposalCommandContext(message="Use the existing customer"),
        )
    document.customer.clientId = 10
    with pytest.raises(ValueError, match="explicit CRM"):
        apply_proposal_commands(
            document,
            batch(
                {"action": "identity_text", "customerName": "John Smith", "evidence": "John Smith"}
            ),
            ProposalCommandContext(message="John Smith"),
        )


def test_locked_payment_page_protects_total_and_locked_scope_protects_policy_dependencies():
    document = plan_pages(composition_document())
    next(page for page in document.pages if page.category == "payments").locked = True
    changed = document.model_copy(deep=True)
    changed.services[0].fixedPriceCents = 250000
    with pytest.raises(ValueError, match="locked"):
        enforce_ai_locks(document, changed)
    document = composition_document()
    document.services[0].locked = True
    changed = document.model_copy(deep=True)
    changed.offers[0].discount = {"kind": "fixed", "amountCents": 10000}
    changed = ProposalDocument.model_validate(changed.model_dump(warnings=False))
    with pytest.raises(ValueError, match="locked"):
        enforce_ai_locks(document, changed)


def test_operator_supplied_custom_warranty_is_drafted_exactly_and_cannot_self_approve():
    document = composition_document()
    source = "Use a 2-year workmanship warranty. Covers the defined repair only."
    command = {
        "action": "draft_warranty",
        "serviceIds": ["repair"],
        "id": "custom-labor",
        "title": "Workmanship warranty",
        "durationMonths": 24,
        "terms": [{"id": "term", "text": "Covers the defined repair only."}],
        "evidence": source,
    }
    result = apply_proposal_commands(
        document, batch(command), ProposalCommandContext(message=source)
    )
    assert result.warranties[0].durationMonths == 24
    assert not result.warranties[0].approved
    assert result.services[0].warrantyIds == ["custom-labor"]
    assert not validate_composed_proposal(result).ready
    command["durationMonths"] = 420
    with pytest.raises(ValueError, match="duration was not provided"):
        apply_proposal_commands(document, batch(command), ProposalCommandContext(message=source))


def test_missing_question_fallback_only_asks_about_relevant_unknown_facts():
    document = composition_document()
    document.services[0].scope = []
    assert missing_proposal_questions(document, {"classify_image"}) == []
    questions = missing_proposal_questions(document, {"service_text"})
    assert len(questions) == 1
    assert "work steps" in questions[0]


def test_approved_catalog_rates_are_authoritative_and_existing_manual_prices_are_preserved():
    document = composition_document()
    entry = ServiceCatalogEntry(
        approved=True,
        definition={
            "id": "repair-standard",
            "version": 1,
            "title": "Roof repair",
            "defaultPriceCents": 75000,
            "scopeTemplate": [{"id": "step", "text": "Approved repair scope."}],
        },
    )
    context = ProposalCommandContext(message="Use the standard service", catalog=[entry])
    command = {
        "action": "service_text",
        "serviceId": "repair",
        "catalog": {"id": "repair-standard", "version": 1},
    }
    preserved = apply_proposal_commands(document, batch(command), context)
    assert preserved.services[0].fixedPriceCents == 120000
    command["useCatalogPricing"] = True
    standard = apply_proposal_commands(document, batch(command), context)
    assert standard.services[0].fixedPriceCents == 75000
    assert standard.services[0].catalog.version == 1
    assert not standard.services[0].confirmed
    command["serviceId"] = "new-repair"
    command["useCatalogPricing"] = False
    unpriced = apply_proposal_commands(document, batch(command), context)
    assert unpriced.services[-1].fixedPriceCents is None
