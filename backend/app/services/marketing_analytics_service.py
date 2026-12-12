import re
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.panther_analytics_service import fetch_panther_analytics


async def fetch_web_analytics(
    db: AsyncSession,
    from_date: str | None,
    to_date: str | None,
    days: int | None,
    hours: int | None,
    timeframe: str | None,
) -> dict[str, Any]:
    tf = (timeframe or "").strip().lower()
    if tf == "2h":
        hours, days = 2, None
    elif tf in ("24h", "today"):
        hours, days = 24, None
    elif tf == "7d":
        days, hours = 7, None
    elif tf == "30d":
        days, hours = 30, None
    elif tf == "90d":
        days, hours = 90, None
    elif tf == "ytd":
        now_dt = datetime.now(UTC)
        start_of_year = datetime(now_dt.year, 1, 1, tzinfo=UTC)
        days, hours = max(1, (now_dt - start_of_year).days), None
    elif tf in ("365d", "1y", "year"):
        days, hours = 365, None
    elif tf in ("730d", "2y", "2years"):
        days, hours = 730, None

    date_regex = re.compile(r"^\d{4}-\d{2}-\d{2}$")
    is_hourly = False
    is_monthly = False
    time_params: dict = {}
    valid_custom_dates = False

    if from_date and to_date and date_regex.match(from_date.strip()) and date_regex.match(to_date.strip()):
        try:
            parsed_from = datetime.strptime(from_date.strip(), "%Y-%m-%d").replace(tzinfo=UTC)
            parsed_to = datetime.strptime(to_date.strip(), "%Y-%m-%d").replace(tzinfo=UTC) + timedelta(days=1)
            time_params = {"from_dt": parsed_from, "to_dt": parsed_to}
            valid_custom_dates = True
            if (parsed_to - parsed_from).days > 180:
                is_monthly = True
        except ValueError:
            valid_custom_dates = False

    if not valid_custom_dates:
        now = datetime.now(UTC)
        if hours:
            time_params = {"from_dt": now - timedelta(hours=int(hours)), "to_dt": now}
            is_hourly = True
        else:
            num_days = int(days) if days is not None else 30
            time_params = {"from_dt": now - timedelta(days=num_days), "to_dt": now}
            if num_days > 180:
                is_monthly = True

    from_expr, to_expr = ":from_dt", ":to_dt"
    leads_time_filter = f"created_at >= {from_expr} AND created_at < {to_expr}"
    localhost_clause = (
        "(referrer NOT ILIKE '%localhost%' AND referrer NOT ILIKE '%127.0.0.1%' AND referrer NOT ILIKE '%0.0.0.0%' OR referrer IS NULL) "
        "AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%') "
        "AND page_path NOT LIKE '/admin%'"
    )
    time_filter = f"created_at >= {from_expr} AND created_at < {to_expr} AND {localhost_clause}"
    pv_filter = f"event_type = 'pageview' AND {time_filter}"

    if is_hourly:
        timeline_q = text(f"""
            SELECT TO_CHAR(DATE_TRUNC('hour', created_at), 'YYYY-MM-DD HH24:00') AS day,
                   TO_CHAR(DATE_TRUNC('hour', created_at), 'HH12 AM') AS label,
                   COUNT(*) AS pageviews,
                   COUNT(DISTINCT session_id) AS sessions
            FROM analytics_events
            WHERE {pv_filter}
            GROUP BY DATE_TRUNC('hour', created_at)
            ORDER BY DATE_TRUNC('hour', created_at)
        """)
    elif is_monthly:
        timeline_q = text(f"""
            SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS day,
                   TO_CHAR(DATE_TRUNC('month', created_at), 'Mon YY') AS label,
                   COUNT(*) AS pageviews,
                   COUNT(DISTINCT session_id) AS sessions
            FROM analytics_events
            WHERE {pv_filter}
            GROUP BY DATE_TRUNC('month', created_at)
            ORDER BY DATE_TRUNC('month', created_at)
        """)
    else:
        timeline_q = text(f"""
            SELECT DATE_TRUNC('day', created_at)::DATE::TEXT AS day,
                   TO_CHAR(DATE_TRUNC('day', created_at)::DATE, 'Mon DD') AS label,
                   COUNT(*) AS pageviews,
                   COUNT(DISTINCT session_id) AS sessions
            FROM analytics_events
            WHERE {pv_filter}
            GROUP BY DATE_TRUNC('day', created_at)::DATE
            ORDER BY DATE_TRUNC('day', created_at)::DATE
        """)

    top_pages_q = text(f"""
        SELECT page_path, COUNT(*) AS views, COUNT(DISTINCT session_id) AS sessions
        FROM analytics_events WHERE {pv_filter}
        GROUP BY page_path ORDER BY views DESC LIMIT 15
    """)
    device_q = text(f"""
        SELECT device_type, COUNT(DISTINCT session_id) AS count
        FROM analytics_events WHERE {pv_filter} GROUP BY device_type
    """)
    referrers_q = text(f"""
        SELECT COALESCE(NULLIF(TRIM(referrer), ''), 'Direct / Bookmark') AS referrer,
               COUNT(DISTINCT session_id) AS count
        FROM analytics_events
        WHERE {pv_filter} AND referrer NOT ILIKE '%localhost%' AND referrer NOT ILIKE '%127.0.0.1%'
        GROUP BY COALESCE(NULLIF(TRIM(referrer), ''), 'Direct / Bookmark')
        ORDER BY count DESC LIMIT 10
    """)
    countries_q = text(f"""
        SELECT country, COUNT(DISTINCT session_id) AS count
        FROM analytics_events
        WHERE {pv_filter} AND country IS NOT NULL AND TRIM(country) != ''
        GROUP BY country ORDER BY count DESC LIMIT 10
    """)
    cities_q = text(f"""
        SELECT TRIM(city) AS city, COUNT(DISTINCT session_id) AS count
        FROM analytics_events
        WHERE {pv_filter} AND city IS NOT NULL AND TRIM(city) != ''
        GROUP BY TRIM(city) ORDER BY count DESC LIMIT 10
    """)
    hourly_q = text(f"""
        SELECT EXTRACT(HOUR FROM created_at)::INT AS hour, COUNT(DISTINCT session_id) AS count
        FROM analytics_events WHERE {pv_filter}
        GROUP BY EXTRACT(HOUR FROM created_at)::INT ORDER BY EXTRACT(HOUR FROM created_at)::INT
    """)
    weekday_q = text(f"""
        SELECT EXTRACT(DOW FROM created_at)::INT AS dow, TO_CHAR(created_at, 'Dy') AS label,
               COUNT(DISTINCT session_id) AS count
        FROM analytics_events WHERE {pv_filter}
        GROUP BY EXTRACT(DOW FROM created_at)::INT, TO_CHAR(created_at, 'Dy')
        ORDER BY EXTRACT(DOW FROM created_at)::INT
    """)
    event_type_q = text(f"""
        SELECT event_type, COUNT(*) AS count
        FROM analytics_events WHERE {time_filter}
        GROUP BY event_type ORDER BY count DESC
    """)
    top_buttons_q = text(f"""
        SELECT COALESCE(label, element, 'Button') AS label, COUNT(*) AS count
        FROM analytics_events
        WHERE event_type IN ('button_click', 'nav_click', 'cta_click', 'call') AND {time_filter}
          AND COALESCE(label, element) IS NOT NULL
        GROUP BY COALESCE(label, element, 'Button')
        ORDER BY count DESC LIMIT 12
    """)
    activity_feed_q = text(f"""
        SELECT id, session_id, event_type, page_path, label, element,
               device_type, country, city, scroll_pct, duration_ms,
               utm_source, utm_medium, created_at
        FROM activity_log
        WHERE created_at >= {from_expr} AND created_at < {to_expr}
          AND (page_path NOT LIKE '/admin%' OR page_path IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
        ORDER BY created_at DESC LIMIT 80
    """)
    session_stats_q = text(f"""
        SELECT COUNT(DISTINCT session_id) AS total_sessions,
               COUNT(DISTINCT CASE WHEN pv_count = 1 THEN session_id END) AS bounce_sessions,
               ROUND(AVG(max_scroll)) AS avg_scroll,
               ROUND(AVG(duration_ms)) AS avg_duration_ms
        FROM (
          SELECT session_id,
                 COUNT(CASE WHEN event_type='pageview' THEN 1 END) AS pv_count,
                 MAX(CASE WHEN event_type='scroll' THEN scroll_pct ELSE 0 END) AS max_scroll,
                 MAX(CASE WHEN duration_ms IS NOT NULL AND duration_ms > 0 THEN LEAST(duration_ms, 1800000) ELSE 0 END) AS duration_ms
          FROM analytics_events WHERE {time_filter} GROUP BY session_id
        ) s
    """)
    calls_q = text(f"""
        SELECT EXTRACT(HOUR FROM created_at)::INT AS hour, COUNT(*) AS count
        FROM call_events
        WHERE created_at >= {from_expr} AND created_at < {to_expr}
          AND (page_path NOT LIKE '/admin%' OR page_path IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
        GROUP BY EXTRACT(HOUR FROM created_at)::INT ORDER BY EXTRACT(HOUR FROM created_at)::INT
    """)
    calls_total_q = text(f"""
        SELECT COUNT(*) AS count FROM call_events
        WHERE created_at >= {from_expr} AND created_at < {to_expr}
          AND (page_path NOT LIKE '/admin%' OR page_path IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
    """)
    calls_by_page_q = text(f"""
        SELECT COALESCE(page_path, '/') AS page_path, COUNT(*) AS count
        FROM call_events
        WHERE created_at >= {from_expr} AND created_at < {to_expr}
          AND (page_path NOT LIKE '/admin%' OR page_path IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
        GROUP BY page_path ORDER BY count DESC LIMIT 6
    """)
    utm_q = text(f"""
        SELECT 
            CASE 
                WHEN utm_source IS NOT NULL AND TRIM(utm_source) != '' THEN LOWER(TRIM(utm_source))
                WHEN referrer ILIKE '%google.%' THEN 'google'
                WHEN referrer ILIKE '%yelp.%' THEN 'yelp'
                WHEN referrer ILIKE '%facebook.%' OR referrer ILIKE '%instagram.%' OR referrer ILIKE '%t.co%' THEN 'social'
                WHEN referrer ILIKE '%vercel.%' THEN 'vercel'
                WHEN referrer ILIKE '%clickup.%' THEN 'clickup'
                WHEN referrer IS NULL OR TRIM(referrer) = '' THEN 'direct'
                ELSE 'referral'
            END AS utm_source,
            COUNT(DISTINCT session_id) AS count
        FROM analytics_events WHERE {pv_filter}
        GROUP BY 1 ORDER BY count DESC LIMIT 8
    """)
    total_pv_q = text(f"SELECT COUNT(*) AS count FROM analytics_events WHERE {pv_filter}")
    unique_visitors_q = text(f"SELECT COUNT(DISTINCT session_id) AS count FROM analytics_events WHERE {pv_filter}")
    leads_q = text(f"SELECT COUNT(*) AS count FROM leads WHERE {leads_time_filter}")
    website_leads_q = text(
        f"SELECT COUNT(*) AS count FROM leads WHERE (source_type = 'website' OR lead_source LIKE 'website%') AND {leads_time_filter}"
    )

    daily_pv = [dict(r._mapping) for r in (await db.execute(timeline_q, time_params)).fetchall()]
    top_pages = [dict(r._mapping) for r in (await db.execute(top_pages_q, time_params)).fetchall()]
    devices = [dict(r._mapping) for r in (await db.execute(device_q, time_params)).fetchall()]
    referrers = [dict(r._mapping) for r in (await db.execute(referrers_q, time_params)).fetchall()]
    countries = [dict(r._mapping) for r in (await db.execute(countries_q, time_params)).fetchall()]
    cities = [dict(r._mapping) for r in (await db.execute(cities_q, time_params)).fetchall()]
    hourly = [dict(r._mapping) for r in (await db.execute(hourly_q, time_params)).fetchall()]
    weekdays = [dict(r._mapping) for r in (await db.execute(weekday_q, time_params)).fetchall()]
    event_types = [dict(r._mapping) for r in (await db.execute(event_type_q, time_params)).fetchall()]
    top_buttons = [dict(r._mapping) for r in (await db.execute(top_buttons_q, time_params)).fetchall()]

    try:
        activity_feed = [dict(r._mapping) for r in (await db.execute(activity_feed_q, time_params)).fetchall()]
    except (SQLAlchemyError, ValueError, TypeError):
        activity_feed = []

    s_stats = (await db.execute(session_stats_q, time_params)).first()
    calls = [dict(r._mapping) for r in (await db.execute(calls_q, time_params)).fetchall()]
    calls_by_page = [dict(r._mapping) for r in (await db.execute(calls_by_page_q, time_params)).fetchall()]
    total_calls = int((await db.execute(calls_total_q, time_params)).scalar() or 0)
    utms = [dict(r._mapping) for r in (await db.execute(utm_q, time_params)).fetchall()]
    leads_count = int((await db.execute(leads_q, time_params)).scalar() or 0)
    website_leads_count = int((await db.execute(website_leads_q, time_params)).scalar() or 0)
    total_pageviews = int((await db.execute(total_pv_q, time_params)).scalar() or 0)
    unique_visitors = int((await db.execute(unique_visitors_q, time_params)).scalar() or 0)
    ai_chat = await fetch_panther_analytics(db, time_params, time_filter, leads_time_filter)

    total_sessions = int(s_stats.total_sessions or 0) if s_stats else 0
    bounce_sessions = int(s_stats.bounce_sessions or 0) if s_stats else 0
    avg_scroll = int(s_stats.avg_scroll or 0) if s_stats else 0
    avg_duration_ms = int(s_stats.avg_duration_ms or 0) if s_stats else 0
    bounce_rate = round((bounce_sessions / total_sessions) * 100) if total_sessions > 0 else 0
    conversion_rate = round((website_leads_count / total_sessions) * 100, 1) if total_sessions > 0 else 0.0
    call_conversion_rate = round((total_calls / total_sessions) * 100, 1) if total_sessions > 0 else 0.0

    return {
        "dailyPageviews": daily_pv,
        "timeline": daily_pv,
        "isHourly": is_hourly,
        "isMonthly": is_monthly,
        "topPages": top_pages,
        "deviceBreakdown": devices,
        "referrers": referrers,
        "countries": countries,
        "cities": cities,
        "hourlyHeatmap": hourly,
        "weekdayTraffic": weekdays,
        "eventTypeBreakdown": event_types,
        "topButtons": top_buttons,
        "activityFeed": activity_feed,
        "utmSources": utms,
        "callsByHour": calls,
        "callsByPage": calls_by_page,
        "totalCalls": total_calls,
        "bounceRate": bounce_rate,
        "avgScrollDepth": avg_scroll,
        "avgDurationMs": avg_duration_ms,
        "conversionRate": conversion_rate,
        "callConversionRate": call_conversion_rate,
        "totalSessions": total_sessions,
        "totalPageviews": total_pageviews,
        "uniqueVisitors": unique_visitors,
        "websiteLeadsCount": website_leads_count,
        "allLeadsCount": leads_count,
        "aiChat": ai_chat,
    }


async def fetch_heatmap_data(db: AsyncSession, page: str, days: int) -> dict[str, Any]:
    pages_res = await db.execute(text("""
        SELECT page_path, COUNT(*) AS views
        FROM analytics_events
        WHERE event_type = 'pageview' AND page_path NOT LIKE '/admin%'
          AND (referrer NOT ILIKE '%localhost%' AND referrer NOT ILIKE '%127.0.0.1%' OR referrer IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
        GROUP BY page_path ORDER BY views DESC
    """))
    pages = [dict(r._mapping) for r in pages_res.fetchall()]

    if page.startswith("/admin") or "localhost" in page.lower():
        return {"clicks": [], "scrollDepth": [], "topElements": [], "pages": pages}

    clicks_res = await db.execute(text(f"""
        SELECT x_pct, y_pct, COUNT(*) AS count
        FROM analytics_events
        WHERE event_type = 'click' AND page_path = :path AND x_pct IS NOT NULL AND y_pct IS NOT NULL
          AND (referrer NOT ILIKE '%localhost%' AND referrer NOT ILIKE '%127.0.0.1%' OR referrer IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
          AND created_at >= NOW() - INTERVAL '{days} days'
        GROUP BY x_pct, y_pct
    """), {"path": page})
    clicks = [dict(r._mapping) for r in clicks_res.fetchall()]

    scroll_res = await db.execute(text(f"""
        SELECT FLOOR(scroll_pct / 10) * 10 AS bucket, COUNT(DISTINCT session_id) AS count
        FROM analytics_events
        WHERE event_type = 'scroll' AND page_path = :path AND scroll_pct IS NOT NULL
          AND (referrer NOT ILIKE '%localhost%' AND referrer NOT ILIKE '%127.0.0.1%' OR referrer IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
          AND created_at >= NOW() - INTERVAL '{days} days'
        GROUP BY bucket ORDER BY bucket
    """), {"path": page})
    scroll_depth = [dict(r._mapping) for r in scroll_res.fetchall()]

    elements_res = await db.execute(text(f"""
        SELECT element, COUNT(*) AS count
        FROM analytics_events
        WHERE event_type = 'click' AND page_path = :path AND element IS NOT NULL
          AND (referrer NOT ILIKE '%localhost%' AND referrer NOT ILIKE '%127.0.0.1%' OR referrer IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
          AND created_at >= NOW() - INTERVAL '{days} days'
        GROUP BY element ORDER BY count DESC LIMIT 10
    """), {"path": page})
    top_elements = [dict(r._mapping) for r in elements_res.fetchall()]

    return {"clicks": clicks, "scrollDepth": scroll_depth, "topElements": top_elements, "pages": pages}


async def fetch_call_tracking_data(db: AsyncSession, days: int) -> dict[str, Any]:
    daily_res = await db.execute(text(f"""
        SELECT DATE_TRUNC('day', created_at)::DATE AS day, COUNT(*) AS count
        FROM call_events
        WHERE created_at >= NOW() - INTERVAL '{days} days'
          AND (page_path NOT LIKE '/admin%' OR page_path IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
        GROUP BY day ORDER BY day
    """))
    daily = [dict(r._mapping) for r in daily_res.fetchall()]

    by_page_res = await db.execute(text(f"""
        SELECT page_path, COUNT(*) AS count
        FROM call_events
        WHERE created_at >= NOW() - INTERVAL '{days} days'
          AND (page_path NOT LIKE '/admin%' OR page_path IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
        GROUP BY page_path ORDER BY count DESC LIMIT 8
    """))
    by_page = [dict(r._mapping) for r in by_page_res.fetchall()]

    by_dev_res = await db.execute(text(f"""
        SELECT device_type, COUNT(*) AS count
        FROM call_events
        WHERE created_at >= NOW() - INTERVAL '{days} days'
          AND (page_path NOT LIKE '/admin%' OR page_path IS NULL)
          AND (page_path NOT ILIKE '%localhost%' AND page_path NOT ILIKE '%127.0.0.1%')
        GROUP BY device_type
    """))
    by_dev = [dict(r._mapping) for r in by_dev_res.fetchall()]

    recent_res = await db.execute(text("""
        SELECT * FROM call_events
        WHERE (page_path NOT LIKE '/admin%' OR page_path IS NULL)
        ORDER BY created_at DESC LIMIT 20
    """))
    recent = [dict(r._mapping) for r in recent_res.fetchall()]

    return {"daily": daily, "byPage": by_page, "byDevice": by_dev, "recent": recent}
