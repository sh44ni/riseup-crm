from typing import Any, Literal

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import (
    require_any_permission,
    require_auth_user,
    require_permission,
)
from app.services.attribution_service import (
    AttributionFunnelResponse,
    get_attribution_funnel,
)
from app.services.marketing_analytics_service import (
    fetch_call_tracking_data,
    fetch_heatmap_data,
    fetch_web_analytics,
)
from app.services.marketing_kpi_service import fetch_executive_stats_data
from app.services.marketing_reports_service import (
    create_review_request_data,
    delete_review_data,
    fetch_reports_funnel_data,
    fetch_reviews_data,
    fetch_spam_shield_data,
    update_review_data,
)


class CreateReviewRequestPayload(BaseModel):
    customerName: str = Field(..., min_length=1)
    leadId: int | None = None
    jobId: int | None = None
    customerCity: str | None = "San Diego"
    initialRating: int | None = 5
    serviceType: str | None = "Roof Replacement"
    source: str | None = "sms_request"


class UpdateReviewPayload(BaseModel):
    id: int
    status: str | None = None
    feedback: str | None = None


router = APIRouter()


@router.get("/analytics", response_model=dict[str, Any])
async def get_analytics(
    request: Request,
    from_date: str | None = Query(None, alias="from"),
    to_date: str | None = Query(None, alias="to"),
    days: int | None = Query(None, ge=1, le=1100),
    hours: int | None = Query(None, ge=1, le=168),
    timeframe: str | None = Query(None),
    user: dict[str, Any] = Depends(require_any_permission(["analytics:view", "reports:view", "reports.view"])),
    db: AsyncSession = Depends(get_db),
):
    return await fetch_web_analytics(db, from_date, to_date, days, hours, timeframe)


@router.get("/heatmap", response_model=dict[str, Any])
async def get_heatmap(
    page: str = Query("/", alias="page"),
    days: int = Query(30, ge=1, le=365),
    user: dict[str, Any] = Depends(require_any_permission(["analytics:view", "reports:view", "reports.view"])),
    db: AsyncSession = Depends(get_db),
):
    return await fetch_heatmap_data(db, page, days)


@router.get("/calls", response_model=dict[str, Any])
async def get_calls(
    days: int = Query(30, ge=1, le=365),
    user: dict[str, Any] = Depends(require_any_permission(["analytics:view", "reports:view", "reports.view"])),
    db: AsyncSession = Depends(get_db),
):
    return await fetch_call_tracking_data(db, days)


@router.get("/stats", response_model=dict[str, Any])
async def get_stats(
    user: dict[str, Any] = Depends(require_auth_user()),
    db: AsyncSession = Depends(get_db),
):
    return await fetch_executive_stats_data(user, db)


@router.get("/reports", response_model=dict[str, Any])
async def get_reports(
    user: dict[str, Any] = Depends(require_any_permission(["analytics:view", "finances:view_profit_ledger"])),
    db: AsyncSession = Depends(get_db),
):
    return await fetch_reports_funnel_data(user, db)


@router.get("/reviews", response_model=dict[str, Any])
async def get_reviews(
    status: str | None = None,
    rating: str | None = None,
    search: str | None = None,
    user: dict[str, Any] = Depends(require_permission("reviews:manage")),
    db: AsyncSession = Depends(get_db),
):
    return await fetch_reviews_data(db, status, rating, search)


@router.post("/reviews", response_model=dict[str, Any])
async def create_review_request(
    payload: CreateReviewRequestPayload,
    user: dict[str, Any] = Depends(require_permission("reviews:manage")),
    db: AsyncSession = Depends(get_db),
):
    return await create_review_request_data(payload.model_dump(exclude_unset=True), db)


@router.patch("/reviews", response_model=dict[str, Any])
async def update_review(
    payload: UpdateReviewPayload,
    user: dict[str, Any] = Depends(require_permission("reviews:manage")),
    db: AsyncSession = Depends(get_db),
):
    return await update_review_data(payload.model_dump(exclude_unset=True), db)


@router.delete("/reviews", response_model=dict[str, Any])
async def delete_review(
    id: int = Query(...),
    user: dict[str, Any] = Depends(require_permission("reviews:manage")),
    db: AsyncSession = Depends(get_db),
):
    return await delete_review_data(id, db)


@router.get("/spam-shield", response_model=dict[str, Any])
async def get_spam_shield(
    request: Request,
    from_date: str | None = Query(None, alias="from"),
    to_date: str | None = Query(None, alias="to"),
    days: int | None = Query(None, ge=1, le=1100),
    hours: int | None = Query(None, ge=1, le=168),
    timeframe: str | None = Query(None),
    user: dict[str, Any] = Depends(require_any_permission(["analytics:view", "reports:view", "reports.view"])),
    db: AsyncSession = Depends(get_db),
):
    return await fetch_spam_shield_data(db, from_date, to_date, days, hours, timeframe)


@router.get("/attribution-funnel", response_model=AttributionFunnelResponse)
async def get_marketing_attribution_funnel(
    days: int = Query(30, ge=1, le=365),
    touch: Literal["last", "first"] = Query("last"),
    user: dict[str, Any] = Depends(
        require_any_permission(["analytics:view", "reports:view", "reports.view"])
    ),
    db: AsyncSession = Depends(get_db),
):
    return await get_attribution_funnel(db, days=days, touch=touch)
