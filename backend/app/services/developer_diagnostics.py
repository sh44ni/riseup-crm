import asyncio
from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import get_redis

DEV_ERRORS = (SQLAlchemyError, OSError, ValueError, TypeError, KeyError, RuntimeError)


async def fetch_crm_stats_data(db: AsyncSession) -> dict[str, Any]:
    leads_data: dict[str, Any] = {"total": 0, "today": 0, "this_week": 0, "by_stage": [], "pipeline_value": 0}
    clients_data = {"total": 0}
    estimates_data: dict[str, Any] = {"total": 0, "by_status": []}
    sessions_data = {"active": 0}
    calendar_data = {"events_this_week": 0}
    tasks_data = {"pending": 0}

    try:
        res = await db.execute(text("SELECT COUNT(*) FROM leads"))
        leads_data["total"] = res.scalar() or 0
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("SELECT COUNT(*) FROM leads WHERE created_at >= date_trunc('day', NOW())"))
        leads_data["today"] = res.scalar() or 0
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("SELECT COUNT(*) FROM leads WHERE created_at >= date_trunc('week', NOW())"))
        leads_data["this_week"] = res.scalar() or 0
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("SELECT pipeline_stage, COUNT(*) FROM leads GROUP BY pipeline_stage"))
        leads_data["by_stage"] = [{"stage": row[0], "count": row[1]} for row in res.fetchall()]
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(
            text("SELECT COALESCE(SUM(estimated_value), 0) FROM leads WHERE pipeline_stage NOT IN ('lost', 'closed_lost')")
        )
        leads_data["pipeline_value"] = float(res.scalar() or 0)
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("SELECT COUNT(*) FROM clients"))
        clients_data["total"] = res.scalar() or 0
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("SELECT COUNT(*) FROM estimates"))
        estimates_data["total"] = res.scalar() or 0
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("SELECT status, COUNT(*) FROM estimates GROUP BY status"))
        estimates_data["by_status"] = [{"status": row[0], "count": row[1]} for row in res.fetchall()]
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("SELECT COUNT(*) FROM admin_sessions WHERE expires_at > NOW()"))
        sessions_data["active"] = res.scalar() or 0
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(
            text(
                "SELECT COUNT(*) FROM crm_calendar_events "
                "WHERE start_time >= date_trunc('week', NOW()) AND start_time < date_trunc('week', NOW()) + interval '7 days'"
            )
        )
        calendar_data["events_this_week"] = res.scalar() or 0
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("SELECT COUNT(*) FROM tasks WHERE completed_at IS NULL"))
        tasks_data["pending"] = res.scalar() or 0
    except DEV_ERRORS:
        pass

    return {
        "ok": True,
        "leads": leads_data,
        "clients": clients_data,
        "estimates": estimates_data,
        "sessions": sessions_data,
        "calendar": calendar_data,
        "tasks": tasks_data,
    }


async def fetch_active_sessions_data(db: AsyncSession) -> dict[str, Any]:
    admin_sessions = []
    try:
        query = text("""
            SELECT s.id, s.token, s.user_id, s.created_at, s.expires_at, s.ip_address, s.user_agent,
                   u.name, u.email, u.role
            FROM admin_sessions s
            LEFT JOIN users u ON s.user_id = u.id
            WHERE s.expires_at > NOW()
            ORDER BY s.created_at DESC
        """)
        res = await db.execute(query)
        for row in res.fetchall():
            token_val = row[1]
            masked_token = (
                (token_val[:8] + "..." + token_val[-4:])
                if token_val and len(token_val) >= 12
                else (token_val or "")
            )
            admin_sessions.append({
                "id": row[0],
                "token": masked_token,
                "user_id": row[2],
                "created_at": row[3].isoformat() if row[3] else None,
                "expires_at": row[4].isoformat() if row[4] else None,
                "ip_address": row[5],
                "user_agent": row[6],
                "user_name": row[7],
                "user_email": row[8],
                "user_role": row[9],
            })
    except DEV_ERRORS:
        pass

    dev_count = 0
    try:
        redis = get_redis()
        keys = await asyncio.wait_for(redis.keys("dev_session:*"), timeout=0.25)
        dev_count = len(keys)
    except DEV_ERRORS:
        pass

    return {"ok": True, "admin_sessions": admin_sessions, "developer_sessions_count": dev_count}


async def kill_admin_session_data(session_id: int, db: AsyncSession) -> dict[str, Any]:
    try:
        res = await db.execute(text("SELECT token FROM admin_sessions WHERE id = :id"), {"id": session_id})
        session_token = res.scalar()
        if session_token:
            redis = get_redis()
            await asyncio.wait_for(redis.delete(f"session_user:{session_token}"), timeout=0.25)

        await db.execute(text("DELETE FROM admin_sessions WHERE id = :id"), {"id": session_id})
        await db.commit()
    except DEV_ERRORS:
        pass
    return {"ok": True, "message": "Session killed."}


async def fetch_database_overview_data(db: AsyncSession) -> dict[str, Any]:
    result: dict[str, Any] = {
        "ok": True,
        "database_size": "0 B",
        "database_size_bytes": 0,
        "tables": [],
        "active_connections": [],
        "index_stats": [],
    }
    try:
        res = await db.execute(text("SELECT pg_database_size(current_database())"))
        size_bytes = res.scalar() or 0
        result["database_size_bytes"] = size_bytes
        if size_bytes >= 1073741824:
            result["database_size"] = f"{size_bytes / 1073741824:.1f} GB"
        elif size_bytes >= 1048576:
            result["database_size"] = f"{size_bytes / 1048576:.1f} MB"
        elif size_bytes >= 1024:
            result["database_size"] = f"{size_bytes / 1024:.1f} KB"
        else:
            result["database_size"] = f"{size_bytes} B"
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("""
            SELECT 
                s.relname as table_name,
                s.n_live_tup as live_tuples,
                s.n_dead_tup as dead_tuples,
                s.last_vacuum,
                s.last_autovacuum,
                s.last_analyze,
                pg_total_relation_size(s.schemaname||'.'||s.relname) as size_bytes
            FROM pg_stat_user_tables s
            WHERE s.schemaname = 'public'
            ORDER BY s.n_live_tup DESC
        """))
        tables = []
        for row in res.fetchall():
            r = dict(row._mapping)
            for key in ("last_vacuum", "last_autovacuum", "last_analyze"):
                if r.get(key):
                    r[key] = r[key].isoformat() if hasattr(r[key], "isoformat") else str(r[key])
                else:
                    r[key] = None
            sb = r.get("size_bytes", 0) or 0
            if sb >= 1048576:
                r["size"] = f"{sb / 1048576:.1f} MB"
            elif sb >= 1024:
                r["size"] = f"{sb / 1024:.1f} KB"
            else:
                r["size"] = f"{sb} B"
            tables.append(r)
        result["tables"] = tables
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("""
            SELECT pid, state, wait_event_type, query, usename, client_addr,
                   EXTRACT(EPOCH FROM (now() - backend_start))::int as duration_seconds
            FROM pg_stat_activity 
            WHERE datname = current_database() AND pid != pg_backend_pid()
            ORDER BY backend_start DESC
        """))
        conns = []
        for row in res.fetchall():
            r = dict(row._mapping)
            r["client_addr"] = str(r.get("client_addr") or "local")
            r["query"] = (r.get("query") or "")[:200]
            conns.append(r)
        result["active_connections"] = conns
    except DEV_ERRORS:
        pass

    try:
        res = await db.execute(text("""
            SELECT indexrelname, idx_scan, idx_tup_read, idx_tup_fetch, 
                   pg_relation_size(indexrelid) as size 
            FROM pg_stat_user_indexes 
            ORDER BY idx_scan ASC LIMIT 20
        """))
        result["index_stats"] = [dict(row._mapping) for row in res.fetchall()]
    except DEV_ERRORS:
        pass

    return result


async def fetch_developer_audit_logs_data(
    db: AsyncSession,
    action: str | None,
    user_id: int | None,
    entity_type: str | None,
    limit: int,
    offset: int,
) -> dict[str, Any]:
    try:
        where_clauses = []
        params: dict[str, Any] = {"limit": limit, "offset": offset}

        if action:
            where_clauses.append("a.action = :action")
            params["action"] = action
        if user_id:
            where_clauses.append("a.user_id = :user_id")
            params["user_id"] = user_id
        if entity_type:
            where_clauses.append("a.resource_type = :entity_type")
            params["entity_type"] = entity_type

        where_sql = ("WHERE " + " AND ".join(where_clauses)) if where_clauses else ""

        query = f"""
            SELECT a.*, u.name as user_name, u.email as user_email 
            FROM audit_logs a 
            LEFT JOIN users u ON a.user_id = u.id 
            {where_sql}
            ORDER BY a.created_at DESC 
            LIMIT :limit OFFSET :offset
        """
        count_query = f"SELECT COUNT(*) FROM audit_logs a {where_sql}"

        res = await db.execute(text(query), params)
        rows = [dict(row._mapping) for row in res.fetchall()]
        for r in rows:
            if r.get("created_at"):
                r["created_at"] = r["created_at"].isoformat()

        count_res = await db.execute(text(count_query), params)
        total = count_res.scalar() or 0

        return {"ok": True, "audit_logs": rows, "total": total}
    except DEV_ERRORS:
        return {"ok": True, "audit_logs": [], "total": 0, "note": "audit_logs table not found"}
