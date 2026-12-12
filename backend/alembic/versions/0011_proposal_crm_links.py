"""Link canonical proposals without manufacturing legacy roof or cost values.

Revision ID: 0011
Revises: 0010
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None

LEGACY_REQUIRED = (
    "roof_squares",
    "roof_pitch",
    "stories",
    "tearoff_layers",
    "material_type",
    "material_cost",
    "labor_cost",
    "subtotal",
    "margin_pct",
    "total",
    "financing_months",
)


def upgrade():
    for column in LEGACY_REQUIRED:
        op.alter_column("estimates", column, nullable=True)
    op.alter_column("estimates", "total", type_=sa.Numeric(12, 2))
    op.create_check_constraint(
        "ck_estimate_legacy_required",
        "estimates",
        "template_key IS NOT DISTINCT FROM 'proposal_studio' OR ("
        + " AND ".join(f"{column} IS NOT NULL" for column in LEGACY_REQUIRED)
        + ")",
    )
    op.create_table(
        "proposal_estimate_links",
        sa.Column(
            "document_id", sa.Uuid(), sa.ForeignKey("proposal_documents.id"), primary_key=True
        ),
        sa.Column(
            "estimate_id",
            sa.BigInteger(),
            sa.ForeignKey("estimates.id"),
            nullable=False,
            unique=True,
        ),
        sa.Column("creation_token", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("owner_id", sa.BigInteger(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("creation_fingerprint", sa.String(64), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.UniqueConstraint("owner_id", "creation_token", name="uq_proposal_creation_token"),
    )
    op.create_table(
        "proposal_media_operations",
        sa.Column("document_id", sa.Uuid(), nullable=False, primary_key=True),
        sa.Column("token", sa.Uuid(), nullable=False, primary_key=True),
        sa.Column("request_fingerprint", sa.String(64), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["document_id", "revision"],
            ["proposal_revisions.document_id", "proposal_revisions.revision"],
        ),
    )
    op.execute(
        "CREATE TRIGGER proposal_media_operation_immutable BEFORE UPDATE OR DELETE "
        "ON proposal_media_operations FOR EACH ROW "
        "EXECUTE FUNCTION proposal_revision_block_mutation()"
    )
    op.execute(
        "CREATE TRIGGER proposal_media_operation_no_truncate BEFORE TRUNCATE "
        "ON proposal_media_operations FOR EACH STATEMENT "
        "EXECUTE FUNCTION proposal_revision_block_mutation()"
    )


def downgrade():
    # Feature rollback disables new creation while preserving access to existing
    # canonical records. A destructive schema downgrade is deliberately refused.
    op.execute("""
        DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM proposal_estimate_links)
             OR EXISTS (SELECT 1 FROM estimates WHERE total > 99999999.99) THEN
            RAISE EXCEPTION 'Retain canonical proposals; use the feature flag for rollback';
          END IF;
        END $$
    """)
    op.drop_table("proposal_media_operations")
    op.drop_table("proposal_estimate_links")
    op.drop_constraint("ck_estimate_legacy_required", "estimates", type_="check")
    op.alter_column("estimates", "total", type_=sa.Numeric(10, 2))
    for column in LEGACY_REQUIRED:
        op.alter_column("estimates", column, nullable=False)
