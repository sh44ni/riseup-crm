"""Unit & integration tests for RiseUp Panther lead capture, scoring, and analytics."""

import time
from unittest.mock import patch

import pytest
from sqlalchemy import text

from app.services.form_token import issue_form_token
from app.services.scoring import calculate_lead_score

BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)


def _aged_form_token() -> str:
    past = time.time() - 10
    with patch("app.services.form_token.time.time", return_value=past):
        token, _ = issue_form_token(form_id="panther-chat")
    return token


def test_panther_lead_scoring_awards_qualification_and_vision_bonus():
    score_plain, _, _ = calculate_lead_score({
        "serviceType": "Tile Roof Lift & Relay",
        "phone": "(760) 622-8421",
        "zip": "92054",
        "roofSqf": 2000,
        "formType": "ai_panther",
        "leadSource": "website_ai_panther",
        "visionAnalyzed": False,
    })
    score_vision, priority_vision, factors_vision = calculate_lead_score({
        "serviceType": "Tile Roof Lift & Relay",
        "phone": "(760) 622-8421",
        "zip": "92054",
        "roofSqf": 2000,
        "formType": "ai_panther",
        "leadSource": "website_ai_panther",
        "visionAnalyzed": True,
    })
    assert score_vision == min(100, score_plain + 10)
    assert priority_vision == "hot"
    assert any("Panther Vision" in f for f in factors_vision)


@pytest.mark.asyncio
async def test_panther_lead_ingest_and_merge_not_blocked(client, db):
    notes = (
        "[RiseUp Panther v1.0 — Qualified Intake]\n"
        "• Service & Urgency: Tile Roof Lift & Relay (Urgent Repair)\n"
        "• Property: Oceanside 92054 · ~2,000 sq ft\n"
        "• Ballpark Shared: $16,500 – $22,000 (~$154/mo)\n"
        "• Photo Triage: Cracked concrete tile near valley.\n"
        "• Homeowner Context: Wants morning callback"
    )
    payload = {
        "fullName": "Elena Vance",
        "phone": "(760) 622-8421",
        "email": "elena.vance@example.com",
        "zip": "92054",
        "city": "Oceanside",
        "address": "Oceanside, CA 92054",
        "serviceType": "Tile Roof Lift & Relay",
        "service_type": "residential",
        "roof_sqf": 2000,
        "estimated_value": 19250,
        "notes": notes,
        "formType": "ai_panther",
        "leadSource": "website_ai_panther",
        "visionAnalyzed": True,
        "formToken": _aged_form_token(),
        "turnstileToken": "mock-turnstile-token",
        "telemetry": {
            "trustedPointerEvents": 4,
            "trustedKeyEvents": 18,
            "focusTransitions": 2,
            "pasteCount": 0,
            "viewportWidth": 1280,
        },
    }
    res = await client.post(
        "/api/estimate",
        json=payload,
        headers={"user-agent": BROWSER_UA, "referer": "https://riseuprac.com/"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert isinstance(body.get("leadId"), int)
    lead_id = body["leadId"]

    row = (
        await db.execute(
            text(
                "SELECT form_type, lead_source, lead_source_detail, lead_score "
                "FROM leads WHERE id = :lid"
            ),
            {"lid": lead_id},
        )
    ).first()
    assert row is not None
    assert row.form_type == "ai_panther"
    assert row.lead_source == "website_ai_panther"
    assert "Panther" in (row.lead_source_detail or "")
    assert row.lead_score >= 70

    act = (
        await db.execute(
            text("SELECT title FROM activities WHERE entity_type = 'lead' AND entity_id = :lid"),
            {"lid": lead_id},
        )
    ).first()
    assert act is not None
    assert "RiseUp Panther AI Lead Captured" in act.title

    # Second inquiry merges into existing active lead cleanly
    payload["formToken"] = _aged_form_token()
    res2 = await client.post(
        "/api/estimate",
        json=payload,
        headers={"user-agent": BROWSER_UA, "referer": "https://riseuprac.com/"},
    )
    assert res2.status_code == 200
    body2 = res2.json()
    assert body2["leadId"] == lead_id
    assert body2["merged"] is True


@pytest.mark.asyncio
async def test_panther_track_events_and_marketing_analytics_rollup(client, db, auth_owner):
    sid = "panther-test-session-001"
    headers = {
        "user-agent": BROWSER_UA,
        "host": "riseuprac.com",
        "origin": "https://riseuprac.com",
        "referer": "https://riseuprac.com/services/tile-roofing",
        "x-forwarded-for": "76.176.42.10",
    }
    for et, lbl in [
        ("ai_chat_open", "RiseUp Panther Opened"),
        ("ai_chat_message", "Panther Chat Turn"),
        ("ai_chat_message", "Panther Chat Turn"),
        ("ai_vision_upload", "Roof Photo Analyzed (Panther Vision)"),
        ("ai_ballpark_quote", "Panther Ballpark Quoted"),
        ("ai_lead_captured", "RiseUp Panther Lead Captured"),
    ]:
        r = await client.post(
            "/api/track",
            json={"sessionId": sid, "eventType": et, "pagePath": "/services/tile-roofing", "label": lbl},
            headers=headers,
        )
        assert r.status_code == 200
        assert r.json() == {"ok": True}

    res = await client.get("/api/admin/marketing/analytics?timeframe=30d", headers=auth_owner)
    assert res.status_code == 200
    data = res.json()
    ai_chat = data.get("aiChat")
    assert ai_chat is not None
    assert ai_chat["sessionsOpened"] >= 1
    assert ai_chat["messagesSent"] >= 2
    assert ai_chat["visionPhotosAnalyzed"] >= 1
    assert ai_chat["ballparksQuoted"] >= 1
    assert ai_chat["leadsCaptured"] >= 1
    assert ai_chat["chatConversionRate"] > 0

    feed_types = {item["event_type"] for item in data.get("activityFeed", [])}
    assert {"ai_chat_open", "ai_vision_upload", "ai_lead_captured"} <= feed_types
