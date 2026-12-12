from typing import Any

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import require_permission
from app.services.estimator_admin_service import (
    SERVICE_SLUG_MAP,
    apply_estimator_admin_update,
    fetch_estimator_admin_config,
)

router = APIRouter()

__all__ = ["router", "SERVICE_SLUG_MAP"]


@router.get("/estimator")
async def get_admin_estimator_config(
    user: dict[str, Any] = Depends(require_permission("estimator_settings.view")),
    db: AsyncSession = Depends(get_db),
):
    return await fetch_estimator_admin_config(db)


@router.post("/estimator")
async def update_admin_estimator_config(
    request: Request,
    user: dict[str, Any] = Depends(require_permission("estimator_settings.edit")),
    db: AsyncSession = Depends(get_db),
):
    body = await request.json()
    return await apply_estimator_admin_update(db, body, user)
