import asyncio
import hashlib
import io
from uuid import uuid4

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from botocore.exceptions import ClientError
from PIL import Image, ImageDraw
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app.models.proposal_document import ProposalMediaRecord
from app.schemas.proposal_document import ImagePlacement, ProposalDocument
from app.schemas.proposal_media import ProposalMediaUpload
from app.services import proposal_renderer
from app.services.proposal_composition import plan_pages
from app.services.proposal_documents import (
    ProposalNotFoundError,
    RevisionChange,
    create_proposal,
    read_proposal,
    restore_proposal,
    save_proposal,
)
from app.services.proposal_image_processing import prepare_proposal_image
from app.services.proposal_media import (
    read_media_manifest,
    read_verified_blob,
    resolved_proposal_media,
    upload_proposal_media,
)
from app.services.proposal_media_context import authorized_images, proposal_image_context
from app.services.proposal_media_edits import (
    MediaAttachment,
    PlacementAdjustment,
    adjust_placement,
    attach_media,
    duplicate_placement,
    move_placement,
    remove_placement,
    replace_placement,
)
from app.services.proposal_media_store import (
    LocalProposalBlobStore,
    S3ProposalBlobStore,
    normalize_windows_namespace,
)
from tests.proposal_foundation.conftest import media_migration_module
from tests.proposal_foundation.test_composition import composition_document


def image_bytes(size=(1000, 700), color="white", *, exif=False):
    output = io.BytesIO()
    image = Image.new("RGB", size, color)
    ImageDraw.Draw(image).rectangle((10, 10, 50, 50), outline="#5bc3ef", width=3)
    if exif:
        metadata = Image.Exif()
        metadata[274] = 6
        metadata[270] = "Private metadata"
        image.save(output, format="JPEG", exif=metadata)
    else:
        image.save(output, format="PNG")
    image.close()
    return output.getvalue()


def test_windows_extended_drive_and_unc_paths_compare_in_the_same_namespace():
    assert normalize_windows_namespace(r"\\?\C:\private\image.png") == r"C:\private\image.png"
    assert (
        normalize_windows_namespace(r"\\?\UNC\server\share\private\image.png")
        == r"\\server\share\private\image.png"
    )
    assert normalize_windows_namespace(r"C:\private\image.png") == r"C:\private\image.png"


def upload_options(document_id=None, **values):
    return ProposalMediaUpload(
        documentId=document_id or uuid4(), token=uuid4(), filename="property.png", **values
    )


def test_original_retention_lossless_map_pixels_and_metadata_free_derivatives():
    original = image_bytes()
    upload = upload_options(purpose="map")
    prepared = prepare_proposal_image(original, upload, uuid4())
    manifest = prepared.manifest
    assert prepared.blobs[manifest.original.storageKey] == original
    assert manifest.printImage.contentType == "image/png"
    with Image.open(io.BytesIO(prepared.blobs[manifest.printImage.storageKey])) as printed:
        with Image.open(io.BytesIO(original)) as source:
            assert printed.tobytes() == source.tobytes()
        assert not printed.getexif()
    assert max(manifest.thumbnail.width, manifest.thumbnail.height) <= 480
    assert manifest.asset().classificationConfirmed
    assert manifest.asset().classification == "property_map"


def test_orientation_resolution_and_transparency_are_preserved_without_metadata():
    prepared = prepare_proposal_image(image_bytes((80, 40), exif=True), upload_options(), uuid4())
    assert (prepared.manifest.printImage.width, prepared.manifest.printImage.height) == (40, 80)
    with Image.open(io.BytesIO(prepared.blobs[prepared.manifest.printImage.storageKey])) as image:
        assert not image.getexif()
    assert prepared.manifest.warnings == ["low_resolution"]
    large = prepare_proposal_image(image_bytes((4000, 1000)), upload_options(), uuid4())
    assert (large.manifest.printImage.width, large.manifest.printImage.height) == (3200, 800)
    output = io.BytesIO()
    Image.new("RGBA", (100, 100), (0, 0, 0, 0)).save(output, format="PNG")
    transparent = prepare_proposal_image(output.getvalue(), upload_options(), uuid4())
    assert transparent.manifest.printImage.contentType == "image/png"


@pytest.mark.parametrize(
    "content",
    [
        b"",
        b"<svg onload='bad()'></svg>",
        b"https://example.com/image.jpg",
        b"x" * (15 * 1024 * 1024 + 1),
    ],
    ids=["empty", "svg", "remote", "oversized"],
)
def test_corrupt_remote_and_oversized_inputs_fail_before_storage(content):
    with pytest.raises(ValueError, match="image|corrupt"):
        prepare_proposal_image(content, upload_options(), uuid4())


@pytest.mark.asyncio
async def test_local_blobs_are_immutable_private_and_durable_across_instances(tmp_path):
    store = LocalProposalBlobStore(tmp_path)
    await asyncio.gather(
        store.put("images/one.png", b"original", "image/png"),
        store.put("images/one.png", b"original", "image/png"),
    )
    assert await LocalProposalBlobStore(tmp_path).read("images/one.png") == b"original"
    with pytest.raises(ValueError, match="different bytes"):
        await store.put("images/one.png", b"replacement", "image/png")
    for key in (
        "../outside.png",
        "/absolute.png",
        "C:/absolute.png",
        "https://example.com/image.png",
    ):
        with pytest.raises(ValueError, match="media key"):
            await store.read(key)
    with pytest.raises(ValueError, match="public static"):
        LocalProposalBlobStore(proposal_renderer.STATIC_ROOT / "unsafe-private")


@pytest.mark.asyncio
async def test_upload_retries_owner_isolation_authorized_render_and_replacement(media_db, tmp_path):
    db, store = media_db, LocalProposalBlobStore(tmp_path)
    document = await create_proposal(db, composition_document(), 1)
    options = upload_options(document.id, purpose="map")
    content = image_bytes()
    manifest = await upload_proposal_media(db, 1, options, content, store)
    assert await upload_proposal_media(db, 1, options, content, store) == manifest
    assert await read_verified_blob(store, manifest.original) == content
    with pytest.raises(ValueError, match="token"):
        await upload_proposal_media(db, 1, options, image_bytes(color="red"), store)
    with pytest.raises(ProposalNotFoundError):
        await upload_proposal_media(db, 2, options, content, store)
    with pytest.raises(ProposalNotFoundError):
        await read_media_manifest(db, document.id, 2, manifest.id)
    document.assets = [manifest.asset()]
    document.placements = [ImagePlacement(id="map", assetId=document.assets[0].id)]
    document = plan_pages(document)
    assert next(page for page in document.pages if page.category == "map").placementIds == ["map"]
    assert document.placements[0].fit == "contain"
    saved = await save_proposal(
        db, document, 1, 1, change=RevisionChange(summary="Added supplied map")
    )
    async with resolved_proposal_media(db, saved, 1, store):
        assert authorized_images()
        html = proposal_renderer.render_composed_proposal(saved)
        assert "object-fit:contain" in html
        assert 'src="http' not in html
    assert authorized_images() is None
    replacement = await upload_proposal_media(
        db, 1, upload_options(document.id), image_bytes(color="red"), store
    )
    assert replacement.id != manifest.id
    assert await read_verified_blob(store, manifest.original) == content
    assert (await read_proposal(db, document.id, 1)).assets[0].mediaId == manifest.id
    replaced = replace_placement(saved, "map", replacement)
    replaced = await save_proposal(
        db, replaced, 1, 2, change=RevisionChange(summary="Replaced supplied image")
    )
    assert replaced.assets[0].mediaId == replacement.id
    restored = await restore_proposal(db, saved.id, 1, 2, 3)
    assert restored.revision == 4
    assert restored.assets[0].mediaId == manifest.id
    async with resolved_proposal_media(db, restored, 1, store):
        assert "object-fit:contain" in proposal_renderer.render_composed_proposal(restored)
    forged = saved.model_copy(deep=True)
    forged.assets[0].storageKey = replacement.printImage.storageKey
    with pytest.raises(ValueError, match="binding differs"):
        async with resolved_proposal_media(db, forged, 1, store):
            pass


@pytest.mark.asyncio
async def test_failed_upload_can_retry_without_partial_registry_success(media_db, tmp_path):
    db = media_db
    document = await create_proposal(db, composition_document(), 1)

    class FailingStore(LocalProposalBlobStore):
        calls = 0

        async def put(self, key, content, content_type):
            self.calls += 1
            if self.calls == 2:
                message = "Synthetic storage outage"
                raise OSError(message)
            await super().put(key, content, content_type)

    options, content = upload_options(document.id), image_bytes()
    with pytest.raises(OSError, match="outage"):
        await upload_proposal_media(db, 1, options, content, FailingStore(tmp_path))
    assert not (await db.scalars(select(ProposalMediaRecord))).all()
    manifest = await upload_proposal_media(
        db, 1, options, content, LocalProposalBlobStore(tmp_path)
    )
    assert manifest.original.sha256 == hashlib.sha256(content).hexdigest()


@pytest.mark.asyncio
async def test_media_rows_are_immutable_and_migration_downgrade_preserves_drafts(
    media_db, tmp_path
):
    db = media_db
    document = await create_proposal(db, composition_document(), 1)
    await upload_proposal_media(
        db, 1, upload_options(document.id), image_bytes(), LocalProposalBlobStore(tmp_path)
    )
    for statement in (
        "UPDATE proposal_media SET original_sha256 = 'changed'",
        "DELETE FROM proposal_media",
        "TRUNCATE proposal_media",
    ):
        with pytest.raises(DBAPIError):
            async with db.begin_nested():
                await db.execute(text(statement))
    await db.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))
    connection = await db.connection()

    def downgrade(sync_connection):
        with Operations.context(MigrationContext.configure(sync_connection)):
            media_migration_module().downgrade()

    await connection.run_sync(downgrade)
    assert await read_proposal(db, document.id, 1) == document
    assert (
        await db.scalar(text("SELECT proposal_data->>'legacy' FROM estimates WHERE id=42"))
        == "true"
    )


@pytest.mark.asyncio
async def test_private_render_context_cannot_fall_back_to_static_and_is_request_local():
    with proposal_image_context({}):
        assert authorized_images() == {}
        with pytest.raises(ValueError, match="not authorized"):
            proposal_renderer._asset_data(
                ProposalDocument.model_validate(
                    {
                        **composition_document().model_dump(),
                        "assets": [
                            {
                                "id": "bad",
                                "storageKey": "images/forged.png",
                                "sha256": "0" * 64,
                                "width": 1,
                                "height": 1,
                            }
                        ],
                    }
                ).assets[0]
            )

    async def render_context(value):
        with proposal_image_context({"image.png": value}):
            await asyncio.sleep(0)
            return authorized_images()["image.png"]

    assert await asyncio.gather(render_context(b"one"), render_context(b"two")) == [b"one", b"two"]
    assert authorized_images() is None


@pytest.mark.asyncio
async def test_s3_adapter_uses_conditional_private_writes_and_validates_retries():
    blobs = {}

    class Client:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def put_object(self, **kwargs):
            assert kwargs["Bucket"] == "private-proposals"
            assert kwargs["IfNoneMatch"] == "*"
            if kwargs["Key"] in blobs:
                raise ClientError(
                    {
                        "Error": {"Code": "PreconditionFailed"},
                        "ResponseMetadata": {"HTTPStatusCode": 412},
                    },
                    "PutObject",
                )
            blobs[kwargs["Key"]] = kwargs["Body"]

        def get_object(self, **kwargs):
            return {"Body": io.BytesIO(blobs[kwargs["Key"]])}

    store = S3ProposalBlobStore(Client, "private-proposals")
    await store.put("images/a.png", b"original", "image/png")
    await store.put("images/a.png", b"original", "image/png")
    with pytest.raises(ValueError, match="different bytes"):
        await store.put("images/a.png", b"changed", "image/png")
    assert await store.read("images/a.png") == b"original"


def test_placement_crops_moves_and_removal_do_not_modify_image_bytes_or_other_pages():
    document = composition_document()
    prepared = prepare_proposal_image(image_bytes(), upload_options(document.id), uuid4())
    attached = attach_media(
        document, prepared.manifest, MediaAttachment(placementId="photo", serviceId="repair")
    )
    attached = plan_pages(attached)
    before = attached.model_dump(mode="json")
    adjusted = adjust_placement(
        attached, "photo", PlacementAdjustment(x=0.2, y=0.8, zoom=2, caption="Confirmed condition")
    )
    assert attached.model_dump(mode="json") == before
    assert adjusted.assets == attached.assets
    assert adjusted.placements[0].x == 0.2
    assert adjusted.placements[0].zoom == 2
    target = next(page for page in adjusted.pages if page.category == "scope")
    moved = move_placement(adjusted, "photo", target.id, "repair")
    assert moved.pages[0].layout.id == "cover.branded"
    assert target.id == next(page.id for page in moved.pages if page.category == "scope")
    assert sum("photo" in page.placementIds for page in moved.pages) == 1
    removed = remove_placement(moved, "photo")
    assert not removed.placements
    assert not removed.assets
    assert prepared.blobs[prepared.manifest.original.storageKey] == image_bytes()


def test_bulk_photos_fill_automatic_galleries_without_changing_page_identity_or_losing_slots():
    document = plan_pages(composition_document())
    prepared = prepare_proposal_image(image_bytes(), upload_options(document.id), uuid4())
    first_id = None
    for index in range(9):
        document = attach_media(
            document, prepared.manifest, MediaAttachment(placementId=f"photo-{index}")
        )
        galleries = [page for page in document.pages if page.category == "gallery"]
        first_id = first_id or galleries[0].id
        assert galleries[0].id == first_id
    assert [len(page.placementIds) for page in galleries] == [8, 1]
    assert galleries[0].layout.id == "gallery.eight"
    assert {identifier for page in galleries for identifier in page.placementIds} == {
        f"photo-{index}" for index in range(9)
    }


def test_default_uploads_preserve_a_manually_chosen_gallery():
    document = plan_pages(composition_document())
    prepared = prepare_proposal_image(image_bytes(), upload_options(document.id), uuid4())
    document = attach_media(document, prepared.manifest, MediaAttachment(placementId="first"))
    gallery = next(page for page in document.pages if page.category == "gallery")
    gallery.overrideReason = "Manual layout selection"
    before = gallery.model_copy(deep=True)
    document = attach_media(document, prepared.manifest, MediaAttachment(placementId="second"))
    assert next(page for page in document.pages if page.id == before.id) == before
    assert len([page for page in document.pages if page.category == "gallery"]) == 2


def test_reusing_media_keeps_one_immutable_asset_and_independent_placement_crops():
    document = plan_pages(composition_document())
    prepared = prepare_proposal_image(image_bytes(), upload_options(document.id), uuid4())
    document = attach_media(document, prepared.manifest, MediaAttachment(placementId="first"))
    document = adjust_placement(document, "first", PlacementAdjustment(zoom=2, x=0.2))
    original = document.model_copy(deep=True)
    copied = duplicate_placement(document, "first")
    assert document == original
    assert copied.assets == document.assets
    assert len(copied.placements) == 2
    assert copied.placements[0] == document.placements[0]
    assert copied.placements[1].assetId == copied.placements[0].assetId
    assert copied.placements[1].id != copied.placements[0].id
    assert copied.placements[1].zoom == 1
    edited = adjust_placement(copied, copied.placements[1].id, PlacementAdjustment(zoom=3))
    assert edited.placements[0].zoom == 2
    assert edited.placements[1].zoom == 3


def test_moving_an_image_between_services_on_the_same_page_rebinds_the_visible_card():
    document = composition_document()
    second = document.services[0].model_copy(deep=True)
    second.id, second.title = "maintenance", "Maintenance"
    second.scope[0].id = "maintenance-1"
    document.services.append(second)
    document.offers[0].serviceIds.append(second.id)
    document = plan_pages(document)
    scope = next(page for page in document.pages if page.category == "scope")
    assert scope.serviceIds == ["repair", "maintenance"]
    prepared = prepare_proposal_image(image_bytes(), upload_options(document.id), uuid4())
    document = attach_media(
        document,
        prepared.manifest,
        MediaAttachment(
            placementId="photo",
            serviceId="repair",
            pageId=scope.id,
        ),
    )
    moved = move_placement(document, "photo", scope.id, "maintenance")
    scope = next(page for page in moved.pages if page.id == scope.id)
    assert scope.serviceImagePlacementIds == {"maintenance": "photo"}
    assert scope.placementIds == ["photo"]


def test_automatic_cover_and_map_expansion_preserves_all_photos():
    document = plan_pages(composition_document())
    photo = prepare_proposal_image(image_bytes(), upload_options(document.id), uuid4())
    cover_id = document.pages[0].id
    for index, layout in enumerate(["cover.hero", "cover.problem", "cover.collage"]):
        document = attach_media(
            document, photo.manifest, MediaAttachment(placementId=f"photo-{index}")
        )
        document = move_placement(document, f"photo-{index}", cover_id)
        assert document.pages[0].layout.id == layout
    document = attach_media(document, photo.manifest, MediaAttachment(placementId="fourth"))
    before = document.model_dump(mode="json")
    with pytest.raises(ValueError, match="no free image slot"):
        move_placement(document, "fourth", cover_id)
    assert document.model_dump(mode="json") == before
    mapping = prepare_proposal_image(
        image_bytes(), upload_options(document.id, purpose="map"), uuid4()
    )
    document = attach_media(document, mapping.manifest, MediaAttachment(placementId="map"))
    map_id = next(page.id for page in document.pages if page.category == "map")
    document = move_placement(document, "fourth", map_id)
    target = next(page for page in document.pages if page.id == map_id)
    assert target.layout.id == "map.evidence"
    assert target.placementIds == ["map", "fourth"]
    assert next(item for item in document.placements if item.id == "fourth").fit == "contain"


def test_placement_edits_respect_locked_service_bindings_and_reject_cross_document_media():
    document = composition_document()
    prepared = prepare_proposal_image(image_bytes(), upload_options(document.id), uuid4())
    document = attach_media(
        document, prepared.manifest, MediaAttachment(placementId="photo", serviceId="repair")
    )
    document = plan_pages(document)
    document.placements[0].serviceId = None
    document.services[0].locked = True
    with pytest.raises(ValueError, match="Unlock the service"):
        adjust_placement(document, "photo", PlacementAdjustment(zoom=2))
    with pytest.raises(ValueError, match="different proposal"):
        attach_media(
            composition_document(), prepared.manifest, MediaAttachment(placementId="foreign")
        )


def test_removing_map_support_keeps_the_map_and_removing_map_keeps_supporting_images():
    document = composition_document()
    map_media = prepare_proposal_image(
        image_bytes(), upload_options(document.id, purpose="map"), uuid4()
    )
    detail_media = prepare_proposal_image(
        image_bytes(color="red"), upload_options(document.id), uuid4()
    )
    document = attach_media(document, map_media.manifest, MediaAttachment(placementId="map"))
    document = attach_media(document, detail_media.manifest, MediaAttachment(placementId="detail"))
    document = plan_pages(document)
    page = next(page for page in document.pages if page.category == "map")
    page.layout.id = "map.evidence"
    page.placementIds.append("detail")
    no_detail = remove_placement(document, "detail")
    assert next(item for item in no_detail.pages if item.id == page.id).layout.id == "map.full"
    no_map = remove_placement(document, "map")
    retained = next(item for item in no_map.pages if item.id == page.id)
    assert retained.category == "gallery"
    assert retained.placementIds == ["detail"]
