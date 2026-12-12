from datetime import datetime
from typing import Any

from pydantic import BaseModel


class ActivityActor(BaseModel):
    user_id: int | None = None
    name: str | None = None
    email: str | None = None
    role: str | None = None
    type: str = "system"
    ip_address: str | None = None


class ActivityRecord(BaseModel):
    type: str
    id: str | None = None
    label: str | None = None
    client_id: int | None = None
    deleted: bool = False


class ActivityEntry(BaseModel):
    id: int
    occurred_at: datetime
    source: str
    action: str
    actor: ActivityActor
    record: ActivityRecord
    changed_fields: list[str] = []
    categories: list[str] = []
    changes: dict[str, Any] | None = None


class ActivityDetail(ActivityEntry):
    old_values: dict[str, Any] | None = None
    new_values: dict[str, Any] | None = None


class ActivityPage(BaseModel):
    success: bool = True
    items: list[ActivityEntry]
    next_cursor: str | None = None


class ActivityDetailResponse(BaseModel):
    success: bool = True
    data: ActivityDetail


class ActivityEmployee(BaseModel):
    user_id: int
    name: str | None = None
    email: str | None = None


class ActivityFilterOptions(BaseModel):
    success: bool = True
    employees: list[ActivityEmployee]
    record_types: list[str]
    categories: list[str]
    actions: list[str]


class ActivityDay(BaseModel):
    date: str
    events: int = 0
    creates: int = 0
    updates: int = 0
    deletes: int = 0
    security: int = 0


class ActivitySummary(BaseModel):
    success: bool = True
    window_days: int
    events: int
    previous_events: int
    creates: int
    updates: int
    deletes: int
    security: int
    active_employees: int
    daily: list[ActivityDay]
