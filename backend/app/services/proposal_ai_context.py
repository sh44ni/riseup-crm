"""Compact, explicitly untrusted document context with no secret/storage settings."""

import json
import re

from app.schemas.proposal_document import ProposalDocument

SECRET_PATTERN = re.compile(r"\bsk-[A-Za-z0-9_-]{20,}")
MAX_TOOL_CONTEXT_CHARS = 160_000


def redact_ai_secrets(text: str) -> str:
    return SECRET_PATTERN.sub("[redacted API key]", text)


def _image_metadata(asset):
    return {
        field: getattr(asset, field)
        for field in (
            "id",
            "width",
            "height",
            "origin",
            "classification",
            "classificationConfirmed",
        )
    }


def compact_proposal_context(document: ProposalDocument) -> dict:
    return {
        "revision": document.revision,
        "title": document.title,
        "customer": document.customer.model_dump(mode="json"),
        "company": document.company.model_dump(mode="json"),
        "property": document.property.model_dump(mode="json"),
        "summary": document.summary[:2000],
        "services": [
            {
                "id": item.id,
                "title": item.title,
                "locked": item.locked,
                "pricingModel": item.pricingModel,
                "fixedPriceCents": item.fixedPriceCents,
                "unitPriceCents": item.unitPriceCents,
                "quantity": str(item.quantity) if item.quantity is not None else None,
                "unit": item.unit,
                "scopeItems": len(item.scope),
                "warrantyIds": item.warrantyIds,
                "requiredInputs": item.requiredInputs,
                "inputs": item.inputs,
            }
            for item in document.services
        ],
        "offers": [item.model_dump(mode="json") for item in document.offers],
        "selection": document.selection.model_dump(mode="json"),
        "pages": [
            {
                "id": page.id,
                "layout": page.layout.model_dump(),
                "title": page.title,
                "category": page.category,
                "serviceIds": page.serviceIds,
                "placementIds": page.placementIds,
                "locked": page.locked,
                "hidden": page.hidden,
            }
            for page in document.pages
        ],
        "images": [_image_metadata(asset) for asset in document.assets],
        "pendingReview": [item.model_dump(mode="json") for item in document.pendingReview],
    }


def read_proposal_section(document: ProposalDocument, section: str, ids: list[str]):
    if section == "project":
        result = {
            "title": document.title,
            "subtitle": document.subtitle,
            "summary": document.summary,
            "customer": document.customer.model_dump(),
            "property": document.property.model_dump(),
            "company": document.company.model_dump(),
        }
    elif section == "payments":
        result = document.paymentSchedule.model_dump(mode="json")
    elif section == "images":
        result = {
            "assets": [
                _image_metadata(item) for item in document.assets if not ids or item.id in ids
            ],
            "placements": [item.model_dump(mode="json") for item in document.placements],
        }
    else:
        result = [
            item.model_dump(mode="json")
            for item in getattr(document, section)
            if not ids or item.id in ids
        ]
    if len(json.dumps(result)) > MAX_TOOL_CONTEXT_CHARS:
        message = "Read fewer targeted IDs; this section exceeds the bounded tool context"
        raise ValueError(message)
    return result
