"""Concise clarification fallback when a model omits an essential unanswered question."""

from app.services.proposal_validation import validate_composed_proposal


def missing_proposal_questions(document, actions: set[str]) -> list[str]:
    codes = {issue.code for issue in validate_composed_proposal(document).errors}
    questions = []
    if "missing_service_input" in codes:
        missing = [
            name
            for service in document.services
            for name in service.requiredInputs
            if not service.inputs.get(name, "").strip()
        ]
        questions.append(
            "What are the confirmed values for " + ", ".join(dict.fromkeys(missing))[:500] + "?"
        )
    if "service_text" in actions and "missing_scope" in codes:
        questions.append(
            "What work steps, material allowances and exclusions should each service include?"
        )
    if actions & {"service_text", "service_price"} and codes & {
        "missing_price",
        "missing_quantity",
        "missing_unit",
    }:
        questions.append(
            "What prices, unit rates, quantities and units apply to the unpriced services?"
        )
    if "service_text" in actions and "missing_warranty" in codes:
        questions.append(
            "Which warranty terms apply, or should any service explicitly have no warranty?"
        )
    if "offer" in actions and "missing_selection" in codes:
        questions.append("Which offer should be the selected project for the payment schedule?")
    if "remove_service" in actions and "missing_price" in codes:
        questions.append("What package price should apply after removing this service?")
    return questions[:3]
