"""Actual local PostgreSQL and HTTP boundaries; synthetic staff sessions, no CRM app bootstrap."""

import importlib.util
from contextlib import asynccontextmanager
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID, uuid4

import httpx
import pytest
import pytest_asyncio
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi import FastAPI
from sqlalchemy import text

from app.api.admin.proposal_studio import router
from app.api.admin.proposal_studio_ai import router as ai_router
from app.api.admin.proposal_studio_brief import router as brief_router
from app.api.admin.proposal_studio_catalog import router as catalog_router
from app.api.admin.proposal_studio_exports import router as exports_router
from app.api.admin.proposal_studio_media import router as media_router
from app.api.admin.proposal_studio_sharing import router as sharing_router
from app.api.admin.proposal_studio_delivery import router as delivery_router
from app.api.public.proposal import router as portal_router
from app.api.public.proposal_studio import router as public_router
from app.api.admin.proposal_studio_support import (
    proposal_artifact_store,
    proposal_sessions,
    proposal_store,
)
from app.core.config import settings
from app.core.csrf import generate_csrf_token
from app.core.database import get_db
from app.core.permissions import AuthUser
from app.middlewares import auth
from app.services.proposal_media_store import LocalProposalBlobStore
from tests.proposal_foundation.test_composition import composition_document
from tests.proposal_foundation.test_media import image_bytes
from tests.proposal_foundation.crm_business_fixture import business_tables

PREFIX = "/api/admin/proposal-studio"


def staff(identifier=1, scope="own", *, company=True):
    permissions = {
        name: scope for name in ("estimates.view", "estimates.create", "estimates.send", "leads.view", "clients.view")
    }
    if company:
        permissions["settings.edit"] = "all"
    return AuthUser(
        id=identifier,
        name="Synthetic staff",
        email="qa@example.invalid",
        role="staff",
        permissions=permissions,
    )


@pytest_asyncio.fixture
async def crm_db(ai_db):
    for table in ("clients", "leads"):
        for name in ("full_name", "phone", "email", "address", "city", "zip"):
            await ai_db.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} TEXT DEFAULT ''"))
        await ai_db.execute(text(f"ALTER TABLE {table} ADD COLUMN assigned_to_user_id BIGINT"))
    await ai_db.execute(text("ALTER TABLE clients ADD COLUMN acquired_by_user_id BIGINT"))
    await ai_db.execute(text("ALTER TABLE leads ADD COLUMN created_by_user_id BIGINT"))
    await ai_db.execute(
        text(
            "UPDATE clients SET acquired_by_user_id=id/10, assigned_to_user_id=id/10, "
            "full_name='CRM customer', email='crm@example.invalid'"
        )
    )
    await ai_db.execute(
        text(
            "UPDATE leads SET created_by_user_id=1, assigned_to_user_id=2, "
            "full_name='CRM lead', address='Confirmed property'"
        )
    )
    for name, definition in {
        "estimate_number": "TEXT",
        "template_key": "TEXT DEFAULT 'multi_option_proposal'",
        "status": "TEXT NOT NULL DEFAULT 'draft'",
        "customer_name": "TEXT NOT NULL DEFAULT ''",
        "customer_phone": "TEXT",
        "customer_email": "TEXT",
        "customer_address": "TEXT",
        "customer_city": "TEXT",
        "customer_zip": "TEXT",
        "client_id": "BIGINT",
        "lead_id": "BIGINT",
        "created_by": "BIGINT",
        "service_type": "TEXT NOT NULL DEFAULT ''",
        "roof_squares": "NUMERIC(6,2) NOT NULL DEFAULT 0",
        "roof_pitch": "TEXT NOT NULL DEFAULT '4:12'",
        "stories": "INT NOT NULL DEFAULT 1",
        "tearoff_layers": "INT NOT NULL DEFAULT 1",
        "material_type": "TEXT NOT NULL DEFAULT ''",
        "material_cost": "NUMERIC(10,2) NOT NULL DEFAULT 0",
        "labor_cost": "NUMERIC(10,2) NOT NULL DEFAULT 0",
        "subtotal": "NUMERIC(10,2) NOT NULL DEFAULT 0",
        "margin_pct": "NUMERIC(5,2) NOT NULL DEFAULT 30",
        "total": "NUMERIC(10,2) NOT NULL DEFAULT 0",
        "financing_months": "INT NOT NULL DEFAULT 60",
        "version": "INT NOT NULL DEFAULT 1",
        "pdf_url": "TEXT",
        "updated_at": "TIMESTAMPTZ DEFAULT NOW()",
    }.items():
        await ai_db.execute(text(f"ALTER TABLE estimates ADD COLUMN {name} {definition}"))
    await ai_db.execute(text("UPDATE estimates SET estimate_number='EST-2026-0042'"))
    await ai_db.execute(text("CREATE SEQUENCE qa_estimate_ids START 100"))
    await ai_db.execute(
        text("ALTER TABLE estimates ALTER COLUMN id SET DEFAULT nextval('qa_estimate_ids')")
    )
    await business_tables(ai_db)
    connection = await ai_db.connection()
    for filename in (
        "0011_proposal_crm_links.py",
        "0012_proposal_artifacts.py",
        "0013_proposal_contact_sync.py",
        "0014_proposal_publication.py",
    ):
        module = migration_file(filename)

        def migrate(sync_connection):
            with Operations.context(MigrationContext.configure(sync_connection)):
                module.upgrade()

        await connection.run_sync(migrate)
    yield ai_db


@pytest_asyncio.fixture
async def studio_api(crm_db, monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "PROPOSAL_STUDIO_ENABLED", True)
    state = SimpleNamespace(user=staff(), token="a" * 64)

    async def principal(token, _db):
        return state.user if token == state.token else None

    monkeypatch.setattr(auth, "resolve_auth_user", principal)
    from app.services import proposal_crm_access
    state.actual_actor_refresh = proposal_crm_access.refresh_proposal_actor
    async def current_actor(_db, _user):
        return state.user
    monkeypatch.setattr(proposal_crm_access, "refresh_proposal_actor", current_actor)

    async def session():
        yield crm_db

    app = FastAPI()
    for routes in (router, brief_router, media_router, ai_router, exports_router, catalog_router, sharing_router, delivery_router):
        app.include_router(routes, prefix="/api/admin")
    app.include_router(portal_router)
    app.include_router(public_router)

    @asynccontextmanager
    async def sessions():
        yield crm_db

    app.dependency_overrides[proposal_sessions] = lambda: sessions
    app.dependency_overrides[proposal_artifact_store] = lambda: LocalProposalBlobStore(
        tmp_path / "artifacts", max_blob_bytes=128 * 1024 * 1024
    )
    app.dependency_overrides[get_db] = session
    app.dependency_overrides[proposal_store] = lambda: LocalProposalBlobStore(tmp_path)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://127.0.0.1",
        cookies={settings.COOKIE_NAME: state.token},
        headers={"X-CSRF-Token": generate_csrf_token(state.token)},
    ) as client:
        yield client, state, crm_db


async def create(client, **values):
    response = await client.post(PREFIX, json={"token": str(uuid4()), **values})
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.asyncio
async def test_http_auth_csrf_unknown_values_and_creation_rollback(studio_api, monkeypatch):
    client, state, db = studio_api
    client.cookies.clear()
    assert (await client.get(PREFIX + "/features")).status_code == 401
    client.cookies.set(settings.COOKIE_NAME, state.token)
    header = client.headers.pop("X-CSRF-Token")
    assert (await client.post(PREFIX, json={"token": str(uuid4())})).status_code == 403
    client.headers["X-CSRF-Token"] = header
    token = str(uuid4())
    first = await client.post(PREFIX, json={"token": token})
    assert first.status_code == 200, first.text
    document = first.json()["document"]
    blocked_pdf = await client.get(PREFIX + "/" + document["id"] + "/pdf?revision=1")
    assert blocked_pdf.status_code == 422
    assert await db.scalar(text("SELECT count(*) FROM proposal_artifacts")) == 0
    again = await client.post(PREFIX, json={"token": token})
    assert again.json()["document"]["id"] == document["id"]
    row = (
        (await db.execute(text("SELECT * FROM estimates WHERE template_key='proposal_studio'")))
        .mappings()
        .one()
    )
    assert row["total"] is None
    assert row["roof_squares"] is None
    assert row["material_cost"] is None
    assert (
        await db.scalar(text("SELECT proposal_data->>'legacy' FROM estimates WHERE id=42"))
        == "true"
    )
    assert (
        await client.post(PREFIX, json={"token": token, "customer": {"name": "Different"}})
    ).status_code == 409
    monkeypatch.setattr(settings, "PROPOSAL_STUDIO_ENABLED", False)
    assert (await client.post(PREFIX, json={"token": str(uuid4())})).status_code == 409
    assert (await client.get(PREFIX + "/" + document["id"])).status_code == 200


@pytest.mark.asyncio
async def test_linked_identity_and_scope_cannot_be_forged_or_silently_reassigned(studio_api):
    client, state, _db = studio_api
    assert (
        await client.post(PREFIX, json={"token": str(uuid4()), "customer": {"clientId": 20}})
    ).status_code == 404
    assert (
        await client.post(
            PREFIX, json={"token": str(uuid4()), "customer": {"clientId": 20, "leadId": 100}}
        )
    ).status_code == 422
    value = await create(
        client, customer={"leadId": 100, "name": "Forged"}, property={"address": "Forged"}
    )
    document = value["document"]
    assert document["customer"]["name"] == "CRM lead"
    assert document["property"]["address"] == "Confirmed property"
    path = PREFIX + "/" + document["id"]
    state.user = staff(2)
    assert (await client.get(path)).status_code == 404
    state.user = staff(2, "assigned", company=False)
    assert (await client.get(path)).status_code == 200
    document["customer"]["email"] = "forged@example.invalid"
    response = await client.put(path, json={"document": document, "expectedRevision": 1})
    assert response.status_code == 422
    document["customer"]["email"] = ""
    document["company"]["approved"] = True
    assert (
        await client.put(path, json={"document": document, "expectedRevision": 1})
    ).status_code == 403


@pytest.mark.asyncio
async def test_durable_media_retry_after_removal_does_not_reattach_or_cross_document(studio_api):
    client, _state, _db = studio_api
    first = await create(client)
    path = PREFIX + "/" + first["document"]["id"]
    token = str(uuid4())
    fields = {"token": token, "purpose": "map", "origin": "property", "expectedRevision": "1"}
    files = {"file": ("map.png", image_bytes(), "image/png")}
    uploaded = await client.post(path + "/media", data=fields, files=files)
    assert uploaded.status_code == 200, uploaded.text
    saved = uploaded.json()["document"]
    asset, placement = saved["assets"][0], saved["placements"][0]
    removed = await client.post(
        path + "/commands",
        json={
            "expectedRevision": 2,
            "command": {"action": "remove_image", "placementId": placement["id"]},
        },
    )
    assert removed.status_code == 200, removed.text
    retried = await client.post(path + "/media", data=fields, files=files)
    assert retried.status_code == 200, retried.text
    assert retried.json()["document"]["placements"] == []
    assert retried.json()["document"]["revision"] == 3
    different = await client.post(
        path + "/media", data={**fields, "replacePlacementId": "other"}, files=files
    )
    assert different.status_code == 409
    second = await create(client)
    response = await client.get(PREFIX + "/" + second["document"]["id"] + "/images/" + asset["id"])
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_reviewed_exports_are_immutable_and_view_only_access_cannot_edit(
    studio_api, monkeypatch
):
    client, state, db = studio_api
    initial = await create(client)
    document = composition_document().model_copy(update={"id": UUID(initial["document"]["id"])})
    # Revalidate the UUID copied from the JSON transport before posting.
    data = document.model_dump(mode="json")
    path = PREFIX + "/" + data["id"]
    saved = await client.put(path, json={"document": data, "expectedRevision": 1})
    assert saved.status_code == 200, saved.text
    reviewed = saved.json()["document"]
    assert reviewed["revision"] == 2
    assert (
        await db.scalar(text("SELECT total FROM estimates WHERE template_key='proposal_studio'"))
        == 1200
    )
    assert (
        await client.put(path, json={"document": data, "expectedRevision": 1})
    ).status_code == 409
    first = await client.get(path + "/pdf?revision=2")
    assert first.status_code == 200, first.text
    assert first.content.startswith(b"%PDF")
    assert len(first.headers["etag"]) == 66
    from app.services import proposal_artifacts

    def cannot_render():
        message = "An exported revision must reuse its original artifacts"
        raise AssertionError(message)

    monkeypatch.setattr(proposal_artifacts, "renderer_profile", cannot_render)
    second = await client.get(path + "/pdf?revision=2")
    assert second.content == first.content
    state.user.permissions = {"estimates.view": "own"}
    opened = await client.get(path)
    assert opened.json()["permissions"]["canEdit"] is False
    preview = await client.post(
        path + "/preview", json={"document": reviewed, "pageId": reviewed["pages"][0]["id"]}
    )
    assert preview.status_code == 200, preview.text
    assert "data-page-id" in preview.json()
    reviewed["title"] = "Forbidden view-only edit"
    assert (
        await client.put(path, json={"document": reviewed, "expectedRevision": 2})
    ).status_code == 403
    assert (
        await client.post(
            path + "/preview", json={"document": reviewed, "pageId": reviewed["pages"][0]["id"]}
        )
    ).status_code == 403


def migration_file(filename):
    path = Path(__file__).resolve().parents[2] / "alembic/versions" / filename
    spec = importlib.util.spec_from_file_location("qa_" + filename.removesuffix(".py"), path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.mark.asyncio
@pytest.mark.parametrize("keep_edit", [False, True])
async def test_permission_revocation_during_render_prevents_commit(studio_api, monkeypatch, keep_edit):
    from app.api.admin import proposal_studio_support
    client, state, db = studio_api
    initial = await create(client)
    document = initial["document"]
    document["title"] = "Must not commit after revocation"
    if keep_edit:
        document["company"].update(name="Reviewed company", approved=True)
    async def revoke_while_rendering(value, _images):
        state.user.permissions = {"estimates.view": "own"}
        if keep_edit:
            state.user.permissions["estimates.create"] = "own"
        return value
    monkeypatch.setattr(proposal_studio_support, "fitted_document", revoke_while_rendering)
    response = await client.put(PREFIX + "/" + document["id"], json={"document": document, "expectedRevision": 1})
    assert response.status_code == 403
    assert await db.scalar(text("SELECT revision FROM proposal_documents")) == 1


@pytest.mark.asyncio
async def test_actor_refresh_uses_current_database_status_and_permissions(studio_api, monkeypatch):
    from app.services import proposal_crm_access
    from fastapi import HTTPException
    _client, state, db = studio_api
    for name, definition in {"name": "TEXT DEFAULT 'QA'", "email": "TEXT DEFAULT 'qa@example.invalid'",
                             "role": "TEXT DEFAULT 'staff'", "status": "TEXT DEFAULT 'active'"}.items():
        await db.execute(text(f"ALTER TABLE users ADD COLUMN {name} {definition}"))
    async def current_permissions(_db, _id):
        return {"estimates.view": "own"}, False
    monkeypatch.setattr(proposal_crm_access, "get_user_effective_permissions", current_permissions)
    fresh = await state.actual_actor_refresh(db, state.user)
    assert "estimates.create" not in fresh.permissions
    await db.execute(text("UPDATE users SET status='inactive' WHERE id=1"))
    with pytest.raises(HTTPException, match="Proposal editing access changed"):
        await state.actual_actor_refresh(db, state.user)
