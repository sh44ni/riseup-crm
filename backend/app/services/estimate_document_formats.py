"""Keep canonical snapshots out of legacy cost calculators and renderers."""


def require_legacy_estimate_payload(data, template_key=None):
    if template_key == "proposal_studio" or (
        isinstance(data, dict) and data.get("documentType") == "composed-proposal"
    ):
        message = "Use the authenticated Proposal Studio endpoints for this document format"
        raise ValueError(message)
