"""Database-backed recording, outcome, retry and access-control integration tests."""

import base64
import io
from ipaddress import IPv6Address
import time
from datetime import timedelta
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import pytest
from PIL import Image
from sqlalchemy import select

from app.models.panther import PantherConversation, PantherTurn
from app.services.form_token import issue_form_token
from app.services.panther_recording import utcnow

pytestmark = pytest.mark.asyncio
SERVICE_KEY = "panther-integration-key"


@pytest.fixture(autouse=True)
def website_service(monkeypatch, client):
    client.headers["x-forwarded-for"] = str(IPv6Address((0x20010DB8 << 96) | (uuid4().int >> 32)))

    async def verify(key, *_args):
        return {"id": 1} if key == SERVICE_KEY else None

    monkeypatch.setattr("app.core.panther_auth.verify_client_key", verify)
    monkeypatch.setattr(
        "app.services.email_service.send_customer_welcome_inquiry_email", AsyncMock()
    )
    monkeypatch.setattr("app.services.email_service.send_internal_lead_alert_email", AsyncMock())


async def create(client):
    identifier, token = str(uuid4()), uuid4().hex + uuid4().hex
    headers = {"x-api-key": SERVICE_KEY, "x-panther-token": token}
    response = await client.post(
        "/api/public/panther/conversations",
        headers=headers,
        json={"id": identifier, "token": token, "entryPage": "/roof-repair?private=value"},
    )
    assert response.status_code == 200, response.text
    return f"/api/public/panther/conversations/{identifier}", headers


async def begin(client, path, headers, **extra):
    payload = {"turnId": str(uuid4()), "text": "My tile roof is leaking in Oceanside.", **extra}
    response = await client.post(f"{path}/turns", headers=headers, json=payload)
    assert response.status_code == 200, response.text
    return payload, response.json()


async def finish(client, path, headers, payload, started):
    response = await client.post(
        f"{path}/turns/{payload['turnId']}",
        headers=headers,
        json={
            "leaseId": started["leaseId"],
            "reply": "I can help arrange an inspection.",
            "ballparkCard": {
                "serviceLabel": "Roof repair",
                "low": 500,
                "high": 1500,
                "monthly": 50,
            },
        },
    )
    assert response.status_code == 200, response.text
    return response


async def test_saved_before_reply_and_retry_does_not_duplicate(client, db, auth_owner):
    path, headers = await create(client)
    payload, started = await begin(client, path, headers)
    recorded = (await client.get(path, headers=headers)).json()
    assert len(recorded["messages"]) == 1
    assert recorded["entryPage"] == "/roof-repair"
    assert recorded["outcome"] == "pending"
    assert (await client.post(f"{path}/turns", headers=headers, json=payload)).status_code == 409
    await finish(client, path, headers, payload, started)
    replay = await client.post(f"{path}/turns", headers=headers, json=payload)
    assert replay.json()["state"] == "complete"
    assert replay.json()["result"]["ballparkCard"]["low"] == 500
    recorded = (await client.get(path, headers=headers)).json()
    assert [m["role"] for m in recorded["messages"]] == ["user", "assistant"]
    inbox = await client.get("/api/admin/panther/conversations", headers=auth_owner)
    assert inbox.status_code == 200, inbox.text
    assert inbox.json()["total"] == 1
    assert inbox.json()["items"][0]["messageCount"] == 2


async def test_ownership_and_service_authentication(client, auth_owner, user_no_permissions, db):
    path, headers = await create(client)
    await begin(client, path, headers)
    assert (
        await client.get(path, headers={"x-api-key": SERVICE_KEY, "x-panther-token": "wrong"})
    ).status_code == 404
    assert (
        await client.get(path, headers={"x-panther-token": headers["x-panther-token"]})
    ).status_code == 401
    assert (await client.get("/api/admin/panther/conversations")).status_code == 401
    from tests.factories import login_as

    denied = await login_as(user_no_permissions, db)
    assert (await client.get("/api/admin/panther/conversations", headers=denied)).status_code == 403


async def test_interrupted_turn_recovers_with_original_photo_and_fences_old_worker(client, db):
    path, headers = await create(client)
    stream = io.BytesIO()
    Image.new("RGB", (24, 24), "red").save(stream, format="PNG")
    payload, started = await begin(
        client,
        path,
        headers,
        images=[
            {
                "mediaType": "image/png",
                "base64Data": base64.b64encode(stream.getvalue()).decode(),
            }
        ],
    )
    turn = await db.get(PantherTurn, payload["turnId"])
    turn.started_at = utcnow() - timedelta(minutes=3)
    await db.commit()
    recovered = await client.post(f"{path}/turns", headers=headers, json={**payload, "images": []})
    assert recovered.status_code == 200, recovered.text
    assert recovered.json()["leaseId"] != started["leaseId"]
    assert recovered.json()["images"][0]["mediaType"] == "image/jpeg"
    stale = await client.post(
        f"{path}/turns/{payload['turnId']}",
        headers=headers,
        json={"leaseId": started["leaseId"], "reply": "Old worker"},
    )
    assert stale.status_code == 409
    await finish(client, path, headers, payload, recovered.json())
    recorded = (await client.get(path, headers=headers)).json()
    photo = recorded["messages"][0]["attachments"][0]
    assert (await client.get(f"{path}/photos/{photo}", headers=headers)).headers[
        "content-type"
    ] == "image/jpeg"
    other_path, other_headers = await create(client)
    assert (
        await client.get(f"{other_path}/photos/{photo}", headers=other_headers)
    ).status_code == 404


def lead_payload(path, headers):
    with patch("app.services.form_token.time.time", return_value=time.time() - 10):
        token, _ = issue_form_token(form_id="panther-chat")
    return {
        "fullName": "Panther Integration Homeowner",
        "phone": "(760) 622-8421",
        "email": "panther-integration@example.test",
        "zip": "92054",
        "city": "Oceanside",
        "address": "Oceanside, CA 92054",
        "serviceType": "Roof Repair",
        "notes": "Roof leak; requested inspection.",
        "formType": "ai_panther",
        "leadSource": "website_ai_panther",
        "formToken": token,
        "turnstileToken": "mock-token",
        "telemetry": {
            "trustedPointerEvents": 4,
            "trustedKeyEvents": 18,
            "focusTransitions": 2,
            "pasteCount": 0,
            "viewportWidth": 1280,
        },
        "pantherConversation": {"id": path.split("/")[-1], "token": headers["x-panther-token"]},
    }


async def test_new_lead_existing_merge_failed_capture_and_atomic_links(client, db, auth_owner):
    path, headers = await create(client)
    await client.post(f"{path}/capture-failed", headers=headers)
    assert (await client.get(path, headers=headers)).json()["outcome"] == "capture_failed"
    browser_headers = {
        "user-agent": "Mozilla/5.0 Chrome/124.0 Safari/537.36",
        "referer": "https://riseuprac.com/",
    }
    first = await client.post(
        "/api/estimate", headers=browser_headers, json=lead_payload(path, headers)
    )
    assert first.status_code == 200 and first.json().get("leadId"), first.text
    lead_id = first.json()["leadId"]
    recorded = (await client.get(path, headers=headers)).json()
    assert recorded["outcome"] == "new_lead"
    assert recorded["lead"]["id"] == lead_id
    assert recorded["lead"]["brief"] is None
    assert recorded["lead"]["name"] == "Your request"
    again = await client.post(
        "/api/estimate", headers=browser_headers, json=lead_payload(path, headers)
    )
    assert again.json()["leadId"] == lead_id
    assert again.json()["merged"] is False
    second_path, second_headers = await create(client)
    merged = await client.post(
        "/api/estimate", headers=browser_headers, json=lead_payload(second_path, second_headers)
    )
    assert merged.json()["leadId"] == lead_id and merged.json()["merged"] is True
    assert (await client.get(second_path, headers=second_headers)).json()[
        "outcome"
    ] == "existing_lead"
    inbox = (await client.get("/api/admin/panther/conversations", headers=auth_owner)).json()
    assert inbox["counts"]["new_lead"] == 1 and inbox["counts"]["existing_lead"] == 1
    assert inbox["items"][0]["lead"]["brief"]
    filtered = (
        await client.get(
            "/api/admin/panther/conversations",
            headers=auth_owner,
            params={
                "outcome": "existing_lead",
                "service": "Roof Repair",
                "assignee": "Unassigned",
                "days": 0,
            },
        )
    ).json()
    assert filtered["total"] == 1
    assert filtered["items"][0]["outcome"] == "existing_lead"
    assert filtered["services"] == ["Roof Repair"]
    assert filtered["assignees"] == ["Unassigned"]


async def test_end_and_inactivity_have_honest_no_lead_outcome(client, db):
    path, headers = await create(client)
    payload, started = await begin(client, path, headers)
    await finish(client, path, headers, payload, started)
    assert (await client.post(f"{path}/end", headers=headers)).status_code == 200
    ended = (await client.get(path, headers=headers)).json()
    assert ended["status"] == "ended" and ended["outcome"] == "no_lead"
    assert ended["endReason"] == "visitor_ended"
    assert (
        await client.post(
            f"{path}/turns",
            headers=headers,
            json={"turnId": str(uuid4()), "text": "Another question"},
        )
    ).status_code == 409
    path2, headers2 = await create(client)
    p2, s2 = await begin(client, path2, headers2)
    await finish(client, path2, headers2, p2, s2)
    conversation = await db.scalar(
        select(PantherConversation).where(PantherConversation.id == path2.split("/")[-1])
    )
    conversation.last_activity_at = utcnow() - timedelta(minutes=31)
    await db.commit()
    inactive = (await client.get(path2, headers=headers2)).json()
    assert inactive["status"] == "ended" and inactive["endReason"] == "inactivity"


async def test_empty_widget_sessions_are_excluded_from_inbox(client, auth_owner):
    await create(client)
    result = await client.get("/api/admin/panther/conversations", headers=auth_owner)
    assert result.json()["total"] == 0


async def test_scoped_staff_cannot_read_unassigned_or_anonymous_transcripts(client, db):
    from app.models.client import Lead
    from tests.factories import login_as, make_user

    user = await make_user(
        db, role="panther_scoped_reader", permissions=["reports.view:all", "leads.view:assigned"]
    )
    auth = await login_as(user, db)
    path, headers = await create(client)
    response = await client.post(
        "/api/estimate",
        json=lead_payload(path, headers),
        headers={
            "user-agent": "Mozilla/5.0 Chrome/124.0 Safari/537.36",
            "referer": "https://riseuprac.com/",
        },
    )
    assert response.json().get("leadId"), response.text
    anonymous, anonymous_headers = await create(client)
    await begin(client, anonymous, anonymous_headers)
    assert (await client.get("/api/admin/panther/conversations", headers=auth)).json()["total"] == 0
    identifier = path.split("/")[-1]
    assert (
        await client.get(f"/api/admin/panther/conversations/{identifier}", headers=auth)
    ).status_code == 404
    lead = await db.get(Lead, response.json()["leadId"])
    lead.assigned_to_user_id = user.id
    await db.commit()
    scoped = (await client.get("/api/admin/panther/conversations", headers=auth)).json()
    assert scoped["total"] == 1
    assert scoped["items"][0]["id"] == identifier


async def test_blocked_submissions_never_become_successful_captures(
    client, auth_owner, monkeypatch
):
    from types import SimpleNamespace

    monkeypatch.setattr(
        "app.api.public.estimate.validate_public_submission",
        AsyncMock(return_value=SimpleNamespace(is_blocked=True)),
    )
    path, headers = await create(client)
    response = await client.post("/api/estimate", json=lead_payload(path, headers))
    assert response.json() == {"ok": True}
    await client.post(f"{path}/capture-failed", headers=headers)
    snapshot = (await client.get(path, headers=headers)).json()
    assert snapshot["status"] == "blocked"
    assert snapshot["outcome"] == "no_lead"
    assert snapshot["lead"] is None
    inbox = (await client.get("/api/admin/panther/conversations", headers=auth_owner)).json()
    assert inbox["total"] == 1
