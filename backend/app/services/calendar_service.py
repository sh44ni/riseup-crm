import time
from datetime import UTC, datetime, timedelta
from datetime import date as py_date
from typing import Any
from zoneinfo import ZoneInfo

import httpx
from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.calendar_event import CalendarEvent
from app.schemas.calendar_event import CalendarEventPayload, CalendarStatsData, CalendarWeatherData

COMPANY_TZ = ZoneInfo("America/Los_Angeles")
_weather_cache: dict[str, Any] = {"data": None, "timestamp": 0}


def to_company_tz(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(COMPANY_TZ)


async def fetch_calendar_weather() -> CalendarWeatherData:
    now_ts = time.time()
    if _weather_cache["data"] and (now_ts - _weather_cache["timestamp"] < 600):
        return _weather_cache["data"]

    weather_data = CalendarWeatherData(
        tempF=72, windSpeedMph=8, gustMph=12, condition="Sunny & Clear",
        safetyStatus="safe", safetyLabel="All Zones Safe for Rooftop Work", city="Oceanside / North County",
    )
    try:
        url = (
            "https://api.open-meteo.com/v1/forecast?latitude=33.1959&longitude=-117.3795"
            "&current=temperature_2m,relative_humidity_2m,is_day,precipitation,weather_code,wind_speed_10m,wind_gusts_10m"
            "&temperature_unit=fahrenheit&wind_speed_unit=mph"
        )
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(url)
            if resp.status_code == 200:
                cur = resp.json().get("current", {})
                temp = round(cur.get("temperature_2m", 72))
                wind = round(cur.get("wind_speed_10m", 8))
                gusts = round(cur.get("wind_gusts_10m", wind + 4))
                w_code = cur.get("weather_code", 0)
                cond = (
                    "Clear Skies" if w_code == 0 else
                    "Partly Cloudy" if w_code in (1, 2) else
                    "Overcast" if w_code == 3 else
                    "Coastal Fog" if w_code in (45, 48) else
                    "Rain / Showers" if w_code in (51, 53, 55, 61, 63, 65, 80, 81) else "Breezy & Fair"
                )
                if wind >= 30 or gusts >= 40:
                    safety_status, safety_label = "hazard", "OSHA Wind Limit Exceeded (>30mph)"
                elif wind >= 20 or gusts >= 25:
                    safety_status, safety_label = "caution", "Caution - Elevated Wind Gusts"
                else:
                    safety_status, safety_label = "safe", "All Zones Safe for Rooftop Work"
                weather_data = CalendarWeatherData(
                    tempF=temp, windSpeedMph=wind, gustMph=gusts, condition=cond,
                    safetyStatus=safety_status, safetyLabel=safety_label, city="Oceanside / Carlsbad",
                )
                _weather_cache["data"] = weather_data
                _weather_cache["timestamp"] = now_ts
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        pass
    return weather_data


async def compute_calendar_stats(db: AsyncSession) -> CalendarStatsData:
    today_dt = py_date.today()
    active_team_count = (await db.execute(text("SELECT COUNT(*) FROM users WHERE status = 'active'"))).scalar() or 0
    t_row = (
        await db.execute(
            text(
                "SELECT COUNT(*), COUNT(CASE WHEN completed_at IS NOT NULL THEN 1 END) "
                "FROM tasks WHERE DATE(due_at) = :td OR DATE(completed_at) = :td"
            ),
            {"td": today_dt},
        )
    ).first()
    ops_today, comp_today = (t_row[0], t_row[1]) if t_row else (0, 0)
    if ops_today == 0:
        e_row = (
            await db.execute(
                text("SELECT COUNT(*), COUNT(CASE WHEN status = 'completed' THEN 1 END) FROM crm_calendar_events WHERE date = :td"),
                {"td": today_dt},
            )
        ).first()
        if e_row and e_row[0] > 0:
            ops_today, comp_today = e_row[0], e_row[1]

    upcoming_deliveries = (
        await db.execute(
            text(
                "SELECT COUNT(*) FROM tasks WHERE (event_type IN ('project_op', 'boom_delivery') OR entity_type = 'job') "
                "AND DATE(due_at) >= :td AND DATE(due_at) <= :next_week"
            ),
            {"td": today_dt, "next_week": today_dt + timedelta(days=7)},
        )
    ).scalar() or 0
    if upcoming_deliveries == 0:
        upcoming_deliveries = (
            await db.execute(
                text("SELECT COUNT(*) FROM crm_calendar_events WHERE category = 'boom_delivery' AND date >= :td AND date <= :next_week"),
                {"td": today_dt, "next_week": today_dt + timedelta(days=7)},
            )
        ).scalar() or 0

    pending_permits = (
        await db.execute(text("SELECT COUNT(*) FROM tasks WHERE event_type IN ('permit_filing', 'city_permit') AND completed_at IS NULL"))
    ).scalar() or 0
    if pending_permits == 0:
        pending_permits = (
            await db.execute(text("SELECT COUNT(*) FROM crm_calendar_events WHERE category = 'city_permit' AND status != 'completed'"))
        ).scalar() or 0

    conflicts_res = await db.execute(
        text(
            "SELECT assigned_to_user_id, DATE(due_at) FROM tasks "
            "WHERE assigned_to_user_id IS NOT NULL AND completed_at IS NULL AND due_at IS NOT NULL "
            "GROUP BY assigned_to_user_id, DATE(due_at) HAVING COUNT(*) > 1"
        )
    )
    return CalendarStatsData(
        activeTeamMembers=int(active_team_count),
        operationsToday=int(ops_today),
        completedToday=int(comp_today),
        upcomingDeliveries=int(upcoming_deliveries),
        pendingPermits=int(pending_permits),
        scheduleConflicts=len(conflicts_res.fetchall()),
    )


async def list_unified_calendar_events(
    db: AsyncSession,
    *,
    crewId: str | None = None,
    assignedToUserId: int | None = None,
    category: str | None = None,
    status_filter: str | None = None,
) -> list[CalendarEventPayload]:
    stmt = select(CalendarEvent).order_by(CalendarEvent.date.asc(), CalendarEvent.start_time.asc())
    if assignedToUserId:
        stmt = stmt.where(CalendarEvent.assigned_to_user_id == assignedToUserId)
    elif crewId:
        stmt = stmt.where((CalendarEvent.assigned_to_user_id == int(crewId)) | (CalendarEvent.crew_id == crewId)) if crewId.isdigit() else stmt.where(CalendarEvent.crew_id == crewId)
    if category:
        stmt = stmt.where(CalendarEvent.category == category)
    if status_filter:
        stmt = stmt.where(CalendarEvent.status == status_filter)

    records = (await db.execute(stmt)).scalars().all()
    users_list = [dict(r._mapping) for r in (await db.execute(text("SELECT id, name, role, phone FROM users WHERE status = 'active'"))).fetchall()]
    user_by_name = {u["name"].lower().strip(): u for u in users_list if u.get("name")}
    user_by_id = {u["id"]: u for u in users_list}
    default_assignee = users_list[0] if users_list else {"id": 1, "name": "Sam Martinez", "role": "owner", "phone": "(760) 555-0100"}

    payloads: list[CalendarEventPayload] = []
    for e in records:
        assigned_u = (
            (user_by_id.get(e.assigned_to_user_id) if e.assigned_to_user_id else None)
            or (user_by_name.get(e.crew_name.lower().strip()) if e.crew_name else None)
            or (user_by_name.get(e.foreman_name.lower().strip()) if e.foreman_name else None)
            or default_assignee
        )
        assigned_name = assigned_u["name"]
        assigned_role = (assigned_u.get("role") or "Team Member").replace("_", " ").title()
        payloads.append(
            CalendarEventPayload(
                id=e.id, title=e.title, jobCode=e.job_code, customerName=e.customer_name,
                phone=e.phone, email=e.email, address=e.address, city=e.city,
                date=e.date.isoformat() if hasattr(e.date, "isoformat") else str(e.date),
                dayNumber=e.day_number, month=e.month, year=e.year,
                startTime=e.start_time, endTime=e.end_time, category=e.category, status=e.status,
                assignedToUserId=assigned_u["id"], assignedToName=assigned_name, assignedToRole=assigned_role,
                crewId=str(assigned_u["id"]), crewName=assigned_name, foremanName=assigned_name,
                foremanPhone=assigned_u.get("phone") or e.foreman_phone,
                squares=float(e.squares) if e.squares is not None else None,
                material=e.material, deliverySupplier=e.delivery_supplier,
                permitNumber=e.permit_number, permitType=e.permit_type, notes=e.notes,
                isWeatherSensitive=e.is_weather_sensitive,
                completedAt=e.completed_at.isoformat() if e.completed_at else None, sourceType="dispatch",
            )
        )

    try:
        jobs_rows = [
            dict(r._mapping) for r in (
                await db.execute(
                    text("SELECT id, job_number, customer_name, customer_phone, customer_email, address, city, scheduled_start, estimated_days, crew_lead, status, notes FROM jobs WHERE scheduled_start IS NOT NULL")
                )
            ).fetchall()
        ]
        for j in jobs_rows:
            raw_start = j.get("scheduled_start")
            if isinstance(raw_start, str):
                try:
                    raw_start = datetime.fromisoformat(raw_start.replace("Z", "+00:00"))
                except ValueError:
                    continue
            if not raw_start:
                continue
            d_val = raw_start.date() if isinstance(raw_start, datetime) else raw_start
            assigned_u = user_by_name.get(str(j["crew_lead"]).lower().strip()) if j.get("crew_lead") else None
            job_cat = "roof_install"
            job_status = "in_progress" if j.get("status") == "in_progress" else ("completed" if j.get("status") in ("complete", "completed", "closed", "paid") else "scheduled")
            if (category and category not in ("all", job_cat)) or (status_filter and status_filter != job_status) or (assignedToUserId and (not assigned_u or assigned_u["id"] != assignedToUserId)):
                continue
            payloads.append(
                CalendarEventPayload(
                    id=f"job-{j['id']}", title=f"Roof Install: {j.get('customer_name') or 'Customer'}",
                    jobCode=j.get("job_number") or f"JOB-{j['id']}", customerName=j.get("customer_name") or "Pipeline Client",
                    phone=j.get("customer_phone") or "(760) 555-0100", email=j.get("customer_email"),
                    address=j.get("address") or "North County Site", city=j.get("city") or "Carlsbad",
                    date=d_val.isoformat(), dayNumber=d_val.day, month=d_val.month, year=d_val.year,
                    startTime="07:00 AM", endTime="03:30 PM", category=job_cat, status=job_status,
                    assignedToUserId=assigned_u["id"] if assigned_u else None,
                    assignedToName=assigned_u["name"] if assigned_u else (j.get("crew_lead") or "Assigned Lead"),
                    assignedToRole=(assigned_u.get("role") or "Project Manager").replace("_", " ").title() if assigned_u else "Field Lead",
                    crewId=str(assigned_u["id"]) if assigned_u else None,
                    crewName=assigned_u["name"] if assigned_u else (j.get("crew_lead") or "Assigned Lead"),
                    foremanName=assigned_u["name"] if assigned_u else (j.get("crew_lead") or "Field Lead"),
                    foremanPhone=assigned_u.get("phone") if assigned_u else None,
                    notes=j.get("notes") or f"Pipeline Job {j.get('job_number')}", sourceType="pipeline_job",
                )
            )
    except (SQLAlchemyError, ValueError, TypeError, KeyError):
        pass

    try:
        leads_rows = [
            dict(r._mapping) for r in (
                await db.execute(
                    text("SELECT id, full_name, phone, email, address, city, site_visit_scheduled_at, assigned_to_user_id, status, notes FROM leads WHERE site_visit_scheduled_at IS NOT NULL")
                )
            ).fetchall()
        ]
        for l in leads_rows:
            raw_visit = l.get("site_visit_scheduled_at")
            if isinstance(raw_visit, str):
                try:
                    raw_visit = datetime.fromisoformat(raw_visit.replace("Z", "+00:00"))
                except ValueError:
                    continue
            if not raw_visit:
                continue
            d_val = raw_visit.date() if isinstance(raw_visit, datetime) else raw_visit
            assigned_u = user_by_id.get(l.get("assigned_to_user_id"))
            lead_cat, lead_status = "roof_inspection", ("completed" if l.get("status") == "won" else "scheduled")
            if (category and category not in ("all", lead_cat)) or (status_filter and status_filter != lead_status) or (assignedToUserId and l.get("assigned_to_user_id") != assignedToUserId):
                continue
            if isinstance(raw_visit, datetime):
                local_visit = to_company_tz(raw_visit)
                d_val = local_visit.date()
                time_str = local_visit.strftime("%I:%M %p").lstrip("0") or "12:00 AM"
                end_time_str = (local_visit + timedelta(hours=1, minutes=30)).strftime("%I:%M %p").lstrip("0") or "12:00 AM"
            else:
                time_str, end_time_str = "09:00 AM", "10:30 AM"
            payloads.append(
                CalendarEventPayload(
                    id=f"lead-visit-{l['id']}", title=f"Site Inspection: {l.get('full_name') or 'Lead'}",
                    jobCode=f"LEAD-{l['id']}", customerName=l.get("full_name") or "Site Visit Client",
                    phone=l.get("phone") or "(760) 555-0100", email=l.get("email"),
                    address=l.get("address") or "Jobsite", city=l.get("city") or "North County",
                    date=d_val.isoformat(), dayNumber=d_val.day, month=d_val.month, year=d_val.year,
                    startTime=time_str, endTime=end_time_str, category=lead_cat, status=lead_status,
                    assignedToUserId=assigned_u["id"] if assigned_u else l.get("assigned_to_user_id"),
                    assignedToName=assigned_u["name"] if assigned_u else "Assigned Inspector",
                    assignedToRole=(assigned_u.get("role") or "Sales Rep").replace("_", " ").title() if assigned_u else "Estimator",
                    crewId=str(assigned_u["id"]) if assigned_u else None,
                    crewName=assigned_u["name"] if assigned_u else "Assigned Inspector",
                    foremanName=assigned_u["name"] if assigned_u else "Inspector",
                    foremanPhone=assigned_u.get("phone") if assigned_u else None,
                    notes=l.get("notes") or f"12-Point Roof Inspection for {l.get('full_name')}", sourceType="pipeline_lead",
                )
            )
    except (SQLAlchemyError, ValueError, TypeError, KeyError):
        pass

    try:
        tasks_rows = [
            dict(r._mapping) for r in (
                await db.execute(
                    text("SELECT id, title, description, assigned_to, assigned_to_user_id, due_at, end_at, completed_at, priority, event_type, entity_type, entity_id, work_category FROM tasks WHERE due_at IS NOT NULL")
                )
            ).fetchall()
        ]
        for t in tasks_rows:
            raw_due = t.get("due_at")
            if isinstance(raw_due, str):
                try:
                    raw_due = datetime.fromisoformat(raw_due.replace("Z", "+00:00"))
                except ValueError:
                    continue
            if not raw_due:
                continue
            d_val = raw_due.date() if isinstance(raw_due, datetime) else raw_due
            assigned_u = user_by_id.get(t.get("assigned_to_user_id"))
            ev_t = t.get("event_type")
            task_cat = "client_visit" if ev_t in ("roof_inspection", "client_visit") else ("city_permit" if ev_t == "city_permit" else ("warranty_audit" if ev_t == "warranty_audit" else "team_task"))
            task_status = "completed" if t.get("completed_at") else "scheduled"
            if (category and category not in ("all", task_cat)) or (status_filter and status_filter != task_status) or (assignedToUserId and t.get("assigned_to_user_id") != assignedToUserId):
                continue
            time_str = raw_due.strftime("%I:%M %p") if isinstance(raw_due, datetime) else "09:00 AM"
            raw_end = t.get("end_at")
            if isinstance(raw_end, str):
                try:
                    raw_end = datetime.fromisoformat(raw_end.replace("Z", "+00:00"))
                except ValueError:
                    raw_end = None
            end_time_str = raw_end.strftime("%I:%M %p") if isinstance(raw_end, datetime) else ((raw_due + timedelta(hours=1)).strftime("%I:%M %p") if isinstance(raw_due, datetime) else "10:00 AM")
            payloads.append(
                CalendarEventPayload(
                    id=f"task-{t['id']}", title=t.get("title") or "Team Operation", jobCode=f"TASK-{t['id']}",
                    customerName=t.get("assigned_to") or "Team Task", phone=assigned_u.get("phone") if assigned_u else None,
                    email=None, address="Headquarters", city="North County",
                    date=d_val.isoformat(), dayNumber=d_val.day, month=d_val.month, year=d_val.year,
                    startTime=time_str, endTime=end_time_str, category=task_cat, status=task_status,
                    assignedToUserId=assigned_u["id"] if assigned_u else t.get("assigned_to_user_id"),
                    assignedToName=assigned_u["name"] if assigned_u else (t.get("assigned_to") or "Team Member"),
                    assignedToRole=(assigned_u.get("role") or "Team Member").replace("_", " ").title() if assigned_u else "Team Member",
                    crewId=str(assigned_u["id"]) if assigned_u else None,
                    crewName=assigned_u["name"] if assigned_u else "Team Member",
                    foremanName=assigned_u["name"] if assigned_u else "Team Member",
                    foremanPhone=assigned_u.get("phone") if assigned_u else None,
                    notes=t.get("description"),
                    completedAt=t.get("completed_at").isoformat() if t.get("completed_at") and hasattr(t.get("completed_at"), "isoformat") else None,
                    sourceType="task",
                )
            )
    except (SQLAlchemyError, ValueError, TypeError, KeyError):
        pass

    payloads.sort(key=lambda x: (x.date, x.startTime))
    return payloads


async def create_dispatch_calendar_event(
    db: AsyncSession, payload: CalendarEventPayload, user_id: int | None
) -> CalendarEvent:
    parsed_date = py_date.fromisoformat(payload.date) if isinstance(payload.date, str) else payload.date
    event = CalendarEvent(
        id=payload.id, title=payload.title, job_code=payload.jobCode,
        customer_name=payload.customerName or "Team Operation", phone=payload.phone, email=payload.email,
        address=payload.address or "Headquarters", city=payload.city or "North County",
        date=parsed_date, day_number=payload.dayNumber, month=payload.month, year=payload.year,
        start_time=payload.startTime, end_time=payload.endTime, category=payload.category, status=payload.status,
        assigned_to_user_id=payload.assignedToUserId,
        crew_id=str(payload.assignedToUserId) if payload.assignedToUserId else payload.crewId,
        crew_name=payload.assignedToName or payload.crewName or "Assigned Member",
        foreman_name=payload.assignedToRole or payload.foremanName or "Team Member",
        foreman_phone=payload.foremanPhone, squares=payload.squares, material=payload.material,
        delivery_supplier=payload.deliverySupplier, permit_number=payload.permitNumber,
        permit_type=payload.permitType, notes=payload.notes, is_weather_sensitive=payload.isWeatherSensitive or False,
    )
    db.add(event)
    if payload.category in ("team_task", "manual_task") or payload.id.startswith("task-"):
        try:
            due_dt = datetime.combine(parsed_date, datetime.strptime(payload.startTime, "%I:%M %p").time()).replace(tzinfo=UTC)
        except ValueError:
            due_dt = datetime.now(UTC)
        await db.execute(
            text("INSERT INTO tasks (title, description, assigned_to, assigned_to_user_id, due_at, event_type, priority, created_by_user_id) VALUES (:title, :desc, :assigned_to, :uid, :due_at, :event_type, 'normal', :creator)"),
            {"title": payload.title, "desc": payload.notes or "", "assigned_to": payload.assignedToName or "Team Member", "uid": payload.assignedToUserId, "due_at": due_dt, "event_type": payload.category, "creator": user_id},
        )
    await db.commit()
    await db.refresh(event)
    return event


async def update_virtual_or_dispatch_event(
    db: AsyncSession, event_id: str, payload: Any, payload_dict: dict[str, Any]
) -> tuple[CalendarEventPayload, str]:
    if event_id.startswith("task-"):
        raw_tid = event_id.replace("task-", "")
        if raw_tid.isdigit():
            t_id = int(raw_tid)
            completed_val = datetime.now(UTC) if payload.status == "completed" else None
            task_updates, task_params = [], {"id": t_id}
            if "status" in payload_dict:
                task_updates.append("completed_at = :completed_at")
                task_params["completed_at"] = completed_val
            if "title" in payload_dict:
                task_updates.append("title = :title")
                task_params["title"] = payload.title
            if "notes" in payload_dict:
                task_updates.append("description = :notes")
                task_params["notes"] = payload.notes
            if "assignedToUserId" in payload_dict:
                task_updates.append("assigned_to_user_id = :uid")
                task_params["uid"] = payload.assignedToUserId
            if "assignedToName" in payload_dict:
                task_updates.append("assigned_to = :assigned_to")
                task_params["assigned_to"] = payload.assignedToName
            if task_updates:
                await db.execute(text(f"UPDATE tasks SET {', '.join(task_updates)} WHERE id = :id"), task_params)
                await db.commit()
            return (
                CalendarEventPayload(
                    id=event_id, title=payload.title or "Team Operation", jobCode=f"TASK-{t_id}",
                    customerName=payload.customerName or "Team Task", address="Headquarters", city="North County",
                    date=payload.date or "2026-09-18", dayNumber=payload.dayNumber or 18, month=payload.month or 9, year=payload.year or 2026,
                    startTime=payload.startTime or "09:00 AM", endTime=payload.endTime or "10:00 AM",
                    category=payload.category or "team_task", status=payload.status or ("completed" if completed_val else "scheduled"),
                    assignedToUserId=payload.assignedToUserId, assignedToName=payload.assignedToName,
                    completedAt=completed_val.isoformat() if completed_val else None, sourceType="task",
                ),
                "Task updated successfully",
            )

    if event_id.startswith("lead-visit-"):
        raw_lid = event_id.replace("lead-visit-", "")
        if raw_lid.isdigit():
            l_id = int(raw_lid)
            lead_row = (await db.execute(text("SELECT id, full_name, phone, email, address, city, site_visit_scheduled_at FROM leads WHERE id = :id"), {"id": l_id})).mappings().first()
            if not lead_row:
                raise HTTPException(status_code=404, detail="Lead not found for this calendar event")
            lead_updates, lead_params = [], {"id": l_id}
            if payload.status == "cancelled":
                lead_updates.append("site_visit_scheduled_at = NULL")
            elif "date" in payload_dict and payload.date:
                combined_str = f"{payload.date} {payload.startTime or '09:00 AM'}"
                for fmt in ("%Y-%m-%d %I:%M %p", "%Y-%m-%d %H:%M", "%Y-%m-%d %I:%M%p"):
                    try:
                        lead_params["scheduled_at"] = datetime.strptime(combined_str, fmt).replace(tzinfo=COMPANY_TZ).astimezone(UTC)
                        lead_updates.append("site_visit_scheduled_at = :scheduled_at")
                        break
                    except ValueError:
                        continue
            if lead_updates:
                await db.execute(text(f"UPDATE leads SET {', '.join(lead_updates)}, updated_at = NOW() WHERE id = :id"), lead_params)
                await db.commit()
            refreshed = (await db.execute(text("SELECT id, full_name, phone, email, address, city, site_visit_scheduled_at FROM leads WHERE id = :id"), {"id": l_id})).mappings().first()
            sched = refreshed["site_visit_scheduled_at"] if refreshed else None
            if sched:
                local_sched = to_company_tz(sched) if isinstance(sched, datetime) else sched
                resp_date = local_sched.strftime("%Y-%m-%d")
                resp_start = local_sched.strftime("%I:%M %p").lstrip("0") or "12:00 AM"
            else:
                resp_date, resp_start = payload.date or "", payload.startTime or "09:00 AM"
            resp_status = "cancelled" if payload.status == "cancelled" else ("scheduled" if sched else "cancelled")
            return (
                CalendarEventPayload(
                    id=event_id, title=payload.title or f"Estimate – {lead_row['full_name']}", jobCode=f"LEAD-{l_id}",
                    customerName=payload.customerName or lead_row["full_name"] or "",
                    phone=payload.phone or lead_row.get("phone") or "", email=payload.email or lead_row.get("email") or "",
                    address=payload.address or lead_row.get("address") or "", city=payload.city or lead_row.get("city") or "San Diego",
                    date=resp_date, dayNumber=int(resp_date.split("-")[2]) if resp_date else 1,
                    month=int(resp_date.split("-")[1]) if resp_date else 1, year=int(resp_date.split("-")[0]) if resp_date else 2026,
                    startTime=resp_start, endTime=payload.endTime or "10:00 AM", category="roof_inspection",
                    status=resp_status, assignedToUserId=payload.assignedToUserId, assignedToName=payload.assignedToName, sourceType="pipeline_lead",
                ),
                "Lead appointment updated successfully",
            )

    event = (await db.execute(select(CalendarEvent).where(CalendarEvent.id == event_id))).scalar_one_or_none()
    if not event:
        raise HTTPException(status_code=404, detail="Calendar event not found")
    mapping = {
        "title": "title", "jobCode": "job_code", "customerName": "customer_name", "phone": "phone", "email": "email",
        "address": "address", "city": "city", "startTime": "start_time", "endTime": "end_time", "category": "category",
        "status": "status", "assignedToUserId": "assigned_to_user_id", "crewId": "crew_id", "crewName": "crew_name",
        "foremanName": "foreman_name", "foremanPhone": "foreman_phone", "squares": "squares", "material": "material",
        "deliverySupplier": "delivery_supplier", "permitNumber": "permit_number", "permitType": "permit_type",
        "notes": "notes", "isWeatherSensitive": "is_weather_sensitive",
    }
    for client_k, model_k in mapping.items():
        if client_k in payload_dict:
            setattr(event, model_k, payload_dict[client_k])
    if "assignedToName" in payload_dict and payload.assignedToName:
        event.crew_name = payload.assignedToName
    if "assignedToRole" in payload_dict and payload.assignedToRole:
        event.foreman_name = payload.assignedToRole
    if "date" in payload_dict and payload.date:
        event.date = py_date.fromisoformat(payload.date) if isinstance(payload.date, str) else payload.date
    for k, attr in (("dayNumber", "day_number"), ("month", "month"), ("year", "year")):
        if k in payload_dict:
            setattr(event, attr, payload_dict[k])
    if payload.status == "completed" and not event.completed_at:
        event.completed_at = datetime.now(UTC)
    elif payload.status and payload.status != "completed":
        event.completed_at = None
    await db.commit()
    await db.refresh(event)
    return (
        CalendarEventPayload(
            id=event.id, title=event.title, jobCode=event.job_code, customerName=event.customer_name,
            phone=event.phone, email=event.email, address=event.address, city=event.city,
            date=event.date.isoformat() if hasattr(event.date, "isoformat") else str(event.date),
            dayNumber=event.day_number, month=event.month, year=event.year,
            startTime=event.start_time, endTime=event.end_time, category=event.category, status=event.status,
            assignedToUserId=event.assigned_to_user_id, assignedToName=event.crew_name, assignedToRole=event.foreman_name,
            crewId=event.crew_id, crewName=event.crew_name, foremanName=event.foreman_name, foremanPhone=event.foreman_phone,
            squares=float(event.squares) if event.squares is not None else None, material=event.material,
            deliverySupplier=event.delivery_supplier, permitNumber=event.permit_number, permitType=event.permit_type,
            notes=event.notes, isWeatherSensitive=event.is_weather_sensitive,
            completedAt=event.completed_at.isoformat() if event.completed_at else None, sourceType="dispatch",
        ),
        "Event updated successfully",
    )


async def delete_virtual_or_dispatch_event(db: AsyncSession, event_id: str) -> str:
    if event_id.startswith("task-"):
        raw_tid = event_id.replace("task-", "")
        if raw_tid.isdigit():
            await db.execute(text("DELETE FROM tasks WHERE id = :id"), {"id": int(raw_tid)})
            await db.commit()
            return "Task deleted successfully"
    if event_id.startswith("lead-visit-"):
        raw_lid = event_id.replace("lead-visit-", "")
        if raw_lid.isdigit():
            await db.execute(text("UPDATE leads SET site_visit_scheduled_at = NULL, updated_at = NOW() WHERE id = :id"), {"id": int(raw_lid)})
            await db.commit()
            return "Lead appointment cancelled successfully"
    event = (await db.execute(select(CalendarEvent).where(CalendarEvent.id == event_id))).scalar_one_or_none()
    if not event:
        raise HTTPException(status_code=404, detail="Calendar event not found")
    await db.delete(event)
    await db.commit()
    return "Event deleted successfully"
