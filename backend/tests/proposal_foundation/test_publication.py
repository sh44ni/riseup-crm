"""Published revisions, customer option selection and exact CRM acceptance."""

from decimal import Decimal
from uuid import UUID, uuid4

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from app.services.proposal_business import business_projection

from tests.proposal_foundation.test_composition import composition_document
from tests.proposal_foundation.test_crm_integration import (  # noqa: F401
    PREFIX,
    create,
    crm_db,
    studio_api,
)


async def reviewed(client):
    initial = await create(client, customer={"clientId": 10})
    document = composition_document().model_dump(mode="json")
    document["id"] = initial["document"]["id"]
    document["customer"] = initial["document"]["customer"]
    document["property"] = initial["document"]["property"]
    document["property"]["address"] = "Example property"
    document["services"].append(
        {
            **document["services"][0],
            "id": "clean",
            "title": "Gutter cleaning",
            "fixedPriceCents": 25000,
            "scope": [{"id": "clean-1", "text": "Clean gutters."}],
        }
    )
    document["offers"][0]["optionalServiceIds"] = ["clean"]
    path = PREFIX + "/" + document["id"]
    result = await client.put(path, json={"document": document, "expectedRevision": 1})
    assert result.status_code == 200, result.text
    return path, result.json()["document"]


@pytest.mark.asyncio
async def test_publication_selection_acceptance_retry_and_frozen_pdf(studio_api):
    client, state, db = studio_api
    path, document = await reviewed(client)
    published = await client.post(path + "/publish", json={"expectedRevision": 2})
    assert published.status_code == 200, published.text
    publication = published.json()
    again = await client.post(path + "/publish", json={"expectedRevision": 2})
    assert again.json() == publication
    assert await db.scalar(text("SELECT count(*) FROM activities")) == 1
    token = publication["url"].rsplit("/", 1)[1]
    portal = "/api/proposal/" + token
    original_pdf = await client.get(portal + "/pdf")
    assert original_pdf.content.startswith(b"%PDF")
    public = await client.get(portal)
    assert public.status_code == 200, public.text
    assert public.json()["proposal"]["selected"]["totalCents"] == 120000
    assert "storage" not in public.text.lower()
    selection = {"offerId": "one", "addonServiceIds": ["clean"]}
    quote = await client.post(portal + "/selection", json=selection)
    assert quote.json()["totalCents"] == 145000
    assert [p["amountCents"] for p in quote.json()["payments"]] == [29000, 116000]
    signing = {"signatureName": "Synthetic customer", "agreed": True, "selection": selection}
    forged = await client.post(portal, json={**signing, "totalCents": 1})
    assert forged.status_code == 422
    accepted = await client.post(portal, json=signing)
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["totalCents"] == 145000
    assert (await client.post(portal, json=signing)).json() == accepted.json()
    assert await db.scalar(text("SELECT count(*) FROM jobs")) == 1
    assert await db.scalar(text("SELECT contract_value FROM jobs")) == Decimal("1450.00")
    assert await db.scalar(text("SELECT count(*) FROM proposal_acceptances")) == 1
    assert await db.scalar(text("SELECT count(*) FROM activities")) == 2
    final = (await client.get(portal)).json()["proposal"]
    assert final["status"] == "accepted" and not final["canAccept"]
    assert final["selected"]["totalCents"] == 145000
    assert (await client.get(portal + "/pdf")).content == original_pdf.content
    projection = await business_projection(db, UUID(document["id"]), 1)
    assert projection["totalCents"] == 145000
    assert projection["source"]["addonServiceIds"] == ["clean"]
    assert projection["acceptanceId"]
    assert (
        await client.put(path, json={"document": document, "expectedRevision": 2})
    ).status_code == 409
    assert (await client.get("/api/proposal/" + "x" * 43)).status_code == 404
    for statement in (
        "UPDATE proposal_publications SET token='changed'",
        "UPDATE proposal_acceptances SET total_cents=1",
        "DELETE FROM proposal_artifacts",
        "TRUNCATE proposal_artifacts CASCADE",
    ):
        with pytest.raises(DBAPIError, match="immutable"):
            async with db.begin_nested():
                await db.execute(text(statement))


@pytest.mark.asyncio
async def test_failed_email_publication_does_not_supersede_active_link(studio_api):
    client, _state, db = studio_api
    path, document = await reviewed(client)
    first = (await client.post(path + "/publish", json={"expectedRevision": 2})).json()
    document["title"] = "Revised proposal"
    saved = await client.put(path, json={"document": document, "expectedRevision": 2})
    assert saved.status_code == 200, saved.text
    pending = await client.post(path + "/publish", json={"expectedRevision": 3, "channel": "email"})
    assert pending.status_code == 200, pending.text
    old_portal = "/api/proposal/" + first["url"].rsplit("/", 1)[1]
    assert (await client.get(old_portal)).json()["proposal"]["canAccept"]
    assert (await business_projection(db, UUID(document["id"]), 1))["source"]["revision"] == 2
    assert await db.scalar(text("SELECT count(*) FROM activities")) == 1
    latest = await client.post(path + "/publish", json={"expectedRevision": 3})
    assert latest.status_code == 200
    assert (await client.get(old_portal)).json()["proposal"]["status"] == "superseded"
    assert (
        await client.post(
            old_portal,
            json={
                "signatureName": "Customer",
                "agreed": True,
                "selection": {"offerId": "one"},
            },
        )
    ).status_code == 409
    assert await db.scalar(text("SELECT count(*) FROM jobs")) == 0


@pytest.mark.asyncio
async def test_email_provider_failure_exact_retry_and_durable_success(studio_api, monkeypatch):
    from app.api.admin import proposal_studio_delivery

    client, _state, db = studio_api
    path, _document = await reviewed(client)
    publication = await client.post(
        path + "/publish", json={"expectedRevision": 2, "channel": "email"}
    )
    request = {
        "requestId": str(uuid4()),
        "publicationId": publication.json()["publicationId"],
        "recipient": "synthetic@example.invalid",
        "message": "Please review <scope>.",
    }
    attempts = []

    async def provider(identifier, message, pdf):
        attempts.append((identifier, message, pdf))
        return (
            ("unknown", None, "provider_response_uncertain")
            if len(attempts) == 1
            else ("sent", "synthetic-provider-id", None)
        )

    monkeypatch.setattr(proposal_studio_delivery, "send_proposal_message", provider)
    first = await client.post(path + "/send", json=request)
    assert first.status_code == 200, first.text
    assert first.json()["status"] == "unknown"
    from app.services import proposal_delivery
    from datetime import UTC, timedelta
    actual_datetime = proposal_delivery.datetime
    class ExpiredClock:
        @staticmethod
        def now(_timezone):
            return actual_datetime.now(UTC) + timedelta(hours=25)
    monkeypatch.setattr(proposal_delivery, "datetime", ExpiredClock)
    expired = await client.post(path + "/send", json=request)
    assert expired.status_code == 409
    assert len(attempts) == 1
    monkeypatch.setattr(proposal_delivery, "datetime", actual_datetime)
    assert await db.scalar(text("SELECT count(*) FROM activities")) == 0
    assert (
        await db.scalar(text("SELECT status FROM estimates WHERE template_key='proposal_studio'"))
        == "draft"
    )
    second = await client.post(path + "/send", json=request)
    assert second.json()["status"] == "sent"
    assert attempts[0] == attempts[1]
    assert "&lt;scope&gt;" in attempts[0][1]["html"]
    assert "license" not in attempts[0][1]["html"].lower()
    assert (await client.post(path + "/send", json=request)).json() == second.json()
    assert len(attempts) == 2
    assert await db.scalar(text("SELECT count(*) FROM activities")) == 1
    assert await db.scalar(text("SELECT count(*) FROM proposal_deliveries")) == 1
    conflict = await client.post(path + "/send", json={**request, "message": "Different"})
    assert conflict.status_code == 409


@pytest.mark.asyncio
async def test_accepting_issued_quote_retains_later_unshared_draft_and_correct_pdf_dispatch(studio_api):
    from app.api.admin.estimates import get_estimate_pdf
    client, state, db = studio_api
    path, document = await reviewed(client)
    publication = (await client.post(path + "/publish", json={"expectedRevision": 2})).json()
    document["title"] = "Later unshared working draft"
    changed = await client.put(path, json={"document": document, "expectedRevision": 2})
    assert changed.status_code == 200, changed.text
    token = publication["url"].rsplit("/", 1)[1]
    response = await client.post("/api/proposal/" + token, json={"signatureName": "Synthetic customer",
        "agreed": True, "selection": {"offerId": "one", "addonServiceIds": ["clean"]}})
    assert response.status_code == 200, response.text
    reopened = (await client.get(path)).json()
    assert reopened["document"]["revision"] == 2
    assert reopened["document"]["title"] == "Roof repair & maintenance"
    assert reopened["accepted"]["totalCents"] == 145000
    assert not reopened["permissions"]["canEdit"]
    assert await db.scalar(text("SELECT document->>'title' FROM proposal_revisions WHERE document_id=:id AND revision=3"), {"id": UUID(document["id"])}) == "Later unshared working draft"
    estimate_id = await db.scalar(text("SELECT estimate_id FROM proposal_estimate_links WHERE document_id=:id"), {"id": UUID(document["id"])})
    redirected = await get_estimate_pdf(estimate_id, state.user, db)
    assert redirected.status_code == 307
    assert redirected.headers["location"].endswith("revision=2")
