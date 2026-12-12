"""Opt-in local PostgreSQL tests in a transactional, uniquely named schema.

Run with --confcutdir=tests/proposal_foundation to avoid global CRM bootstrap.
Every DDL and data change is rolled back. Existing schemas are not migrated.
"""

import importlib.util
import os
from pathlib import Path
from uuid import uuid4

import pytest_asyncio
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool


def migration_module():
    path = (
        Path(__file__).resolve().parents[2]
        / "alembic/versions/0007_proposal_document_foundation.py"
    )
    spec = importlib.util.spec_from_file_location("proposal_foundation_migration", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest_asyncio.fixture
async def db():
    url = os.getenv(
        "PROPOSAL_TEST_DATABASE_URL",
        "postgresql+asyncpg://postgres:postgres@127.0.0.1:5432/postgres",
    )
    if make_url(url).host not in {"127.0.0.1", "localhost", "::1"}:
        message = "Proposal foundation tests require a local disposable database"
        raise ValueError(message)
    engine = create_async_engine(url, poolclass=NullPool)
    schema = "qa_proposal_" + uuid4().hex
    async with engine.connect() as connection:
        transaction = await connection.begin()
        try:
            await connection.execute(text(f'CREATE SCHEMA "{schema}"'))
            await connection.execute(text(f'SET LOCAL search_path TO "{schema}"'))
            await connection.execute(text("CREATE TABLE users (id BIGINT PRIMARY KEY)"))
            await connection.execute(text("CREATE TABLE clients (id BIGINT PRIMARY KEY)"))
            await connection.execute(
                text(
                    "CREATE TABLE leads (id BIGINT PRIMARY KEY, "
                    "client_id BIGINT REFERENCES clients(id))"
                )
            )
            await connection.execute(
                text("CREATE TABLE estimates (id BIGINT PRIMARY KEY, proposal_data JSONB)")
            )
            await connection.execute(text("INSERT INTO users VALUES (1), (2)"))
            await connection.execute(text("INSERT INTO clients VALUES (10), (20)"))
            await connection.execute(text("INSERT INTO leads VALUES (100, 10)"))
            await connection.execute(
                text("INSERT INTO estimates VALUES (42, CAST(:payload AS jsonb))"),
                {"payload": '{"legacy":true}'},
            )

            def upgrade(sync_connection):
                with Operations.context(MigrationContext.configure(sync_connection)):
                    migration_module().upgrade()

            await connection.run_sync(upgrade)
            async with AsyncSession(bind=connection, expire_on_commit=False) as session:
                yield session
                await session.flush()
                await session.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))
        finally:
            await transaction.rollback()
    await engine.dispose()


def media_migration_module():
    path = Path(__file__).resolve().parents[2] / "alembic/versions/0008_proposal_private_media.py"
    spec = importlib.util.spec_from_file_location("proposal_media_migration", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest_asyncio.fixture
async def media_db(db):
    connection = await db.connection()

    def upgrade(sync_connection):
        with Operations.context(MigrationContext.configure(sync_connection)):
            media_migration_module().upgrade()

    await connection.run_sync(upgrade)
    yield db


def ai_migration_module():
    path = Path(__file__).resolve().parents[2] / "alembic/versions/0009_proposal_ai_runs.py"
    spec = importlib.util.spec_from_file_location("proposal_ai_migration", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest_asyncio.fixture
async def ai_db(media_db):
    connection = await media_db.connection()

    def upgrade(sync_connection):
        with Operations.context(MigrationContext.configure(sync_connection)):
            ai_migration_module().upgrade()
            path = (
                Path(__file__).resolve().parents[2] / "alembic/versions/0010_proposal_ai_context.py"
            )
            spec = importlib.util.spec_from_file_location("proposal_ai_context_migration", path)
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            module.upgrade()
            path = Path(__file__).resolve().parents[2] / "alembic/versions/0015_proposal_guided_workflow.py"
            spec = importlib.util.spec_from_file_location("proposal_guidance_migration", path)
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            module.upgrade()

    await connection.run_sync(upgrade)
    yield media_db
