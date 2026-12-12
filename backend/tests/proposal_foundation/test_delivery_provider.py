"""Provider wire contract uses one stable key; uncertain responses never claim success."""

import hashlib
from uuid import uuid4

import httpx
import pytest

from app.core.config import settings
from app.services.proposal_delivery import send_proposal_message


@pytest.mark.asyncio
async def test_provider_idempotency_and_uncertain_success(monkeypatch):
    from app.services import proposal_delivery
    monkeypatch.setattr(settings, "RESEND_API_KEY", "synthetic-provider-key")
    captured = []
    def provider(request):
        captured.append(request)
        if len(captured) == 1:
            return httpx.Response(409, json={"name": "concurrent_idempotent_requests"})
        if len(captured) == 2:
            return httpx.Response(200, json={"id": "synthetic-receipt"})
        return httpx.Response(200, json={"unexpected": True})
    original_client = httpx.AsyncClient
    monkeypatch.setattr(proposal_delivery.httpx, "AsyncClient", lambda **kwargs: original_client(
        transport=httpx.MockTransport(provider), **kwargs))
    identifier = uuid4()
    pdf = b"synthetic-immutable-pdf-bytes"
    message = {"from": "qa@example.invalid", "to": ["customer@example.invalid"],
        "subject": "Synthetic estimate", "html": "<p>Reviewed scope.</p>",
        "pdfSha256": hashlib.sha256(pdf).hexdigest(), "filename": "estimate.pdf"}
    assert (await send_proposal_message(identifier, message, pdf))[0] == "unknown"
    assert (await send_proposal_message(identifier, message, pdf))[:2] == ("sent", "synthetic-receipt")
    assert captured[0].headers["Idempotency-Key"] == captured[1].headers["Idempotency-Key"]
    assert captured[0].content == captured[1].content
    assert (await send_proposal_message(identifier, message, pdf))[0] == "unknown"
    assert (await send_proposal_message(identifier, message, b"changed"))[0] == "failed"
    assert len(captured) == 3
