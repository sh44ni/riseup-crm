"""Website service authentication; visitor capabilities are checked by recording services."""

from fastapi import Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.middlewares.auth import verify_client_key


async def require_website_key(request: Request, db: AsyncSession = Depends(get_db)) -> None:
    key = request.headers.get("x-api-key", "")
    if not key or not await verify_client_key(key, db, request):
        raise HTTPException(401, "Website service authentication required")
