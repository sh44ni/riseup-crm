from typing import Any

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import require_any_permission, require_auth_user, require_permission
from app.core.redis import get_redis
from app.schemas.calendar_event import (
    CalendarEventPayload,
    CalendarEventSingleResponse,
    CalendarEventsListResponse,
    CalendarStatsResponse,
    CalendarWeatherResponse,
)
from app.services.calendar_service import (
    compute_calendar_stats,
    create_dispatch_calendar_event,
    delete_virtual_or_dispatch_event,
    fetch_calendar_weather,
    list_unified_calendar_events,
    update_virtual_or_dispatch_event,
)


class UpdateCalendarEventPayload(BaseModel):
    status: str | None = None
    title: str | None = None
    notes: str | None = None
    assignedToUserId: int | None = None
    assignedToName: str | None = None
    customerName: str | None = None
    date: str | None = None
    dayNumber: int | None = None
    month: int | None = None
    year: int | None = None
    startTime: str | None = None
    endTime: str | None = None
    category: str | None = None
    jobCode: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    city: str | None = None
    assignedToRole: str | None = None
    crewId: str | None = None
    crewName: str | None = None
    foremanName: str | None = None
    foremanPhone: str | None = None
    squares: float | None = None
    material: str | None = None
    deliverySupplier: str | None = None
    permitNumber: str | None = None
    permitType: str | None = None
    isWeatherSensitive: bool | None = None


router = APIRouter(prefix="/calendar", tags=["Admin Calendar Operations"])


@router.get("/weather", response_model=CalendarWeatherResponse)
@router.get("/events/weather", response_model=CalendarWeatherResponse)
async def get_calendar_weather(
    user: dict[str, Any] = Depends(require_auth_user()),
):
    data = await fetch_calendar_weather()
    return CalendarWeatherResponse(success=True, data=data)


@router.get("/stats", response_model=CalendarStatsResponse)
@router.get("/events/stats", response_model=CalendarStatsResponse)
async def get_calendar_stats(
    user: dict[str, Any] = Depends(require_auth_user()),
    db: AsyncSession = Depends(get_db),
):
    data = await compute_calendar_stats(db)
    return CalendarStatsResponse(success=True, data=data)


@router.get("/events", response_model=CalendarEventsListResponse)
async def get_calendar_events(
    startDate: str | None = Query(None),
    endDate: str | None = Query(None),
    crewId: str | None = Query(None),
    assignedToUserId: int | None = Query(None),
    category: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    user: dict[str, Any] = Depends(require_any_permission(["calendar.view", "jobs.view", "field:view_calendar"])),
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    payloads = await list_unified_calendar_events(
        db,
        crewId=crewId,
        assignedToUserId=assignedToUserId,
        category=category,
        status_filter=status_filter,
    )
    return CalendarEventsListResponse(
        success=True,
        data=payloads,
        total=len(payloads),
        message="Unified calendar events retrieved successfully",
    )


@router.post("/events", response_model=CalendarEventSingleResponse, status_code=status.HTTP_201_CREATED)
async def create_calendar_event(
    payload: CalendarEventPayload,
    user: dict[str, Any] = Depends(require_permission("calendar.create_event")),
    db: AsyncSession = Depends(get_db),
):
    await create_dispatch_calendar_event(db, payload, user.get("id"))
    return CalendarEventSingleResponse(success=True, data=payload, message="Event created successfully")


@router.put("/events/{event_id}", response_model=CalendarEventSingleResponse)
async def update_calendar_event(
    event_id: str,
    payload: UpdateCalendarEventPayload,
    user: dict[str, Any] = Depends(require_any_permission(["calendar.create_event", "jobs.edit"])),
    db: AsyncSession = Depends(get_db),
):
    payload_dict = payload.model_dump(exclude_unset=True)
    updated_payload, msg = await update_virtual_or_dispatch_event(db, event_id, payload, payload_dict)
    return CalendarEventSingleResponse(success=True, data=updated_payload, message=msg)


@router.delete("/events/{event_id}")
async def delete_calendar_event(
    event_id: str,
    user: dict[str, Any] = Depends(require_permission("calendar.create_event")),
    db: AsyncSession = Depends(get_db),
):
    msg = await delete_virtual_or_dispatch_event(db, event_id)
    return {"success": True, "message": msg}
