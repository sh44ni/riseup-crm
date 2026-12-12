import re
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import has_permission


async def fetch_reports_funnel_data(user: dict[str, Any], db: AsyncSession) -> dict[str, Any]:
    can_view_profits = has_permission(user, "finances:view_profit_ledger")

    l_stats = (await db.execute(text("""
        SELECT 
            COUNT(*) as total_leads,
            COUNT(CASE WHEN status IN ('contacted', 'inspected', 'quoted', 'won') THEN 1 END) as contacted,
            COUNT(CASE WHEN status IN ('inspected', 'quoted', 'won') THEN 1 END) as inspected,
            COUNT(CASE WHEN status IN ('quoted', 'won') THEN 1 END) as quoted,
            COUNT(CASE WHEN status = 'won' THEN 1 END) as won
        FROM leads
    """))).first()

    j_stats = (await db.execute(text("SELECT COUNT(*) as count, COALESCE(SUM(contract_value), 0) as total_contract FROM jobs"))).first()
    completed_count = int((await db.execute(text("SELECT COUNT(*) as count FROM jobs WHERE status = 'complete'"))).scalar() or 0)

    total_leads = int(l_stats.total_leads or 0) if l_stats else 0
    contacted = int(l_stats.contacted or 0) if l_stats else 0
    inspected = int(l_stats.inspected or 0) if l_stats else 0
    quoted = int(l_stats.quoted or 0) if l_stats else 0
    won = max(int(l_stats.won or 0) if l_stats else 0, int(j_stats.count or 0) if j_stats else 0)

    funnel = [
        {"stage": "Leads Captured", "count": total_leads, "conversionPct": 100, "dropoffPct": str(round(((total_leads - contacted) / total_leads) * 100, 1)) if total_leads > 0 else "0"},
        {"stage": "Contacted & Qualified", "count": contacted, "conversionPct": str(round((contacted / total_leads) * 100, 1)) if total_leads > 0 else "0", "dropoffPct": str(round(((contacted - inspected) / contacted) * 100, 1)) if contacted > 0 else "0"},
        {"stage": "Roof Inspected", "count": inspected, "conversionPct": str(round((inspected / total_leads) * 100, 1)) if total_leads > 0 else "0", "dropoffPct": str(round(((inspected - quoted) / inspected) * 100, 1)) if inspected > 0 else "0"},
        {"stage": "Proposal Quoted", "count": quoted, "conversionPct": str(round((quoted / total_leads) * 100, 1)) if total_leads > 0 else "0", "dropoffPct": str(round(((quoted - won) / quoted) * 100, 1)) if quoted > 0 else "0"},
        {"stage": "Won / Signed Contract", "count": won, "conversionPct": str(round((won / total_leads) * 100, 1)) if total_leads > 0 else "0", "dropoffPct": str(round(((won - completed_count) / won) * 100, 1)) if won > 0 else "0"},
        {"stage": "Roof Completed & Passed", "count": completed_count, "conversionPct": str(round((completed_count / total_leads) * 100, 1)) if total_leads > 0 else "0", "dropoffPct": "0"},
    ]

    terr_jobs_res = await db.execute(text("""
        SELECT 
            COALESCE(NULLIF(TRIM(city), ''), 'San Diego County') as city,
            COUNT(*) as job_count,
            SUM(contract_value) as total_revenue,
            AVG(contract_value) as avg_ticket,
            COUNT(CASE WHEN status = 'complete' THEN 1 END) as completed_count
        FROM jobs
        GROUP BY COALESCE(NULLIF(TRIM(city), ''), 'San Diego County')
        ORDER BY total_revenue DESC LIMIT 10
    """))
    territory = [
        {
            "city": r.city,
            "jobCount": int(r.job_count),
            "totalRevenue": float(r.total_revenue or 0),
            "avgTicket": round(float(r.avg_ticket or 0)),
            "completedCount": int(r.completed_count),
        }
        for r in terr_jobs_res.fetchall()
    ]

    terr_leads_res = await db.execute(text("""
        SELECT COALESCE(NULLIF(TRIM(city), ''), 'Escondido') as city, COUNT(*) as lead_count
        FROM leads GROUP BY COALESCE(NULLIF(TRIM(city), ''), 'Escondido')
        ORDER BY lead_count DESC LIMIT 10
    """))
    territory_leads = [{"city": r.city, "leadCount": int(r.lead_count)} for r in terr_leads_res.fetchall()]

    services_res = await db.execute(text("""
        SELECT 
            COALESCE(NULLIF(material_type, ''), 'Owens Corning Shingles') as material_type,
            COUNT(*) as job_count, SUM(contract_value) as total_revenue, AVG(contract_value) as avg_contract
        FROM jobs
        GROUP BY COALESCE(NULLIF(material_type, ''), 'Owens Corning Shingles')
        ORDER BY total_revenue DESC
    """))
    services = [
        {
            "materialType": r.material_type,
            "jobCount": int(r.job_count),
            "totalRevenue": float(r.total_revenue or 0),
            "avgContract": round(float(r.avg_contract or 0)),
        }
        for r in services_res.fetchall()
    ]

    fc = (await db.execute(text("""
        SELECT 
            COALESCE(SUM(CASE WHEN status != 'paid' AND due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days' THEN amount ELSE 0 END), 0) as next_30,
            COALESCE(SUM(CASE WHEN status != 'paid' AND due_date BETWEEN CURRENT_DATE + INTERVAL '31 days' AND CURRENT_DATE + INTERVAL '60 days' THEN amount ELSE 0 END), 0) as days_31_60,
            COALESCE(SUM(CASE WHEN status != 'paid' AND due_date BETWEEN CURRENT_DATE + INTERVAL '61 days' AND CURRENT_DATE + INTERVAL '90 days' THEN amount ELSE 0 END), 0) as days_61_90,
            COALESCE(SUM(CASE WHEN (status = 'overdue' OR (status = 'pending' AND due_date < CURRENT_DATE)) THEN amount ELSE 0 END), 0) as overdue
        FROM invoices
    """))).first()

    inv_sums = (await db.execute(text("""
        SELECT 
            COALESCE(SUM(amount), 0) as total_billed,
            COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) as total_collected,
            COALESCE(SUM(CASE WHEN status != 'paid' THEN amount ELSE 0 END), 0) as total_pending
        FROM invoices
    """))).first()

    total_expenses = float((await db.execute(text("SELECT COALESCE(SUM(amount), 0) FROM job_expenses"))).scalar() or 0.0)
    total_contract = float(j_stats.total_contract if j_stats else 0.0)
    total_collected = float(inv_sums.total_collected if inv_sums else 0.0)
    total_pending = float(inv_sums.total_pending if inv_sums else 0.0)
    total_profit = max(0.0, total_contract - total_expenses)
    realized_margin_pct = round((total_profit / total_contract) * 100, 1) if total_contract > 0 else 38.5

    overdue = float(fc.overdue if fc else 0)
    next_30 = float(fc.next_30 if fc else 0)
    days_31_60 = float(fc.days_31_60 if fc else 0)
    days_61_90 = float(fc.days_61_90 if fc else 0)

    return {
        "funnel": funnel,
        "territory": territory,
        "territoryLeads": territory_leads,
        "services": services,
        "cashFlowForecast": {
            "overdue": overdue,
            "next30": next_30,
            "days31to60": days_31_60,
            "days61to90": days_61_90,
            "totalForecast": overdue + next_30 + days_31_60 + days_61_90,
        },
        "summary": {
            "totalLeads": total_leads,
            "totalJobs": int(j_stats.count if j_stats else 0),
            "totalContractValue": total_contract,
            "totalCollected": total_collected,
            "totalPending": total_pending,
            "totalExpenses": total_expenses if can_view_profits else 0,
            "totalProfit": total_profit if can_view_profits else 0,
            "realizedMarginPct": realized_margin_pct if can_view_profits else 0,
            "winRatePct": str(round((won / total_leads) * 100, 1)) if total_leads > 0 else "0",
        },
    }


async def fetch_reviews_data(
    db: AsyncSession, status: str | None, rating: str | None, search: str | None
) -> dict[str, Any]:
    conditions = []
    params: dict[str, Any] = {}

    if status and status != "all":
        params["status"] = status
        conditions.append("r.status = :status")

    if rating and rating != "all":
        if rating == "5":
            conditions.append("r.rating = 5")
        elif rating == "4":
            conditions.append("r.rating = 4")
        elif rating == "below_4":
            conditions.append("r.rating < 4")

    if search and search.strip():
        s = search.strip().lower()
        params["search"] = f"%{s}%"
        conditions.append("""(
            LOWER(r.customer_name) LIKE :search OR
            LOWER(COALESCE(r.customer_city, '')) LIKE :search OR
            LOWER(COALESCE(r.feedback, '')) LIKE :search OR
            LOWER(COALESCE(r.service_type, '')) LIKE :search
        )""")

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    stmt = text(f"""
        SELECT r.*, l.phone as customer_phone, l.email as customer_email, j.job_number
        FROM reviews r
        LEFT JOIN leads l ON r.lead_id = l.id
        LEFT JOIN jobs j ON r.job_id = j.id
        {where_clause}
        ORDER BY r.created_at DESC
    """)
    rows = [dict(r._mapping) for r in (await db.execute(stmt, params)).fetchall()]

    stats = (await db.execute(text("""
        SELECT 
            COUNT(*) as total_reviews,
            ROUND(COALESCE(AVG(rating), 5.0)::numeric, 1) as avg_rating,
            COUNT(CASE WHEN rating = 5 THEN 1 END) as five_star_count,
            COUNT(CASE WHEN status = 'escalated' THEN 1 END) as escalated_count,
            COUNT(CASE WHEN google_clicked = true THEN 1 END) as google_clicked_count
        FROM reviews
    """))).first()

    total = int(stats.total_reviews or 0) if stats else 0
    five_stars = int(stats.five_star_count or 0) if stats else 0
    five_star_pct = round((five_stars / total) * 100) if total > 0 else 100

    return {
        "reviews": rows,
        "summary": {
            "totalReviews": total,
            "avgRating": float(stats.avg_rating if stats else 5.0),
            "fiveStarPct": five_star_pct,
            "escalatedCount": int(stats.escalated_count or 0) if stats else 0,
            "googleClickedCount": int(stats.google_clicked_count or 0) if stats else 0,
        },
    }


async def create_review_request_data(payload_dict: dict[str, Any], db: AsyncSession) -> dict[str, Any]:
    cust_name = payload_dict.get("customerName")
    if not cust_name:
        raise HTTPException(status_code=400, detail="Customer name is required")

    lead_id = int(payload_dict["leadId"]) if payload_dict.get("leadId") else None
    job_id = int(payload_dict["jobId"]) if payload_dict.get("jobId") else None
    token = f"REV-{datetime.now(UTC).strftime('%y%m%d%H%M')}-{secrets.token_hex(4).upper()}"

    client_id = None
    if lead_id:
        r = (await db.execute(text("SELECT client_id FROM leads WHERE id = :id"), {"id": lead_id})).first()
        if r and r.client_id:
            client_id = int(r.client_id)
    if not client_id and job_id:
        r = (await db.execute(text("SELECT client_id FROM jobs WHERE id = :id"), {"id": job_id})).first()
        if r and r.client_id:
            client_id = int(r.client_id)

    stmt = text("""
        INSERT INTO reviews (
            lead_id, job_id, client_id, customer_name, customer_city, rating,
            service_type, source, status, review_token
        ) VALUES (:lid, :jid, :cid, :name, :city, :rating, :stype, :source, 'pending', :token)
        RETURNING *
    """)
    res = await db.execute(stmt, {
        "lid": lead_id,
        "jid": job_id,
        "cid": client_id,
        "name": cust_name,
        "city": payload_dict.get("customerCity", "San Diego"),
        "rating": int(payload_dict.get("initialRating", 5)),
        "stype": payload_dict.get("serviceType", "Roof Replacement"),
        "source": payload_dict.get("source", "sms_request"),
        "token": token,
    })
    review = dict(res.first()._mapping)

    if lead_id:
        await db.execute(
            text("""
                INSERT INTO activities (entity_type, entity_id, client_id, activity_type, title, description, performed_by)
                VALUES ('lead', :lid, :cid, 'message', :title, :desc, 'Reputation Engine')
            """),
            {
                "lid": lead_id,
                "cid": client_id,
                "title": f"Review Request Dispatched to {cust_name}",
                "desc": f"Sent automated review request link (/review/{token}).",
            },
        )

    await db.commit()
    return {"ok": True, "review": review, "reviewLink": f"/review/{token}"}


async def update_review_data(payload_dict: dict[str, Any], db: AsyncSession) -> dict[str, Any]:
    rid = payload_dict.get("id")
    if not rid:
        raise HTTPException(status_code=400, detail="Review ID is required")

    updates = ["updated_at = NOW()"]
    params: dict[str, Any] = {"id": int(rid)}

    if "status" in payload_dict:
        params["status"] = payload_dict["status"]
        updates.append("status = :status")

    if "feedback" in payload_dict:
        params["feedback"] = payload_dict["feedback"]
        updates.append("feedback = :feedback")

    stmt = text(f"UPDATE reviews SET {', '.join(updates)} WHERE id = :id RETURNING *")
    res = await db.execute(stmt, params)
    await db.commit()
    row = res.first()
    return {"ok": True, "review": dict(row._mapping) if row else None}


async def delete_review_data(review_id: int, db: AsyncSession) -> dict[str, Any]:
    await db.execute(text("DELETE FROM reviews WHERE id = :id"), {"id": review_id})
    await db.commit()
    return {"ok": True}


async def fetch_spam_shield_data(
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
    time_params: dict = {}
    valid_custom_dates = False
    is_hourly = False

    if from_date and to_date and date_regex.match(from_date.strip()) and date_regex.match(to_date.strip()):
        try:
            parsed_from = datetime.strptime(from_date.strip(), "%Y-%m-%d").replace(tzinfo=UTC)
            parsed_to = datetime.strptime(to_date.strip(), "%Y-%m-%d").replace(tzinfo=UTC) + timedelta(days=1)
            time_params = {"from_dt": parsed_from, "to_dt": parsed_to}
            valid_custom_dates = True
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

    time_clause = "submitted_at >= :from_dt AND submitted_at < :to_dt"
    kpi_res = (await db.execute(text(f"""
        SELECT
            COUNT(*) AS total_blocked,
            COUNT(*) FILTER (WHERE block_reason = 'honeypot') AS honeypot_caught,
            COUNT(*) FILTER (WHERE block_reason = 'speed_trap') AS speed_trap_caught,
            COUNT(*) FILTER (WHERE block_reason = 'invalid_phone') AS invalid_phone_caught,
            COUNT(*) FILTER (WHERE block_reason = 'spam_content') AS spam_content_caught,
            COUNT(*) FILTER (WHERE block_reason = 'turnstile') AS turnstile_caught
        FROM spam_attempts WHERE {time_clause}
    """), time_params)).first()

    total_blocked = int(kpi_res.total_blocked or 0) if kpi_res else 0
    honeypot_caught = int(kpi_res.honeypot_caught or 0) if kpi_res else 0
    speed_trap_caught = int(kpi_res.speed_trap_caught or 0) if kpi_res else 0
    invalid_phone_caught = int(kpi_res.invalid_phone_caught or 0) if kpi_res else 0
    spam_content_caught = int(kpi_res.spam_content_caught or 0) if kpi_res else 0
    turnstile_caught = int(kpi_res.turnstile_caught or 0) if kpi_res else 0

    if is_hourly:
        timeline_q = text(f"""
            SELECT TO_CHAR(DATE_TRUNC('hour', submitted_at), 'YYYY-MM-DD HH24:00') AS day,
                   TO_CHAR(DATE_TRUNC('hour', submitted_at), 'HH12 AM') AS label, COUNT(*) AS count
            FROM spam_attempts WHERE {time_clause} GROUP BY 1, 2 ORDER BY 1 ASC
        """)
    else:
        timeline_q = text(f"""
            SELECT TO_CHAR(DATE_TRUNC('day', submitted_at), 'YYYY-MM-DD') AS day,
                   TO_CHAR(DATE_TRUNC('day', submitted_at), 'Mon DD') AS label, COUNT(*) AS count
            FROM spam_attempts WHERE {time_clause} GROUP BY 1, 2 ORDER BY 1 ASC
        """)
    timeline = [{"day": r.day, "label": r.label, "count": int(r.count)} for r in (await db.execute(timeline_q, time_params)).fetchall()]

    reason_rows = (await db.execute(text(f"""
        SELECT block_reason AS reason, COUNT(*) AS count
        FROM spam_attempts WHERE {time_clause} GROUP BY 1 ORDER BY count DESC
    """), time_params)).fetchall()
    block_reason_breakdown = [
        {"reason": r.reason, "count": int(r.count), "pct": round((int(r.count) / total_blocked * 100), 1) if total_blocked > 0 else 0}
        for r in reason_rows
    ]

    form_rows = (await db.execute(text(f"""
        SELECT COALESCE(form_type, 'unknown') AS form_type, COUNT(*) AS count
        FROM spam_attempts WHERE {time_clause} GROUP BY 1 ORDER BY count DESC
    """), time_params)).fetchall()
    form_type_breakdown = [{"form_type": r.form_type, "count": int(r.count)} for r in form_rows]

    ip_rows = (await db.execute(text(f"""
        SELECT ip_address AS ip, COUNT(*) AS count
        FROM spam_attempts WHERE {time_clause} AND ip_address IS NOT NULL AND ip_address != ''
        GROUP BY 1 ORDER BY count DESC LIMIT 10
    """), time_params)).fetchall()
    top_ips = [{"ip": r.ip, "count": int(r.count)} for r in ip_rows]

    recent_rows = (await db.execute(text("""
        SELECT id, block_reason, block_detail, form_type, ip_address, page_referer, submitted_at, payload_snapshot
        FROM spam_attempts ORDER BY submitted_at DESC LIMIT 50
    """))).fetchall()
    recent_attempts = [
        {
            "id": r.id,
            "block_reason": r.block_reason,
            "block_detail": r.block_detail,
            "form_type": r.form_type,
            "ip_address": r.ip_address,
            "page_referer": r.page_referer,
            "submitted_at": r.submitted_at.isoformat() if r.submitted_at else None,
            "payload_snapshot": r.payload_snapshot,
        }
        for r in recent_rows
    ]

    return {
        "totalBlocked": total_blocked,
        "honeypotCaught": honeypot_caught,
        "speedTrapCaught": speed_trap_caught,
        "invalidPhoneCaught": invalid_phone_caught,
        "spamContentCaught": spam_content_caught,
        "turnstileCaught": turnstile_caught,
        "timeline": timeline,
        "blockReasonBreakdown": block_reason_breakdown,
        "formTypeBreakdown": form_type_breakdown,
        "topIps": top_ips,
        "recentAttempts": recent_attempts,
    }
