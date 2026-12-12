"""Immutable rendered artifacts pin the exact exported revision and renderer profile.

Revision ID: 0012
Revises: 0011
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "proposal_artifacts",
        sa.Column("document_id", sa.Uuid(), primary_key=True),
        sa.Column("revision", sa.Integer(), primary_key=True),
        sa.Column("source_fingerprint", sa.String(64), nullable=False),
        sa.Column("renderer_fingerprint", sa.String(64), nullable=False),
        sa.Column("renderer_manifest", postgresql.JSONB(), nullable=False),
        sa.Column("html_key", sa.String(500), nullable=False),
        sa.Column("html_sha256", sa.String(64), nullable=False),
        sa.Column("html_size", sa.BigInteger(), nullable=False),
        sa.Column("pdf_key", sa.String(500), nullable=False),
        sa.Column("pdf_sha256", sa.String(64), nullable=False),
        sa.Column("pdf_size", sa.BigInteger(), nullable=False),
        sa.Column("page_count", sa.Integer(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.ForeignKeyConstraint(
            ["document_id", "revision"],
            ["proposal_revisions.document_id", "proposal_revisions.revision"],
        ),
    )
    op.execute(
        "CREATE TRIGGER proposal_artifact_immutable BEFORE UPDATE OR DELETE "
        "ON proposal_artifacts FOR EACH ROW EXECUTE FUNCTION proposal_revision_block_mutation()"
    )
    op.execute(
        "CREATE TRIGGER proposal_artifact_no_truncate BEFORE TRUNCATE "
        "ON proposal_artifacts FOR EACH STATEMENT "
        "EXECUTE FUNCTION proposal_revision_block_mutation()"
    )


def downgrade():
    op.execute("""DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM proposal_artifacts) THEN
            RAISE EXCEPTION 'Retain exported artifacts; use the feature flag for rollback';
        END IF;
    END $$""")
    op.drop_table("proposal_artifacts")
