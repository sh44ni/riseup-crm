from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

PriorityEnum = Literal["urgent", "high", "normal", "low"]
WorkCategoryEnum = str


class CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


class PersonalTaskBase(CamelModel):
    title: str = Field(..., min_length=1, max_length=255, description="Task content or reminder title")
    priority: PriorityEnum = Field("normal", description="Urgent, High, Normal, Low")
    work_category: str = Field("", max_length=50, description="Custom category label")
    due_date: str | None = Field("Today", max_length=50)
    sort_order: int | None = Field(0)
    notes: str | None = None


class PersonalTaskCreate(PersonalTaskBase):
    id: str | None = None


class PersonalTaskUpdate(CamelModel):
    title: str | None = Field(None, min_length=1, max_length=255)
    priority: PriorityEnum | None = None
    work_category: WorkCategoryEnum | None = None
    completed: bool | None = None
    due_date: str | None = None
    sort_order: int | None = None
    notes: str | None = None


class PersonalTaskResponse(PersonalTaskBase):
    id: str
    user_id: int
    completed: bool
    created_at: datetime
    updated_at: datetime


class PersonalTaskListResponse(CamelModel):
    success: bool = True
    data: list[PersonalTaskResponse]
    total: int
    completed_count: int
    message: str = "Personal tasks retrieved successfully"


class PersonalTaskSingleResponse(CamelModel):
    success: bool = True
    data: PersonalTaskResponse
    message: str = "Task operation completed successfully"
