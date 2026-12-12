"""Run the new migration in its own schema, independent of legacy migration debt."""

import importlib.util
from pathlib import Path
from uuid import uuid4

import pytest
from sqlalchemy import inspect, text

from alembic.migration import MigrationContext
from alembic.operations import Operations


@pytest.mark.asyncio
async def test_panther_migration_upgrade_and_downgrade(db):
    schema = "panther_migration_" + uuid4().hex
    await db.execute(text(f"CREATE SCHEMA {schema}"))
    await db.execute(text(f"SET LOCAL search_path TO {schema}"))
    await db.execute(text("CREATE TABLE leads (id BIGINT PRIMARY KEY)"))
    location = (
        Path(__file__).resolve().parents[1] / "alembic/versions/0017_panther_conversations.py"
    )
    spec = importlib.util.spec_from_file_location("panther_migration_under_test", location)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    connection = await db.connection()

    def check(sync_connection):
        context = MigrationContext.configure(sync_connection)
        with Operations.context(context):
            migration.upgrade()
            tables = inspect(sync_connection).get_table_names(schema=schema)
            assert all(
                name in tables
                for name in (
                    "panther_conversations",
                    "panther_turns",
                    "panther_attachments",
                    "panther_events",
                )
            )
            migration.downgrade()
            assert inspect(sync_connection).get_table_names(schema=schema) == ["leads"]

    await connection.run_sync(check)
    await db.execute(text("SET LOCAL search_path TO public"))
