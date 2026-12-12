from uuid import UUID

import pytest
from sqlalchemy import select, text

from app.core.actor_context import set_actor
from app.models.proposal_document import ProposalRevision
from app.services.proposal_contact_sync import sync_proposal_contacts
from app.services.proposal_documents import read_proposal
from tests.proposal_foundation.test_crm_integration import create
from tests.proposal_foundation.test_crm_integration import PREFIX
from tests.proposal_foundation.test_crm_integration import crm_db as crm_db
from tests.proposal_foundation.test_crm_integration import studio_api as studio_api


@pytest.mark.asyncio
async def test_contact_sync_appends_reviewable_drafts_and_retains_issued_identity(studio_api):
    client, _state, db = studio_api
    initial = await create(client, customer={"clientId": 10})
    identifier = UUID(initial["document"]["id"])
    set_actor(None)
    await sync_proposal_contacts(
        db,
        client_id=10,
        lead_id=None,
        changes={"name": "Updated customer", "address": "New confirmed address"},
    )
    latest = await read_proposal(db, identifier, 1)
    assert latest.revision == 2
    assert latest.customer.name == "Updated customer"
    assert any(item.target == "identity" for item in latest.pendingReview)
    original = await db.scalar(
        select(ProposalRevision.document).where(
            ProposalRevision.document_id == identifier, ProposalRevision.revision == 1
        )
    )
    assert original["customer"]["name"] == "CRM customer"
    actor = (
        await db.execute(
            select(ProposalRevision.actor_kind, ProposalRevision.actor_id).where(
                ProposalRevision.document_id == identifier, ProposalRevision.revision == 2
            )
        )
    ).one()
    assert actor.actor_kind == "sync"
    assert actor.actor_id is None
    await db.execute(
        text("UPDATE estimates SET status='sent' WHERE template_key='proposal_studio'")
    )
    issued_email = await db.scalar(
        text("SELECT customer_email FROM estimates WHERE template_key='proposal_studio'")
    )
    await sync_proposal_contacts(
        db, client_id=10, lead_id=None, changes={"email": "changed@example.invalid"}
    )
    latest = await read_proposal(db, identifier, 1)
    assert latest.revision == 3
    assert latest.customer.email == "changed@example.invalid"
    assert (
        await db.scalar(
            text("SELECT customer_email FROM estimates WHERE template_key='proposal_studio'")
        )
        == issued_email
    )
    await sync_proposal_contacts(
        db, client_id=10, lead_id=None, changes={"email": "changed@example.invalid"}
    )
    assert (await read_proposal(db, identifier, 1)).revision == 3
    await db.execute(
        text("UPDATE estimates SET status='accepted' WHERE template_key='proposal_studio'")
    )
    await sync_proposal_contacts(
        db, client_id=10, lead_id=None, changes={"name": "Should not change acceptance"}
    )
    assert (await read_proposal(db, identifier, 1)).revision == 3


@pytest.mark.asyncio
async def test_historical_contact_restore_is_reviewable_and_append_only(studio_api):
    client, _state, db = studio_api
    initial = await create(client, customer={"clientId": 10})
    identifier = UUID(initial["document"]["id"])
    set_actor(None)
    await sync_proposal_contacts(db, client_id=10, lead_id=None, changes={"name": "New CRM identity"})
    await db.commit()
    response = await client.post(PREFIX + "/" + str(identifier) + "/restore",
                                 json={"revision": 1, "expectedRevision": 2})
    assert response.status_code == 200, response.text
    restored = response.json()["document"]
    assert restored["revision"] == 3
    assert restored["customer"]["name"] == "CRM customer"
    assert any(item["id"] == "restore-identity-review" for item in restored["pendingReview"])
    previous = await db.scalar(select(ProposalRevision.document).where(
        ProposalRevision.document_id == identifier, ProposalRevision.revision == 2))
    assert previous["customer"]["name"] == "New CRM identity"
