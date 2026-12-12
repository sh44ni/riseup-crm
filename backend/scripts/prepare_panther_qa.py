"""Prepare an explicitly isolated local database for browser verification."""

import asyncio
import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, text

from app.core.config import settings
from app.core.database import async_session_factory, engine
from app.models.api_key import ApiKey


async def main():
    if "127.0.0.1:5432/riseup_panther_test_" not in settings.DATABASE_URL:
        raise RuntimeError("This helper only operates on the isolated local Panther QA database")
    async with async_session_factory() as db:
        key = "panther-browser-qa-only"
        digest = hashlib.sha256(key.encode()).hexdigest()
        if not await db.scalar(select(ApiKey.id).where(ApiKey.key_hash == digest)):
            db.add(ApiKey(name="Local Panther browser QA", key_hash=digest, key_prefix="qa",
                          last_four="only", environment="test", scopes=["*"],
                          rate_limit_per_minute=1000, allowed_origins=[], is_active=True))
        session = secrets.token_hex(32)
        await db.execute(text("""
            INSERT INTO admin_sessions (token, user_id, expires_at, created_at)
            VALUES (:token, 1, :expires, NOW())
        """), {"token": session, "expires": datetime.now(UTC) + timedelta(hours=4)})
        await db.commit()
        # A task-owned local file; credentials never go into screenshots or reports.
        from pathlib import Path
        destination = Path(__file__).resolve().parents[2] / "tmp" / "panther-qa-session.txt"
        destination.parent.mkdir(exist_ok=True)
        destination.write_text(session, encoding="utf-8")
    await engine.dispose()
    from PIL import Image
    fixture = Path(__file__).resolve().parents[2] / "qa" / "panther" / "roof-fixture.jpg"
    fixture.parent.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", (160, 100), (115, 115, 115)).save(fixture, format="JPEG")
    print("Isolated browser QA credentials prepared")


if __name__ == "__main__":
    asyncio.run(main())
