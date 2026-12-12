"""Tests for bot filtering and duration clamping in analytics tracking."""

import inspect
import uuid

import pytest
from sqlalchemy import text

from app.services import marketing_analytics_service
from app.services.marketing_analytics_service import fetch_web_analytics

BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "ua",
    [
        "",
        "   ",
        "Mozilla/5.0 (compatible; Googlebot/2.1)",
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/124.0.0.0",
        "curl/8.0",
        "python-requests/2.31.0",
    ],
)
async def test_track_ignores_bot_user_agents(client, db, ua: str):
    sid = f"bot-{uuid.uuid4().hex[:12]}"
    headers = {"cf-connecting-ip": "203.0.113.10", "user-agent": ua}
    res = await client.post(
        "/api/track",
        headers=headers,
        json={
            "sessionId": sid,
            "eventType": "call",
            "pagePath": "/services",
            "durationMs": 5000,
        },
    )
    assert res.status_code == 200
    assert res.json() == {"ok": True, "ignored": "bot"}

    for stmt in (
        text("SELECT COUNT(*) FROM analytics_events WHERE session_id = :sid"),
        text("SELECT COUNT(*) FROM activity_log WHERE session_id = :sid"),
        text("SELECT COUNT(*) FROM call_events WHERE session_id = :sid"),
    ):
        count = (await db.execute(stmt, {"sid": sid})).scalar_one()
        assert count == 0


@pytest.mark.asyncio
async def test_track_persists_browser_event_and_clamps_duration(client, db):
    headers = {"cf-connecting-ip": "203.0.113.11", "user-agent": BROWSER_UA}

    # Extreme duration clamps to 1800000 (30 min)
    sid_extreme = f"ext-{uuid.uuid4().hex[:12]}"
    res = await client.post(
        "/api/track",
        headers=headers,
        json={
            "sessionId": sid_extreme,
            "eventType": "session_end",
            "pagePath": "/roof-repair",
            "durationMs": 99999999,
        },
    )
    assert res.status_code == 200
    assert res.json() == {"ok": True}

    dur_queries = (
        text("SELECT duration_ms FROM analytics_events WHERE session_id = :sid"),
        text("SELECT duration_ms FROM activity_log WHERE session_id = :sid"),
    )
    for stmt in dur_queries:
        dur = (await db.execute(stmt, {"sid": sid_extreme})).scalar_one()
        assert dur == 1800000

    # Negative duration normalizes to None
    sid_neg = f"neg-{uuid.uuid4().hex[:12]}"
    res_neg = await client.post(
        "/api/track",
        headers=headers,
        json={
            "sessionId": sid_neg,
            "eventType": "session_end",
            "pagePath": "/roof-repair",
            "durationMs": -500,
        },
    )
    assert res_neg.status_code == 200
    assert res_neg.json() == {"ok": True}

    for stmt in dur_queries:
        dur_neg = (await db.execute(stmt, {"sid": sid_neg})).scalar_one()
        assert dur_neg is None


@pytest.mark.asyncio
async def test_marketing_analytics_clamps_historical_duration(db):
    source = inspect.getsource(marketing_analytics_service.fetch_web_analytics)
    assert "LEAST(duration_ms, 1800000)" in source

    sid = f"hist-{uuid.uuid4().hex[:12]}"
    await db.execute(
        text(
            """
            INSERT INTO analytics_events (
                session_id, event_type, page_path, duration_ms, created_at
            ) VALUES (:sid, 'session_end', '/estimate', 99999999, NOW())
            """
        ),
        {"sid": sid},
    )

    stats = await fetch_web_analytics(db, None, None, 1, None, "24h")
    assert stats["avgDurationMs"] <= 1800000
    assert stats["avgDurationMs"] > 0
