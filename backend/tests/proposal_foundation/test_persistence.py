import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import func, select, text
from sqlalchemy.exc import DBAPIError

from app.models.proposal_document import ProposalRecord, ProposalRevision
from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_documents import (
    ProposalConflictError,
    ProposalNotFoundError,
    RevisionChange,
    create_proposal,
    document_fingerprint,
    read_proposal,
    restore_proposal,
    save_proposal,
)

from .conftest import migration_module


def draft():
    return ProposalDocument.model_validate(
        {
            "brand": {"id": "riseup", "version": 1},
            "customer": {"clientId": 10, "leadId": 100, "name": "Synthetic customer"},
            "services": [{"id": "repair", "fixedPriceCents": 50000}],
            "offers": [{"id": "included", "serviceIds": ["repair"]}],
        }
    )


@pytest.mark.asyncio
async def test_real_postgres_create_save_restore_and_legacy_preservation(db):
    original = await create_proposal(db, draft(), 1)
    changed = original.model_copy(update={"title": "Revised scope"})
    saved = await save_proposal(db, changed, 1, 1, change=RevisionChange(summary="Updated title"))
    assert saved.revision == 2
    assert (await read_proposal(db, saved.id, 1)).title == "Revised scope"
    restored = await restore_proposal(db, saved.id, 1, 1, 2)
    assert restored.revision == 3
    assert restored.title == original.title
    redo = await restore_proposal(db, saved.id, 1, 2, 3)
    assert redo.title == saved.title
    snapshots = (
        await db.scalars(select(ProposalRevision).order_by(ProposalRevision.revision))
    ).all()
    assert len(snapshots) == 4
    assert snapshots[0].document == original.model_dump(mode="json")
    assert snapshots[0].fingerprint == document_fingerprint(original)
    assert snapshots[2].restored_from == 1
    assert (
        await db.scalar(text("SELECT proposal_data->>'legacy' FROM estimates WHERE id=42"))
        == "true"
    )
    assert await db.scalar(select(ProposalRecord.selected_total_cents)) == 50000


@pytest.mark.asyncio
async def test_stale_save_and_restore_are_atomic(db):
    original = await create_proposal(db, draft(), 1)
    await save_proposal(
        db,
        original.model_copy(update={"title": "First save"}),
        1,
        1,
        change=RevisionChange(summary="First save"),
    )
    with pytest.raises(ProposalConflictError):
        await save_proposal(
            db,
            original.model_copy(update={"title": "Stale save"}),
            1,
            1,
            change=RevisionChange(summary="Stale save"),
        )
    with pytest.raises(ProposalConflictError):
        await restore_proposal(db, original.id, 1, 1, 1)
    assert (await read_proposal(db, original.id, 1)).title == "First save"
    assert await db.scalar(select(func.count()).select_from(ProposalRevision)) == 2


@pytest.mark.asyncio
async def test_other_owner_cannot_read_save_or_restore(db):
    original = await create_proposal(db, draft(), 1)
    with pytest.raises(ProposalNotFoundError):
        await read_proposal(db, original.id, 2)
    with pytest.raises(ProposalNotFoundError):
        await save_proposal(db, original, 2, 1, change=RevisionChange(summary="Unauthorized"))
    with pytest.raises(ProposalNotFoundError):
        await restore_proposal(db, original.id, 2, 1, 1)


@pytest.mark.asyncio
async def test_inconsistent_or_missing_customer_links_never_persist(db):
    document = draft()
    document.customer.clientId = 20
    with pytest.raises(ValueError, match="inconsistent"):
        await create_proposal(db, document, 1)
    document.customer.clientId = 999999
    with pytest.raises(ValueError, match="no longer exists"):
        await create_proposal(db, document, 1)
    assert await db.scalar(select(func.count()).select_from(ProposalRecord)) == 0


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "statement",
    [
        "UPDATE proposal_revisions SET summary='changed'",
        "DELETE FROM proposal_revisions",
        "TRUNCATE proposal_revisions CASCADE",
    ],
)
async def test_database_blocks_mutation_of_history(db, statement):
    await create_proposal(db, draft(), 1)
    await db.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))
    with pytest.raises(DBAPIError, match="immutable"):
        async with db.begin_nested():
            await db.execute(text(statement))
    assert await db.scalar(select(func.count()).select_from(ProposalRevision)) == 1


@pytest.mark.asyncio
async def test_ai_cannot_change_locked_service_but_manual_edits_are_versioned(db):
    document = draft()
    document.services[0].locked = True
    saved = await create_proposal(db, document, 1)
    data = saved.model_dump(mode="json")
    data["services"][0]["fixedPriceCents"] = 1
    changed = ProposalDocument.model_validate(data)
    with pytest.raises(ValueError, match="locked"):
        await save_proposal(
            db, changed, 1, 1, change=RevisionChange(summary="AI pricing edit", actorKind="ai")
        )
    manual = await save_proposal(
        db, changed, 1, 1, change=RevisionChange(summary="Confirmed manual price change")
    )
    assert manual.revision == 2
    assert (await read_proposal(db, saved.id, 1)).services[0].fixedPriceCents == 1


@pytest.mark.asyncio
async def test_migration_downgrade_leaves_legacy_tables_untouched(db):
    connection = await db.connection()

    def downgrade(sync_connection):
        with Operations.context(MigrationContext.configure(sync_connection)):
            migration_module().downgrade()

    await connection.run_sync(downgrade)
    assert await db.scalar(text("SELECT to_regclass('proposal_documents')")) is None
    assert (
        await db.scalar(text("SELECT proposal_data->>'legacy' FROM estimates WHERE id=42"))
        == "true"
    )
