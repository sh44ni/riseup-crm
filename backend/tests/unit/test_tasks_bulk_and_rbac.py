from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest
from fastapi import FastAPI
from pydantic import ValidationError

from app.api.admin import calendar as calendar_api
from app.api.admin import user_tasks as user_tasks_api
from app.core.database import get_db
from app.core.permissions import (
    AuthUser,
    check_resource_access,
    get_permission_scope,
    has_permission,
    require_auth_user,
)
from app.schemas.customization import (
    SLOT_VIEW_MODES,
    ViewModesConfig,
    slot_type,
    validate_slot_config,
)


def _make_user(
    *,
    user_id: int = 10,
    role: str = "sales_rep",
    permissions: dict[str, str] | None = None,
    is_protected_owner: bool = False,
) -> AuthUser:
    return AuthUser(
        id=user_id,
        name="Test User",
        email="test@example.com",
        role=role,
        status="active",
        permissions=permissions or {},
        is_protected_owner=is_protected_owner,
    )


def _make_app(user: AuthUser, db: AsyncMock) -> FastAPI:
    app = FastAPI()
    app.include_router(calendar_api.router, prefix="/api/admin")
    app.include_router(user_tasks_api.router, prefix="/api/admin")
    app.dependency_overrides[require_auth_user()] = lambda: user
    app.dependency_overrides[get_db] = lambda: db
    return app


def test_view_modes_schema_validation_valid_and_normalized() -> None:
    assert SLOT_VIEW_MODES == "view_modes"
    assert slot_type(SLOT_VIEW_MODES) == "view_modes"

    payload = {
        "modes": {
            "  Leads  ": "  KANBAN ",
            "tasks:team": "Cards",
            "jobs_2": "table",
            "calendar-main": "timeline",
            "pipeline": "list",
            "schedule": "calendar",
        }
    }
    validated = validate_slot_config(SLOT_VIEW_MODES, payload)
    assert validated == {
        "modes": {
            "leads": "kanban",
            "tasks:team": "cards",
            "jobs_2": "table",
            "calendar-main": "timeline",
            "pipeline": "list",
            "schedule": "calendar",
        }
    }


@pytest.mark.parametrize(
    "bad_modes",
    [
        {"-starts-with-dash": "table"},
        {"has space": "table"},
        {"": "table"},
        {"a" * 49: "table"},
        {"leads": "grid"},
        {"leads": ""},
    ],
)
def test_view_modes_schema_rejects_invalid_keys_and_modes(bad_modes: dict[str, str]) -> None:
    with pytest.raises(ValidationError):
        ViewModesConfig(modes=bad_modes)


def test_view_modes_schema_enforces_max_entries_and_strict_fields() -> None:
    too_many = {f"mod_{i}": "table" for i in range(33)}
    with pytest.raises(ValidationError):
        ViewModesConfig(modes=too_many)

    with pytest.raises(ValidationError):
        ViewModesConfig(modes={"leads": "table"}, extra_field=True)  # type: ignore[call-arg]


def test_tasks_delete_rbac_scopes_and_no_calendar_fallback() -> None:
    calendar_only = _make_user(
        permissions={"calendar.view": "all", "calendar.create_event": "all"}
    )
    assert has_permission(calendar_only, "tasks.delete") is False
    assert get_permission_scope(calendar_only, "tasks.delete") is None
    assert (
        check_resource_access(calendar_only, "tasks.delete", creator_id=10, assigned_id=10)
        is False
    )

    explicit_none = _make_user(permissions={"tasks.delete": "none", "calendar.create_event": "all"})
    assert has_permission(explicit_none, "tasks.delete") is False
    assert get_permission_scope(explicit_none, "tasks.delete") == "none"
    assert (
        check_resource_access(explicit_none, "tasks.delete", creator_id=10, assigned_id=10)
        is False
    )

    explicit_edit_none = _make_user(
        permissions={"tasks.edit": "none", "calendar.create_event": "all"}
    )
    assert has_permission(explicit_edit_none, "tasks.edit") is False
    assert get_permission_scope(explicit_edit_none, "tasks.edit") == "none"

    own_user = _make_user(user_id=10, permissions={"tasks.delete": "own"})
    assert has_permission(own_user, "tasks.delete") is True
    assert has_permission(own_user, "tasks:delete") is True
    assert has_permission(own_user, "tasks.delete", required_scope="all") is False
    assert get_permission_scope(own_user, "tasks.delete") == "own"
    assert check_resource_access(own_user, "tasks.delete", creator_id=10, assigned_id=99) is True
    assert check_resource_access(own_user, "tasks.delete", creator_id=99, assigned_id=10) is False

    assigned_user = _make_user(user_id=10, permissions={"tasks.delete": "assigned"})
    assert get_permission_scope(assigned_user, "tasks.delete") == "assigned"
    assert (
        check_resource_access(assigned_user, "tasks.delete", creator_id=99, assigned_id=10) is True
    )
    assert (
        check_resource_access(assigned_user, "tasks.delete", creator_id=99, assigned_id=99)
        is False
    )

    all_user = _make_user(user_id=10, permissions={"tasks.delete": "all"})
    assert get_permission_scope(all_user, "tasks.delete") == "all"
    assert check_resource_access(all_user, "tasks.delete", creator_id=99, assigned_id=99) is True

    owner_user = _make_user(user_id=1, role="owner", permissions={})
    assert has_permission(owner_user, "tasks.delete") is True
    assert get_permission_scope(owner_user, "tasks.delete") == "all"
    assert check_resource_access(owner_user, "tasks.delete", creator_id=99, assigned_id=99) is True


@pytest.mark.asyncio
async def test_delete_single_task_enforces_rbac_and_prefixed_entities() -> None:
    calendar_only = _make_user(
        user_id=10, permissions={"calendar.view": "all", "calendar.create_event": "all"}
    )
    db = AsyncMock()
    app = _make_app(calendar_only, db)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        res_task = await client.delete("/api/admin/tasks?id=task-5")

    assert res_task.status_code == 403
    db.commit.assert_not_awaited()

    leads_view_only = _make_user(user_id=10, permissions={"leads.view": "all"})
    app_leads_view = _make_app(leads_view_only, db)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app_leads_view), base_url="http://test"
    ) as client:
        res_prefixed = await client.delete("/api/admin/tasks?id=lead-visit-5")

    assert res_prefixed.status_code == 403
    db.commit.assert_not_awaited()

    field_user = _make_user(user_id=10, permissions={"field.view_calendar": "all"})
    db_field = AsyncMock()
    app_field = _make_app(field_user, db_field)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app_field), base_url="http://test"
    ) as client:
        res_prefixed_ok = await client.delete("/api/admin/tasks?id=lead-visit-5")

    assert res_prefixed_ok.status_code == 200
    assert db_field.commit.await_count == 1

    own_user = _make_user(user_id=10, permissions={"tasks.delete": "own"})
    db_own = AsyncMock()
    not_creator_result = MagicMock()
    not_creator_result.first.return_value = SimpleNamespace(
        created_by_user_id=99, assigned_to_user_id=10
    )
    creator_result = MagicMock()
    creator_result.first.return_value = SimpleNamespace(
        created_by_user_id=10, assigned_to_user_id=99
    )
    db_own.execute = AsyncMock(side_effect=[not_creator_result, creator_result, MagicMock()])
    app_own = _make_app(own_user, db_own)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app_own), base_url="http://test"
    ) as client:
        denied = await client.delete("/api/admin/tasks?id=task-5")
        allowed = await client.delete("/api/admin/tasks?id=5")

    assert denied.status_code == 403
    assert allowed.status_code == 200
    assert allowed.json() == {"ok": True, "success": True}
    assert db_own.commit.await_count == 1


@pytest.mark.asyncio
async def test_bulk_delete_tasks_atomic_rollback_and_scoped_success() -> None:
    own_user = _make_user(user_id=10, permissions={"tasks.delete": "own"})

    # 1. Mixed ownership -> 403 and zero deletes/commits
    db_mixed = AsyncMock()
    mixed_res = MagicMock()
    mixed_res.all.return_value = [
        SimpleNamespace(id=1, created_by_user_id=10, assigned_to_user_id=10),
        SimpleNamespace(id=2, created_by_user_id=99, assigned_to_user_id=10),
    ]
    db_mixed.execute = AsyncMock(return_value=mixed_res)
    app_mixed = _make_app(own_user, db_mixed)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app_mixed), base_url="http://test"
    ) as client:
        res = await client.post("/api/admin/tasks/bulk-delete", json={"ids": [1, "task-2", 1]})

    assert res.status_code == 403
    assert db_mixed.execute.await_count == 1
    db_mixed.commit.assert_not_awaited()

    # 2. Prefixed synthetic ID rejected with 400
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app_mixed), base_url="http://test"
    ) as client:
        bad_id_res = await client.post(
            "/api/admin/tasks/bulk-delete", json={"ids": ["lead-visit-4"]}
        )
    assert bad_id_res.status_code == 400

    # 3. Valid deduplicated multi-delete
    db_ok = AsyncMock()
    ok_res = MagicMock()
    ok_res.all.return_value = [
        SimpleNamespace(id=1, created_by_user_id=10, assigned_to_user_id=None),
        SimpleNamespace(id=3, created_by_user_id=10, assigned_to_user_id=5),
    ]
    db_ok.execute = AsyncMock(side_effect=[ok_res, MagicMock()])
    app_ok = _make_app(own_user, db_ok)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app_ok), base_url="http://test"
    ) as client:
        success_res = await client.post(
            "/api/admin/tasks/bulk-delete", json={"ids": ["task-1", 1, "3"]}
        )

    assert success_res.status_code == 200
    assert success_res.json() == {
        "ok": True,
        "success": True,
        "deletedIds": ["1", "3"],
        "deletedCount": 2,
    }
    select_params = db_ok.execute.await_args_list[0].args[1]
    delete_params = db_ok.execute.await_args_list[1].args[1]
    assert select_params == {"ids": [1, 3]}
    assert delete_params == {"found_ids": [1, 3]}
    assert db_ok.commit.await_count == 1


@pytest.mark.asyncio
async def test_personal_sticky_delete_and_bulk_delete_rbac_and_isolation() -> None:
    no_delete_user = _make_user(
        user_id=7, permissions={"calendar.view": "all", "calendar.create_event": "all"}
    )
    db_denied = AsyncMock()
    app_denied = _make_app(no_delete_user, db_denied)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app_denied), base_url="http://test"
    ) as client:
        single_denied = await client.delete("/api/admin/users/me/tasks/note-1")
        bulk_denied = await client.post(
            "/api/admin/users/me/tasks/bulk-delete", json={"ids": ["note-1"]}
        )

    assert single_denied.status_code == 403
    assert bulk_denied.status_code == 403
    db_denied.execute.assert_not_awaited()

    allowed_user = _make_user(user_id=7, permissions={"tasks.delete": "own"})
    db_ok = AsyncMock()
    found_scalars = MagicMock()
    found_scalars.all.return_value = ["note-1"]
    select_result = MagicMock()
    select_result.scalars.return_value = found_scalars

    single_task = SimpleNamespace(id="note-1", user_id=7)
    single_select = MagicMock()
    single_select.scalar_one_or_none.return_value = single_task

    db_ok.execute = AsyncMock(side_effect=[select_result, MagicMock(), single_select])
    app_ok = _make_app(allowed_user, db_ok)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app_ok), base_url="http://test"
    ) as client:
        empty_bad = await client.post(
            "/api/admin/users/me/tasks/bulk-delete", json={"ids": ["  ", ""]}
        )
        bulk_ok = await client.post(
            "/api/admin/users/me/tasks/bulk-delete",
            json={"ids": ["note-1", " note-1 ", "other-users-note"]},
        )
        single_ok = await client.delete("/api/admin/users/me/tasks/note-1")

    assert empty_bad.status_code == 400
    assert bulk_ok.status_code == 200
    assert bulk_ok.json() == {
        "success": True,
        "data": {"deletedIds": ["note-1"], "deletedCount": 1},
        "message": "Sticky notes deleted",
    }
    assert single_ok.status_code == 200
    assert single_ok.json()["data"] == {"id": "note-1"}
    db_ok.delete.assert_awaited_once_with(single_task)
    assert db_ok.commit.await_count == 2
