from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import FastAPI

from app.api.admin import estimate_templates as api
from app.core.database import get_db
from app.services.reference_estimate_defaults import get_reference_defaults


@pytest.fixture
def application():
    application = FastAPI()
    application.include_router(api.router, prefix="/api/admin")
    application.dependency_overrides[api.VIEW_PERMISSION] = lambda: {"id": 7}
    application.dependency_overrides[api.CREATE_PERMISSION] = lambda: {"id": 7}
    application.dependency_overrides[get_db] = lambda: AsyncMock()
    return application


@pytest.mark.asyncio
async def test_catalog_alias_and_defaults_have_real_page_metadata(application):
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://test"
    ) as client:
        catalog = await client.get("/api/admin/estimates/templates")
        assert catalog.status_code == 200
        assert [t["pageCount"] for t in catalog.json()["templates"]] == [2, 3, 4, 5, 4]
        defaults = await client.get(
            "/api/admin/estimate-templates/concrete-tile-leak-repair/defaults"
        )
        assert defaults.status_code == 200
        assert defaults.json()["template"]["pages"][0]["widthPt"] == 827.25


@pytest.mark.asyncio
async def test_preview_validates_template_and_page_and_preserves_appendix(application):
    data = get_reference_defaults("solar-tile-repair-maintenance")
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://test"
    ) as client:
        valid = await client.post(
            "/api/admin/estimate-templates/solar-tile-repair-maintenance/preview?page=5", json=data
        )
        assert valid.status_code == 200
        assert 'data-page="5"' in valid.text
        invalid = await client.post(
            "/api/admin/estimate-templates/solar-tile-repair-maintenance/preview?page=6", json=data
        )
        assert invalid.status_code == 422
        mismatch = await client.post(
            "/api/admin/estimate-templates/roof-conversion-exterior/preview", json=data
        )
        assert mismatch.status_code == 422


@pytest.mark.asyncio
async def test_autosave_conflict_is_reported_without_committing(application, monkeypatch):
    db = AsyncMock()
    application.dependency_overrides[get_db] = lambda: db
    monkeypatch.setattr(api, "read_reference_draft", AsyncMock(return_value={"id": 42}))
    monkeypatch.setattr(api, "_assert_estimate_access", AsyncMock())
    monkeypatch.setattr(api, "save_reference_draft", AsyncMock(return_value=None))
    payload = {"version": 3, "proposalData": get_reference_defaults("roof-conversion-exterior")}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://test"
    ) as client:
        result = await client.patch("/api/admin/estimate-template-drafts/42", json=payload)
    assert result.status_code == 409
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_create_and_save_preserve_selected_template_and_payload(application, monkeypatch):
    data = get_reference_defaults("gutters-fascia-maintenance")
    data["client"]["name"] = "New homeowner"
    create = AsyncMock(
        return_value={
            "id": 42,
            "version": 1,
            "template_key": "gutters_fascia_maintenance",
            "proposal_data": data,
        }
    )
    monkeypatch.setattr(api, "create_reference_draft", create)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=application), base_url="http://test"
    ) as client:
        result = await client.post("/api/admin/estimate-template-drafts", json=data)
    assert result.status_code == 200
    assert result.json()["estimate"]["proposal_data"] == data
    assert create.await_args.args[1].client.name == "New homeowner"
