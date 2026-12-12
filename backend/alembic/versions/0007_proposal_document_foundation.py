"""Add composed-proposal storage without changing historical estimates.

Revision ID: 0007
Revises: 0006
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

IMMUTABLE_FUNCTION = """
CREATE FUNCTION proposal_revision_block_mutation() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'Proposal history is immutable; append a new version';
END;
$$ LANGUAGE plpgsql
"""


def upgrade() -> None:
    op.create_table(
        "proposal_documents",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("owner_id", sa.BigInteger(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("client_id", sa.BigInteger(), sa.ForeignKey("clients.id")),
        sa.Column("lead_id", sa.BigInteger(), sa.ForeignKey("leads.id")),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("document", postgresql.JSONB(), nullable=False),
        sa.Column("selected_total_cents", sa.BigInteger()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("revision > 0", name="ck_proposal_revision_positive"),
        sa.CheckConstraint("selected_total_cents >= 0", name="ck_proposal_total_nonnegative"),
    )
    for field in ("owner_id", "client_id", "lead_id"):
        op.create_index(f"ix_proposal_documents_{field}", "proposal_documents", [field])
    op.create_table(
        "proposal_revisions",
        sa.Column(
            "document_id", sa.Uuid(), sa.ForeignKey("proposal_documents.id"), primary_key=True
        ),
        sa.Column("revision", sa.Integer(), primary_key=True),
        sa.Column("document", postgresql.JSONB(), nullable=False),
        sa.Column("fingerprint", sa.String(64), nullable=False),
        sa.Column("actor_id", sa.BigInteger(), nullable=False),
        sa.Column("actor_kind", sa.String(16), nullable=False),
        sa.Column("summary", sa.String(1000), nullable=False),
        sa.Column("restored_from", sa.Integer()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("revision > 0", name="ck_proposal_snapshot_revision_positive"),
        sa.CheckConstraint(
            "actor_kind IN ('manual', 'ai', 'restore')", name="ck_proposal_actor_kind"
        ),
    )
    op.create_foreign_key(
        "fk_proposal_current_revision",
        "proposal_documents",
        "proposal_revisions",
        ["id", "revision"],
        ["document_id", "revision"],
        deferrable=True,
        initially="DEFERRED",
    )
    op.execute(IMMUTABLE_FUNCTION)
    op.execute("""
        CREATE TRIGGER proposal_revision_immutable_row BEFORE UPDATE OR DELETE ON proposal_revisions
        FOR EACH ROW EXECUTE FUNCTION proposal_revision_block_mutation()
    """)
    op.execute("""
        CREATE TRIGGER proposal_revision_immutable_truncate BEFORE TRUNCATE ON proposal_revisions
        FOR EACH STATEMENT EXECUTE FUNCTION proposal_revision_block_mutation()
    """)
    op.create_table(
        "proposal_catalog_versions",
        sa.Column("kind", sa.String(16), primary_key=True),
        sa.Column("id", sa.String(80), primary_key=True),
        sa.Column("version", sa.Integer(), primary_key=True),
        sa.Column("definition", postgresql.JSONB(), nullable=False),
        sa.Column("approved", sa.Boolean(), nullable=False),
        sa.Column("actor_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("version > 0", name="ck_proposal_catalog_version_positive"),
        sa.CheckConstraint(
            "kind IN ('service', 'warranty', 'payment', 'brand')", name="ck_proposal_catalog_kind"
        ),
    )
    op.execute("""
        CREATE TRIGGER proposal_catalog_immutable_row
        BEFORE UPDATE OR DELETE ON proposal_catalog_versions
        FOR EACH ROW EXECUTE FUNCTION proposal_revision_block_mutation()
    """)
    op.execute("""
        CREATE TRIGGER proposal_catalog_immutable_truncate BEFORE TRUNCATE ON proposal_catalog_versions
        FOR EACH STATEMENT EXECUTE FUNCTION proposal_revision_block_mutation()
    """)


def downgrade() -> None:
    op.drop_table("proposal_catalog_versions")
    op.drop_constraint("fk_proposal_current_revision", "proposal_documents", type_="foreignkey")
    op.drop_table("proposal_revisions")
    op.execute("DROP FUNCTION proposal_revision_block_mutation()")
    op.drop_table("proposal_documents")
