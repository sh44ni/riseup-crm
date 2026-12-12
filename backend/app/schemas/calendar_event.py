from typing import Literal

from pydantic import BaseModel

CalendarEventCategory = Literal[
    "team_task",
    "client_visit",
    "project_op",
    "city_permit",
    "warranty_audit",
    "roof_install",
    "boom_delivery",
    "roof_inspection",
    "warranty_checkin",
    "manual_task"
]

CalendarEventStatus = Literal[
    "scheduled",
    "in_progress",
    "completed",
    "weather_delay",
    "cancelled"
]


class CalendarEventPayload(BaseModel):
    id: str
    title: str
    jobCode: str | None = None
    customerName: str | None = "Team Operation"
    phone: str | None = None
    email: str | None = None
    address: str | None = "Headquarters"
    city: str | None = "North County"
    date: str  # 'YYYY-MM-DD'
    dayNumber: int
    month: int
    year: int
    startTime: str
    endTime: str
    category: CalendarEventCategory
    status: CalendarEventStatus = "scheduled"
    assignedToUserId: int | None = None
    assignedToName: str | None = None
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
    notes: str | None = None
    isWeatherSensitive: bool | None = False
    completedAt: str | None = None
    sourceType: str | None = "dispatch"


class CalendarEventsListResponse(BaseModel):
    success: bool = True
    data: list[CalendarEventPayload]
    total: int
    message: str | None = None


class CalendarEventSingleResponse(BaseModel):
    success: bool = True
    data: CalendarEventPayload
    message: str | None = None


class CalendarStatsData(BaseModel):
    activeTeamMembers: int = 0
    operationsToday: int = 0
    completedToday: int = 0
    upcomingDeliveries: int = 0
    pendingPermits: int = 0
    scheduleConflicts: int = 0


class CalendarStatsResponse(BaseModel):
    success: bool = True
    data: CalendarStatsData


class CalendarWeatherData(BaseModel):
    tempF: int = 72
    windSpeedMph: int = 8
    gustMph: int = 12
    condition: str = "Clear Skies"
    safetyStatus: str = "safe"
    safetyLabel: str = "Safe for Rooftop Work"
    city: str = "Oceanside / North County"


class CalendarWeatherResponse(BaseModel):
    success: bool = True
    data: CalendarWeatherData
