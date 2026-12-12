from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import get_permission_scope, has_permission
from app.services.sla import get_needs_follow_up_sql_condition


async def fetch_executive_stats_data(user: dict[str, Any], db: AsyncSession) -> dict[str, Any]:
    leads_scope = get_permission_scope(user, "leads.view")
    jobs_scope = get_permission_scope(user, "jobs.view")
    estimates_scope = get_permission_scope(user, "estimates.view")
    can_view_profit = has_permission(user, "finances.view") or has_permission(user, "finances:view_profit_ledger")
    can_view_reports = has_permission(user, "reports.view")
    can_view_analytics = has_permission(user, "analytics.view")

    follow_up_threshold_hours = 72
    try:
        s_res = await db.execute(text("SELECT value FROM app_settings WHERE key = 'follow_up_threshold_hours' LIMIT 1"))
        s_row = s_res.first()
        if s_row and s_row[0]:
            follow_up_threshold_hours = int(s_row[0])
    except (SQLAlchemyError, ValueError, TypeError):
        pass

    uid = int(user["id"])
    lead_filter = ""
    if leads_scope == "own":
        lead_filter = f"AND (l.created_by = {uid} OR l.created_by_user_id = {uid})"
    elif leads_scope == "assigned":
        lead_filter = f"AND l.assigned_to_user_id = {uid}"

    job_filter = ""
    if jobs_scope == "own":
        job_filter = f"AND (j.created_by = {uid} OR j.lead_id IN (SELECT id FROM leads WHERE created_by = {uid} OR created_by_user_id = {uid}))"
    elif jobs_scope == "assigned":
        job_filter = f"AND (j.lead_id IN (SELECT id FROM leads WHERE assigned_to_user_id = {uid}))"

    est_filter = ""
    if estimates_scope == "own":
        est_filter = f"AND (created_by = {uid} OR lead_id IN (SELECT id FROM leads WHERE created_by = {uid} OR created_by_user_id = {uid}))"
    elif estimates_scope == "assigned":
        est_filter = f"AND (lead_id IN (SELECT id FROM leads WHERE assigned_to_user_id = {uid}))"

    kpi_sql = f"""
        WITH
          agg_leads AS ({f"SELECT COUNT(*) as count FROM leads l WHERE l.status != 'lost' {lead_filter}" if leads_scope else "SELECT 0 as count"}),
          agg_connected AS ({f"SELECT COUNT(*) as count FROM leads l WHERE l.status != 'lost' AND (l.pipeline_stage != 'stage_1_lead_gen' OR l.last_contact_at IS NOT NULL) {lead_filter}" if leads_scope else "SELECT 0 as count"}),
          agg_scheduled AS ({f"SELECT COUNT(*) as count FROM leads l WHERE l.status != 'lost' AND l.pipeline_stage = 'stage_3_site_visit_estimate' {lead_filter}" if leads_scope else "SELECT 0 as count"}),
          agg_est_sent AS ({f"SELECT COUNT(*) as count FROM estimates WHERE 1=1 {est_filter}" if estimates_scope else "SELECT 0 as count"}),
          agg_jobs_won AS ({f"SELECT COUNT(*) as count FROM leads l WHERE l.status = 'won' {lead_filter}" if leads_scope else "SELECT 0 as count"}),
          agg_lost AS ({f"SELECT COUNT(*) as count FROM leads l WHERE l.status = 'lost' {lead_filter}" if leads_scope else "SELECT 0 as count"}),
          agg_jobs AS ({f"SELECT COUNT(*) as count FROM jobs j WHERE j.status != 'complete' {job_filter}" if jobs_scope else "SELECT 0 as count"}),
          agg_revenue AS ({"SELECT COALESCE(SUM(amount), 0) as amount FROM invoices WHERE status = 'paid' AND (paid_at >= date_trunc('month', NOW()) OR (paid_at IS NULL AND updated_at >= date_trunc('month', NOW())))" if can_view_profit else "SELECT 0 as amount"}),
          prev_month_start AS (SELECT date_trunc('month', NOW()) - INTERVAL '1 month' AS d),
          prev_month_end AS (SELECT date_trunc('month', NOW()) AS d),
          prev_leads AS ({f"SELECT COUNT(*) as count FROM leads l WHERE l.status != 'lost' AND l.created_at >= (SELECT d FROM prev_month_start) AND l.created_at < (SELECT d FROM prev_month_end) {lead_filter}" if leads_scope else "SELECT 0 as count"}),
          prev_connected AS ({f"SELECT COUNT(*) as count FROM leads l WHERE l.status != 'lost' AND (l.pipeline_stage != 'stage_1_lead_gen' OR l.last_contact_at IS NOT NULL) AND l.last_contact_at >= (SELECT d FROM prev_month_start) AND l.last_contact_at < (SELECT d FROM prev_month_end) {lead_filter}" if leads_scope else "SELECT 0 as count"}),
          prev_scheduled AS ({f"SELECT COUNT(*) as count FROM leads l WHERE l.status != 'lost' AND l.pipeline_stage = 'stage_3_site_visit_estimate' AND l.stage_entered_at >= (SELECT d FROM prev_month_start) AND l.stage_entered_at < (SELECT d FROM prev_month_end) {lead_filter}" if leads_scope else "SELECT 0 as count"}),
          prev_est AS ({f"SELECT COUNT(*) as count FROM estimates WHERE created_at >= (SELECT d FROM prev_month_start) AND created_at < (SELECT d FROM prev_month_end) {est_filter}" if estimates_scope else "SELECT 0 as count"}),
          prev_won AS ({f"SELECT COUNT(*) as count FROM leads l WHERE l.status = 'won' AND l.updated_at >= (SELECT d FROM prev_month_start) AND l.updated_at < (SELECT d FROM prev_month_end) {lead_filter}" if leads_scope else "SELECT 0 as count"}),
          prev_lost AS ({f"SELECT COUNT(*) as count FROM leads l WHERE l.status = 'lost' AND l.updated_at >= (SELECT d FROM prev_month_start) AND l.updated_at < (SELECT d FROM prev_month_end) {lead_filter}" if leads_scope else "SELECT 0 as count"})
        SELECT
          (SELECT count FROM agg_leads) as new_leads,
          (SELECT count FROM agg_connected) as connected_leads,
          (SELECT count FROM agg_scheduled) as est_scheduled,
          (SELECT count FROM agg_est_sent) as est_sent,
          (SELECT count FROM agg_jobs_won) as jobs_won,
          (SELECT count FROM agg_lost) as lost_closed,
          (SELECT count FROM agg_jobs) as active_jobs,
          (SELECT amount FROM agg_revenue) as revenue_mtd,
          (SELECT count FROM prev_leads) as prev_new_leads,
          (SELECT count FROM prev_connected) as prev_connected,
          (SELECT count FROM prev_scheduled) as prev_scheduled,
          (SELECT count FROM prev_est) as prev_est_sent,
          (SELECT count FROM prev_won) as prev_jobs_won,
          (SELECT count FROM prev_lost) as prev_lost_closed
    """
    kpi_res = await db.execute(text(kpi_sql))
    kpi_row = kpi_res.first()

    needs_follow_up = []
    if leads_scope:
        n_sql = f"""
            SELECT 
              l.id, l.full_name, l.phone, l.email, l.address, COALESCE(l.city, 'San Diego') as city, 
              l.service_type, l.estimated_value, l.pipeline_stage, l.status, l.priority, 
              l.assigned_to as assigned_to_name, l.assigned_to_user_id,
              COALESCE(l.proposal_sent_at, l.last_contact_at, l.stage_entered_at, l.created_at) as last_activity_at,
              ROUND(EXTRACT(EPOCH FROM (NOW() - COALESCE(l.proposal_sent_at, l.last_contact_at, l.stage_entered_at, l.created_at))) / 86400)::int as days_idle
            FROM leads l
            WHERE l.status NOT IN ('won', 'lost')
              AND {get_needs_follow_up_sql_condition(1)}
              {lead_filter}
            ORDER BY COALESCE(l.proposal_sent_at, l.last_contact_at, l.stage_entered_at, l.created_at) ASC
            LIMIT 6
        """
        n_res = await db.execute(text(n_sql), {"threshold_hours": follow_up_threshold_hours})
        needs_follow_up = [dict(r._mapping) for r in n_res.fetchall()]

    tasks_res = await db.execute(text("""
        SELECT 
          t.id, t.title, t.description, t.priority, t.work_category, t.due_at, t.end_at, t.completed_at,
          t.entity_type, t.entity_id,
          COALESCE(l.full_name, j.customer_name) as related_name,
          COALESCE(l.phone, j.customer_phone) as related_phone
        FROM tasks t
        LEFT JOIN leads l ON t.entity_type = 'lead' AND t.entity_id = l.id
        LEFT JOIN jobs j ON t.entity_type = 'job' AND t.entity_id = j.id
        WHERE (t.assigned_to_user_id = :uid OR t.created_by_user_id = :uid)
          AND (t.completed_at IS NULL OR t.completed_at >= CURRENT_DATE)
        ORDER BY 
          (t.completed_at IS NOT NULL) ASC,
          CASE t.priority 
            WHEN 'urgent' THEN 1 
            WHEN 'high' THEN 2 
            WHEN 'normal' THEN 3 
            WHEN 'low' THEN 4 
            ELSE 5 
          END ASC,
          t.due_at ASC NULLS LAST,
          t.created_at DESC
        LIMIT 25
    """), {"uid": uid})
    my_tasks = [dict(r._mapping) for r in tasks_res.fetchall()]

    active_jobs = []
    if jobs_scope:
        j_res = await db.execute(text(f"""
            SELECT 
              j.id, j.job_number, j.customer_name, j.customer_phone, j.address, 
              COALESCE(j.city, 'San Diego') as city, j.service_type, j.status, 
              j.crew_lead, j.contract_value, j.scheduled_start, j.lead_id
            FROM jobs j
            WHERE j.status IN ('scheduled', 'in_progress', 'material_order', 'permit_pending', 'punch_list', 'final_inspection')
            {job_filter}
            ORDER BY j.updated_at DESC
            LIMIT 6
        """))
        active_jobs = [dict(r._mapping) for r in j_res.fetchall()]

    recent_leads = []
    if leads_scope:
        rl_res = await db.execute(text(f"""
            SELECT 
              l.id, l.full_name, l.phone, l.email, l.address, COALESCE(l.city, 'San Diego') as city, 
              l.service_type, l.status, l.priority, l.lead_score, l.estimated_value, l.created_at,
              l.source_type, l.lead_source_detail
            FROM leads l
            WHERE 1=1 {lead_filter}
            ORDER BY l.created_at DESC
            LIMIT 6
        """))
        recent_leads = [dict(r._mapping) for r in rl_res.fetchall()]

    top_performers = []
    if can_view_reports:
        tp_res = await db.execute(text("""
            SELECT 
              u.id, u.name, u.role, u.avatar_url,
              COUNT(l.id)::int as won_leads,
              COALESCE(SUM(l.estimated_value), 0)::numeric as total_revenue
            FROM users u
            JOIN leads l ON l.assigned_to_user_id = u.id AND l.status = 'won'
            GROUP BY u.id, u.name, u.role, u.avatar_url
            ORDER BY total_revenue DESC, won_leads DESC
            LIMIT 5
        """))
        top_performers = [dict(r._mapping) for r in tp_res.fetchall()]

    traffic_summary = {"visitorsToday": 0, "visitors7d": 0}
    if can_view_analytics:
        try:
            ts_res = await db.execute(text("""
                SELECT 
                  COUNT(DISTINCT CASE WHEN created_at >= NOW() - INTERVAL '1 day' THEN session_id END)::int as today,
                  COUNT(DISTINCT CASE WHEN created_at >= NOW() - INTERVAL '7 days' THEN session_id END)::int as past_7d
                FROM analytics_events 
                WHERE event_type = 'pageview' AND page_path NOT LIKE '/admin%'
            """))
            ts = ts_res.first()
            if ts:
                traffic_summary = {"visitorsToday": int(ts.today or 0), "visitors7d": int(ts.past_7d or 0)}
        except (SQLAlchemyError, ValueError, TypeError):
            pass

    stage_map = {
        "permit_pending": 0, "material_order": 0, "scheduled": 0,
        "in_progress": 0, "punch_list": 0, "final_inspection": 0, "complete": 0
    }
    if jobs_scope:
        sm_res = await db.execute(text("SELECT status, COUNT(*)::int as count FROM jobs GROUP BY status"))
        for r in sm_res.fetchall():
            if r.status in stage_map:
                stage_map[r.status] = int(r.count)

    act_res = await db.execute(text("""
        SELECT
          a.id, a.activity_type, a.title, a.description, a.performed_by, a.created_at,
          COALESCE(l.full_name, c.full_name) as lead_name
        FROM activities a
        LEFT JOIN leads l ON a.entity_type = 'lead' AND a.entity_id = l.id
        LEFT JOIN clients c ON a.entity_type = 'client' AND a.entity_id = c.id
        ORDER BY a.created_at DESC
        LIMIT 8
    """))
    recent_activities = [dict(r._mapping) for r in act_res.fetchall()]

    def calc_delta(curr: Any, prev: Any) -> dict[str, Any]:
        c = int(curr or 0)
        p = int(prev or 0)
        if p == 0 and c == 0:
            return {"delta": "—", "isPositive": True}
        if p == 0:
            return {"delta": f"+{c * 100}%", "isPositive": True}
        pct = round(((c - p) / p) * 100)
        return {"delta": f"{'+' if pct > 0 else ''}{pct}%", "isPositive": pct >= 0}

    sparkline_rows = []
    if leads_scope:
        try:
            sp_res = await db.execute(text("""
                SELECT
                    date_trunc('week', created_at)::date::text as week,
                    COUNT(*) FILTER (WHERE status != 'lost') as new_leads,
                    COUNT(*) FILTER (WHERE status != 'lost' AND (pipeline_stage != 'stage_1_lead_gen' OR last_contact_at IS NOT NULL)) as connected,
                    COUNT(*) FILTER (WHERE status != 'lost' AND pipeline_stage = 'stage_3_site_visit_estimate') as scheduled,
                    COUNT(*) FILTER (WHERE status = 'won') as won,
                    COUNT(*) FILTER (WHERE status = 'lost') as lost
                FROM leads
                WHERE created_at >= NOW() - INTERVAL '8 weeks'
                GROUP BY date_trunc('week', created_at)
                ORDER BY week ASC
            """))
            sparkline_rows = [dict(r._mapping) for r in sp_res.fetchall()]
        except (SQLAlchemyError, ValueError, TypeError):
            pass

    def to_points(field: str) -> list[int]:
        pts = [int(r.get(field) or 0) for r in sparkline_rows]
        while len(pts) < 2:
            pts.insert(0, 0)
        return pts

    k = kpi_row
    return {
        "userRole": user.get("role"),
        "userId": user["id"],
        "userName": user.get("name"),
        "followUpThresholdHours": follow_up_threshold_hours,
        "kpis": {
            "newLeadsThisWeek": int(k.new_leads or 0) if k else 0,
            "activeJobs": int(k.active_jobs or 0) if k else 0,
            "pendingEstimates": int(k.est_sent or 0) if k else 0,
            "revenueMtd": float(k.revenue_mtd or 0) if (k and can_view_profit) else 0.0,
        },
        "sixKpis": {
            "newLeads": {"count": int(k.new_leads or 0) if k else 0, **calc_delta(k.new_leads if k else 0, k.prev_new_leads if k else 0), "sparkPoints": to_points("new_leads")},
            "connected": {"count": int(k.connected_leads or 0) if k else 0, **calc_delta(k.connected_leads if k else 0, k.prev_connected if k else 0), "sparkPoints": to_points("connected")},
            "estScheduled": {"count": int(k.est_scheduled or 0) if k else 0, **calc_delta(k.est_scheduled if k else 0, k.prev_scheduled if k else 0), "sparkPoints": to_points("scheduled")},
            "estSent": {"count": int(k.est_sent or 0) if k else 0, **calc_delta(k.est_sent if k else 0, k.prev_est_sent if k else 0), "sparkPoints": to_points("scheduled")},
            "jobsWon": {"count": int(k.jobs_won or 0) if k else 0, **calc_delta(k.jobs_won if k else 0, k.prev_jobs_won if k else 0), "sparkPoints": to_points("won")},
            "lostClosed": {"count": int(k.lost_closed or 0) if k else 0, **calc_delta(k.lost_closed if k else 0, k.prev_lost_closed if k else 0), "sparkPoints": to_points("lost")},
        },
        "recentActivities": recent_activities,
        "needsFollowUp": needs_follow_up,
        "myTasks": my_tasks,
        "activeJobs": active_jobs,
        "recentLeads": recent_leads,
        "topPerformers": top_performers,
        "trafficSummary": traffic_summary,
        "jobsStageMap": stage_map,
    }
