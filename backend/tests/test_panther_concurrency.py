"""Independent PostgreSQL transactions serialize same-homeowner captures."""

import asyncio

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.services.panther_recording import lock_capture_identity
from tests.conftest import _get_test_database_url


@pytest.mark.asyncio
async def test_same_homeowner_capture_waits_for_transaction_commit():
    engine = create_async_engine(_get_test_database_url(), poolclass=NullPool)
    try:
        async with AsyncSession(engine) as first, AsyncSession(engine) as second:
            await lock_capture_identity(first, "(760) 622-8479")
            waiting = asyncio.create_task(lock_capture_identity(second, "+1 (760) 622-8479"))
            try:
                with pytest.raises(TimeoutError):
                    await asyncio.wait_for(asyncio.shield(waiting), timeout=0.15)
                await first.commit()
                await asyncio.wait_for(waiting, timeout=3)
                await second.rollback()
            finally:
                if not waiting.done():
                    waiting.cancel()
                    await asyncio.gather(waiting, return_exceptions=True)
    finally:
        await engine.dispose()
