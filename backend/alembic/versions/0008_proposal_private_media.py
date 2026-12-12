"""Add immutable private proposal media, without modifying historical image URLs.

Revision ID: 0008
Revises: 0007
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_unique_constraint("uq_proposal_document_owner", "proposal_documents", ["id", "owner_id"])
    op.create_table(
        "proposal_media",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("document_id", sa.Uuid(), nullable=False),
        sa.Column("owner_id", sa.BigInteger(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("upload_token", sa.Uuid(), nullable=False),
        sa.Column("original_sha256", sa.String(64), nullable=False),
        sa.Column("manifest", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("document_id", "upload_token", name="uq_proposal_media_upload_token"),
        sa.ForeignKeyConstraint(["document_id", "owner_id"],
                                ["proposal_documents.id", "proposal_documents.owner_id"],
                                name="fk_proposal_media_document_owner"),
    )
    op.create_index("ix_proposal_media_document_id", "proposal_media", ["document_id"])
    op.execute("""
        CREATE TRIGGER proposal_media_immutable_row BEFORE UPDATE OR DELETE ON proposal_media
        FOR EACH ROW EXECUTE FUNCTION proposal_revision_block_mutation()
    """)
    op.execute("""
        CREATE TRIGGER proposal_media_immutable_truncate BEFORE TRUNCATE ON proposal_media
        FOR EACH STATEMENT EXECUTE FUNCTION proposal_revision_block_mutation()
    """)


def downgrade() -> None:
    op.drop_table("proposal_media")
    op.drop_constraint("uq_proposal_document_owner", "proposal_documents", type_="unique")
