"""Verify local PostgreSQL draft round trips, rolling back every estimate write."""

import asyncio
import json
from decimal import Decimal

from sqlalchemy import text

from app.core.database import async_session_factory, engine
from app.schemas.reference_estimates import ReferenceEstimate
from app.services.estimate_template_registry import get_all_templates
from app.services.reference_estimate_defaults import get_reference_defaults
from app.services.reference_estimate_drafts import (
    create_reference_draft,
    read_reference_draft,
    save_reference_draft,
)


async def verify_draft(db, template, user_id):
    data = get_reference_defaults(template["id"])
    data["client"]["name"] = "Local template verification"
    data["services"][0]["price"] = "1200.25"
    data["selectedServiceIds"] = [data["services"][0]["id"]]
    proposal = ReferenceEstimate.model_validate(data)
    created = await create_reference_draft(db, proposal, user_id)
    data["client"]["name"] = "Updated local verification"
    proposal = ReferenceEstimate.model_validate(data)
    saved = await save_reference_draft(db, created["id"], created["version"], proposal)
    if not saved or saved["version"] != created["version"] + 1:
        raise RuntimeError("Draft did not advance exactly one revision")
    stale = await save_reference_draft(db, created["id"], created["version"], proposal)
    if stale is not None:
        raise RuntimeError("A stale save overwrote a newer draft")
    restored = await read_reference_draft(db, created["id"])
    stored = restored["proposal_data"]
    if isinstance(stored, str):
        stored = json.loads(stored)
    if stored["client"]["name"] != data["client"]["name"]:
        raise RuntimeError("Customer changes were lost")
    if restored["total"] != Decimal("1200.25") or restored["pdf_url"] is not None:
        raise RuntimeError("Draft total or stale-PDF invalidation is incorrect")
    return {"template": template["id"], "createSaveRestore": True, "staleSaveRejected": True}


async def main():
    if engine.url.host not in {"postgres", "localhost", "127.0.0.1"}:
        raise RuntimeError("This check only runs against local development PostgreSQL")
    results = []
    async with async_session_factory() as db:
        try:
            user_id = (
                await db.execute(
                    text("SELECT id FROM users WHERE email = 'e2e_owner@riseuprac.local'")
                )
            ).scalar_one()
            for template in get_all_templates()[1:]:
                results.append(await verify_draft(db, template, user_id))
        finally:
            await db.rollback()
    await engine.dispose()
    print(json.dumps({"drafts": results, "estimateWritesRolledBack": True}))


if __name__ == "__main__":
    asyncio.run(main())
