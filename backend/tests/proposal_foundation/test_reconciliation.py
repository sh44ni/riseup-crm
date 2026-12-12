from app.schemas.proposal_document import ProposalService, TextRange, WarrantySnapshot
from app.services.proposal_ai_commands import ProposalCommandContext, apply_proposal_commands
from app.services.proposal_composition import make_page, plan_pages
from app.services.proposal_coverage import validate_content_coverage
from app.services.proposal_finance import validate_proposal
from app.services.proposal_locks import enforce_ai_locks
from app.services.proposal_reconciliation import reconcile_proposal_pages
from tests.proposal_foundation.test_ai_commands import batch
from tests.proposal_foundation.test_composition import composition_document


def test_scope_replacement_reuses_the_existing_page_and_does_not_leave_empty_continuations():
    document = plan_pages(composition_document())
    scope = next(page for page in document.pages if page.category == "scope")
    scope.serviceScopeIds = {"repair": ["repair-1"]}
    changed = apply_proposal_commands(
        document,
        batch(
            {
                "action": "service_text",
                "serviceId": "repair",
                "scope": [{"id": "new-step", "text": "New operator-provided scope."}],
            }
        ),
        ProposalCommandContext(message="Replace the scope"),
    )
    result = reconcile_proposal_pages(changed)
    assert not validate_content_coverage(result)
    assert len(result.pages) == len(document.pages)
    assert next(page for page in result.pages if page.category == "scope").id == scope.id


def test_shorter_summary_replaces_existing_ranges_without_duplicating_text():
    document = plan_pages(composition_document())
    midpoint = len(document.summary) // 2
    document.pages[0].summaryRange = TextRange(start=0, end=midpoint)
    continuation = make_page("appendix.text", "summary-tail")
    continuation.showSummary, continuation.summaryRange = (
        True,
        TextRange(start=midpoint, end=len(document.summary)),
    )
    document.pages.append(continuation)
    changed = apply_proposal_commands(
        document,
        batch({"action": "project_text", "summary": "Short summary."}),
        ProposalCommandContext(message="Shorten the summary"),
    )
    result = reconcile_proposal_pages(changed)
    assert not validate_content_coverage(result)
    assert result.pages[0].showSummary
    assert result.pages[0].summaryRange is None
    assert not any(page.id == continuation.id for page in result.pages)


def test_new_payment_ids_replace_old_selectors_without_duplicate_schedules():
    document = plan_pages(composition_document())
    source = "Use 20% deposit at signing and the balance at completion"
    changed = apply_proposal_commands(
        document,
        batch(
            {
                "action": "payments",
                "evidence": source,
                "milestones": [
                    {
                        "id": "new-deposit",
                        "title": "Deposit",
                        "trigger": "At signing",
                        "kind": "percent",
                        "basisPoints": 2000,
                    },
                    {
                        "id": "new-final",
                        "title": "Completion",
                        "trigger": "At completion",
                        "kind": "balance",
                    },
                ],
            }
        ),
        ProposalCommandContext(message=source),
    )
    result = reconcile_proposal_pages(changed)
    assert not validate_content_coverage(result)
    assert len([page for page in result.pages if page.category == "payments"]) == 1


def test_replaced_custom_policy_keeps_the_existing_warranty_page_position_and_identity():
    document = composition_document()
    document.warranties = [
        WarrantySnapshot(
            id="old",
            version=1,
            title="Old warranty",
            durationMonths=12,
            approved=True,
            terms=[{"id": "old-term", "text": "Old approved term."}],
        )
    ]
    document.services[0].warrantyIds, document.services[0].noWarrantyConfirmed = ["old"], False
    document = plan_pages(document)
    page = next(page for page in document.pages if page.category == "warranty")
    source = "Use a 2-year warranty. Covers the defined repair only."
    changed = apply_proposal_commands(
        document,
        batch(
            {
                "action": "draft_warranty",
                "serviceIds": ["repair"],
                "id": "new",
                "title": "New warranty",
                "durationMonths": 24,
                "terms": [{"id": "new-term", "text": "Covers the defined repair only."}],
                "evidence": source,
            }
        ),
        ProposalCommandContext(message=source),
    )
    result = reconcile_proposal_pages(changed)
    assert not validate_content_coverage(result)
    assert [policy.id for policy in result.warranties] == ["new"]
    assert result.pages.index(
        next(item for item in result.pages if item.id == page.id)
    ) == document.pages.index(page)


def test_locked_service_allows_unrelated_new_work_and_unassigned_work_blocks_finalization():
    original = composition_document()
    original.services[0].locked = True
    changed = original.model_copy(deep=True)
    changed.services.append(
        ProposalService(
            id="additional",
            title="Additional work",
            fixedPriceCents=50000,
            confirmed=True,
            noWarrantyConfirmed=True,
            scope=[{"id": "step", "text": "Confirmed additional work."}],
        )
    )
    assert "unassigned_service" in {item.code for item in validate_proposal(changed).errors}
    changed.offers[0].serviceIds.append("additional")
    enforce_ai_locks(original, changed)
