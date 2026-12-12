"""PostgreSQL regressions, restricted to an isolated localhost hotfix database."""

import asyncio
import json
import os
from datetime import UTC, datetime
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
import pytest_asyncio
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool
from starlette.requests import Request

from app.api.admin.pipeline import _process_stage_update
from app.core.permissions import AuthUser, get_user_effective_permissions
from app.core.uow import UnitOfWork
from app.shared.numbering import PREFIX_MAP, next_document_number

TEST_URL = os.environ.get("HOTFIX_TEST_DATABASE_URL", "")
pytestmark = [
    pytest.mark.asyncio,
    pytest.mark.skipif(not TEST_URL, reason="Isolated PG database required"),
]


@pytest_asyncio.fixture
async def engine():
    url = make_url(TEST_URL)
    assert url.host in {"localhost", "127.0.0.1"}
    assert url.database.startswith("riseup_hotfix_")
    database = create_async_engine(TEST_URL, poolclass=NullPool)
    yield database
    await database.dispose()


@pytest_asyncio.fixture
async def numbering_session(engine):
    async with engine.connect() as connection, connection.begin():
        schema = "numbering_" + uuid4().hex
        await connection.execute(text(f"CREATE SCHEMA {schema}"))
        await connection.execute(text(f"SET LOCAL search_path TO {schema}"))
        await connection.execute(text("CREATE TABLE jobs (id bigint, job_number text UNIQUE)"))
        async with AsyncSession(
            bind=connection, join_transaction_mode="create_savepoint"
        ) as session:
            yield session
        await connection.rollback()


async def test_initialization_recovers_after_caller_rolls_back(numbering_session):
    first = await next_document_number(UnitOfWork(numbering_session), "job")
    await numbering_session.rollback()
    assert (
        await numbering_session.execute(text("SELECT to_regclass('job_number_seq')"))
    ).scalar() is None
    retried = await next_document_number(UnitOfWork(numbering_session), "job")
    assert retried == first
    assert (await numbering_session.execute(text("SELECT 1"))).scalar() == 1


async def test_new_sequence_seeds_above_imported_numbers_not_only_row_ids(numbering_session):
    year = datetime.now(UTC).year
    await numbering_session.execute(
        text("INSERT INTO jobs VALUES (1, :number)"), {"number": f"JOB-{year}-0410"}
    )
    number = await next_document_number(UnitOfWork(numbering_session), "job")
    assert number == f"JOB-{year}-0411"


async def test_existing_sequence_is_never_reset(numbering_session):
    await numbering_session.execute(text("CREATE SEQUENCE job_number_seq START WITH 900"))
    first = await next_document_number(UnitOfWork(numbering_session), "job")
    second = await next_document_number(UnitOfWork(numbering_session), "job")
    assert first.endswith("0900")
    assert second.endswith("0901")


@pytest.mark.parametrize("kind", list(PREFIX_MAP))
async def test_shared_numbering_supports_every_document_type(numbering_session, kind):
    prefix, _, table = PREFIX_MAP[kind]
    if kind != "job":
        await numbering_session.execute(
            text(f"CREATE TABLE {table} (id bigint, {kind}_number text UNIQUE)"),
        )
    first = await next_document_number(UnitOfWork(numbering_session), kind)
    second = await next_document_number(UnitOfWork(numbering_session), kind)
    assert first.startswith(prefix + "-")
    assert first.endswith("0001")
    assert second.endswith("0002")


async def test_concurrent_first_use_generates_unique_numbers(engine):
    schema = "numbering_concurrent_" + uuid4().hex
    async with engine.begin() as connection:
        await connection.execute(text(f"CREATE SCHEMA {schema}"))
        await connection.execute(
            text(f"CREATE TABLE {schema}.jobs (id bigint, job_number text UNIQUE)")
        )

    async def allocate():
        async with engine.connect() as connection, connection.begin():
            await connection.execute(text(f"SET LOCAL search_path TO {schema}"))
            async with AsyncSession(bind=connection) as session:
                return await next_document_number(UnitOfWork(session), "job")

    numbers = await asyncio.gather(*(allocate() for _ in range(4)))
    assert len(set(numbers)) == 4
    assert sorted(int(number.rsplit("-", 1)[1]) for number in numbers) == [1, 2, 3, 4]


@pytest.mark.parametrize("without_client", [False, True])
async def test_actual_failed_lead_can_move_to_active_jobs_without_duplicates(
    engine, monkeypatch, without_client
):
    # This is a restored local backup. Bind the handler to an outer transaction so
    # even its explicit commit cannot persist test changes to the copied records.
    monkeypatch.setattr("app.core.redis.invalidate_dashboard_cache", AsyncMock())
    async with engine.connect() as connection:
        transaction = await connection.begin()
        async with AsyncSession(
            bind=connection, join_transaction_mode="create_savepoint"
        ) as session:
            original = (
                (
                    await session.execute(
                        text("SELECT pipeline_stage, assigned_to_user_id FROM leads WHERE id=40")
                    )
                )
                .mappings()
                .one()
            )
            user_id = original["assigned_to_user_id"]
            row = (
                (
                    await session.execute(
                        text("SELECT id, name, email, role, status FROM users WHERE id=:id"),
                        {"id": user_id},
                    )
                )
                .mappings()
                .one()
            )
            permissions, protected = await get_user_effective_permissions(session, user_id)
            user = AuthUser(**dict(row), permissions=permissions, is_protected_owner=protected)
            if without_client:
                await session.execute(text("UPDATE leads SET client_id=NULL WHERE id=40"))

            async def receive():
                return {
                    "type": "http.request",
                    "body": json.dumps({"stage": "active_jobs"}).encode(),
                }

            request = Request(
                {
                    "type": "http",
                    "method": "PUT",
                    "path": "/api/admin/pipeline/40/stage",
                    "headers": [],
                    "client": ("127.0.0.1", 0),
                    "query_string": b"",
                },
                receive,
            )
            first = await _process_stage_update(40, request, session, user)
            assert first["ok"] is True
            assert first["lead"]["pipeline_stage"] == "active_jobs"
            job = (
                (
                    await session.execute(
                        text("SELECT id, job_number, contract_value FROM jobs WHERE lead_id=40")
                    )
                )
                .mappings()
                .one()
            )
            assert job["job_number"].startswith("JOB-")
            assert job["contract_value"] > 0
            second = await _process_stage_update(40, request, session, user)
            assert second["ok"] is True
            assert (
                await session.execute(text("SELECT COUNT(*) FROM jobs WHERE lead_id=40"))
            ).scalar_one() == 1
            assert (
                await session.execute(text("SELECT id FROM jobs WHERE lead_id=40"))
            ).scalar_one() == job["id"]
        await transaction.rollback()
    async with engine.connect() as connection:
        assert (
            await connection.execute(text("SELECT pipeline_stage FROM leads WHERE id=40"))
        ).scalar_one() == original["pipeline_stage"]
        assert (
            await connection.execute(text("SELECT COUNT(*) FROM jobs WHERE lead_id=40"))
        ).scalar_one() == 0
