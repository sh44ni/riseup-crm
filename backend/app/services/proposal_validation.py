"""Finalization preflight; rendered fit and media authorization are checked separately."""

from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_coverage import validate_content_coverage
from app.services.proposal_finance import ProposalEvaluation, ProposalIssue, validate_proposal


def validate_composed_proposal(document: ProposalDocument) -> ProposalEvaluation:
    result = validate_proposal(document)
    for review in document.pendingReview:
        result.errors.append(
            ProposalIssue(code="review_needed", path=f"review.{review.id}", message=review.message)
        )
    for issue in validate_content_coverage(document):
        result.errors.append(
            ProposalIssue(
                code=issue["code"],
                path=issue["path"],
                message="Present all confirmed content exactly once before finalization",
            )
        )
    return result
