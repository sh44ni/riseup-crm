import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.schemas.proposal_catalog import BrandCatalogEntry, ServiceCatalogEntry
from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_brand import load_riseup_brand
from app.services.proposal_catalog import append_catalog_version, read_catalog_version
from app.services.proposal_documents import ProposalConflictError, create_proposal, read_proposal


@pytest.mark.asyncio
async def test_catalog_versions_are_pinned_and_existing_documents_do_not_change(db):
    brand = load_riseup_brand()
    await append_catalog_version(db, BrandCatalogEntry(definition=brand, approved=True), 1)
    original = await create_proposal(db, ProposalDocument(brand=brand), 1)
    newer = brand.model_copy(deep=True)
    newer.version = 2
    newer.colors["ink"] = "#000000"
    await append_catalog_version(db, BrandCatalogEntry(definition=newer, approved=True), 1)
    assert (await read_proposal(db, original.id, 1)).brand == brand
    assert (await read_catalog_version(db, "brand", "riseup", 1)).definition == brand
    assert (await read_catalog_version(db, "brand", "riseup", 2)).definition.colors[
        "ink"
    ] == "#000000"


@pytest.mark.asyncio
async def test_catalog_rejects_overwrite_and_skipped_versions(db):
    entry = ServiceCatalogEntry(
        definition={"id": "tile-repair", "version": 1, "title": "Tile repair"}
    )
    await append_catalog_version(db, entry, 1)
    with pytest.raises(ProposalConflictError):
        await append_catalog_version(db, entry, 1)
    skipped = entry.model_copy(deep=True)
    skipped.definition.version = 3
    with pytest.raises(ProposalConflictError):
        await append_catalog_version(db, skipped, 1)
    with pytest.raises(DBAPIError, match="immutable"):
        async with db.begin_nested():
            await db.execute(text("UPDATE proposal_catalog_versions SET approved=true"))


def test_attached_brand_is_packaged_with_three_verified_roles():
    snapshot = load_riseup_brand()
    assert {asset.role for asset in snapshot.assets} == {"logo_light", "logo_dark", "mark"}
    assert snapshot.colors["ink"] == "#1F1F1F"
    snapshot.colors["ink"] = "#000000"
    assert load_riseup_brand().colors["ink"] == "#1F1F1F"
