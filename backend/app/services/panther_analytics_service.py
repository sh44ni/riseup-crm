"""Aggregates RiseUp Panther v1.0 chat, vision, ballpark, and lead metrics for CRM analytics."""

from __future__ import annotations

from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession


async def fetch_panther_analytics(
    db: AsyncSession,
    time_params: dict[str, Any],
    time_filter: str,
    leads_time_filter: str,
) -> dict[str, Any]:
    """Return RiseUp Panther engagement and lead-capture totals for the requested window."""
    default_payload: dict[str, Any] = {
        "sessionsOpened": 0,
        "messagesSent": 0,
        "visionPhotosAnalyzed": 0,
        "ballparksQuoted": 0,
        "leadsCaptured": 0,
        "chatConversionRate": 0.0,
    }
    try:
        events_q = text(f"""
            SELECT
                COUNT(DISTINCT CASE WHEN event_type = 'ai_chat_open' THEN session_id END) AS sessions_opened,
                COUNT(CASE WHEN event_type = 'ai_chat_message' THEN 1 END) AS messages_sent,
                COUNT(CASE WHEN event_type = 'ai_vision_upload' THEN 1 END) AS vision_photos_analyzed,
                COUNT(CASE WHEN event_type = 'ai_ballpark_quote' THEN 1 END) AS ballparks_quoted,
                COUNT(CASE WHEN event_type = 'ai_lead_captured' THEN 1 END) AS tracked_leads
            FROM analytics_events
            WHERE event_type IN (
                'ai_chat_open', 'ai_chat_message', 'ai_vision_upload', 'ai_ballpark_quote', 'ai_lead_captured'
            )
              AND {time_filter}
        """)
        leads_q = text(f"""
            SELECT COUNT(*) AS count
            FROM leads
            WHERE (form_type = 'ai_panther' OR lead_source = 'website_ai_panther')
              AND {leads_time_filter}
        """)
        ev_row = (await db.execute(events_q, time_params)).first()
        db_leads = int((await db.execute(leads_q, time_params)).scalar() or 0)
        sessions_opened = int(ev_row.sessions_opened or 0) if ev_row else 0
        messages_sent = int(ev_row.messages_sent or 0) if ev_row else 0
        vision_photos = int(ev_row.vision_photos_analyzed or 0) if ev_row else 0
        ballparks = int(ev_row.ballparks_quoted or 0) if ev_row else 0
        tracked_leads = int(ev_row.tracked_leads or 0) if ev_row else 0
        leads_captured = max(db_leads, tracked_leads)
        denom = sessions_opened if sessions_opened > 0 else (1 if leads_captured > 0 and messages_sent > 0 else 0)
        conv_rate = round((leads_captured / denom) * 100, 1) if denom > 0 else 0.0
        return {
            "sessionsOpened": sessions_opened,
            "messagesSent": messages_sent,
            "visionPhotosAnalyzed": vision_photos,
            "ballparksQuoted": ballparks,
            "leadsCaptured": leads_captured,
            "chatConversionRate": conv_rate,
        }
    except (SQLAlchemyError, ValueError, TypeError):
        return default_payload
