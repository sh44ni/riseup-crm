"""Frozen estimate publications, selections and delivery receipts.

Revision ID: 0014
Revises: 0013
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None
MONEY_PRECISION = 14

MONEY_COLUMNS = {
    "jobs": ("contract_value",),
    "leads": ("estimated_value",),
    "clients": ("total_revenue",),
}


def _immutable(table):
    op.execute(
        f"CREATE TRIGGER {table}_immutable BEFORE UPDATE OR DELETE ON {table} "
        "FOR EACH ROW EXECUTE FUNCTION proposal_revision_block_mutation()"
    )
    op.execute(
        f"CREATE TRIGGER {table}_no_truncate BEFORE TRUNCATE ON {table} "
        "FOR EACH STATEMENT EXECUTE FUNCTION proposal_revision_block_mutation()"
    )


def upgrade():
    inspector = sa.inspect(op.get_bind())
    tables = set(inspector.get_table_names())
    for table, names in MONEY_COLUMNS.items():
        if table not in tables:
            continue
        columns = {column["name"]: column for column in inspector.get_columns(table)}
        for name in names:
            precision = getattr(columns.get(name, {}).get("type"), "precision", 0) or 0
            if name in columns and precision < MONEY_PRECISION:
                op.alter_column(table, name, type_=sa.Numeric(MONEY_PRECISION, 2))
    op.create_table(
        "proposal_publications",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("document_id", sa.Uuid(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("estimate_id", sa.BigInteger(), sa.ForeignKey("estimates.id"), nullable=False),
        sa.Column("token", sa.String(100), nullable=False, unique=True),
        sa.Column("created_by", sa.BigInteger(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.UniqueConstraint("document_id", "revision", name="uq_proposal_publication_revision"),
        sa.ForeignKeyConstraint(
            ["document_id", "revision"],
            ["proposal_artifacts.document_id", "proposal_artifacts.revision"],
        ),
    )
    op.create_table(
        "proposal_acceptances",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("document_id", sa.Uuid(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column(
            "estimate_id",
            sa.BigInteger(),
            sa.ForeignKey("estimates.id"),
            nullable=False,
            unique=True,
        ),
        sa.Column("publication_id", sa.Uuid(), sa.ForeignKey("proposal_publications.id")),
        sa.Column("channel", sa.String(30), nullable=False),
        sa.Column("signature_name", sa.String(300), nullable=False),
        sa.Column("document", postgresql.JSONB(), nullable=False),
        sa.Column("fingerprint", sa.String(64), nullable=False),
        sa.Column("total_cents", sa.BigInteger(), nullable=False),
        sa.Column("client_id", sa.BigInteger(), sa.ForeignKey("clients.id")),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.ForeignKeyConstraint(
            ["document_id", "revision"],
            ["proposal_revisions.document_id", "proposal_revisions.revision"],
        ),
        sa.CheckConstraint("total_cents >= 0", name="ck_proposal_accepted_total"),
    )
    op.create_table(
        "proposal_deliveries",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "publication_id", sa.Uuid(), sa.ForeignKey("proposal_publications.id"), nullable=False
        ),
        sa.Column("owner_id", sa.BigInteger(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("request_token", sa.Uuid(), nullable=False),
        sa.Column("fingerprint", sa.String(64), nullable=False),
        sa.Column("message", postgresql.JSONB(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("provider_id", sa.String(200)),
        sa.Column("error_code", sa.String(80)),
        sa.Column(
            "attempted_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.UniqueConstraint("owner_id", "request_token", name="uq_proposal_delivery_request"),
        sa.CheckConstraint(
            "status IN ('pending','sent','failed','unknown')", name="ck_proposal_delivery_status"
        ),
    )
    for table in ("proposal_publications", "proposal_acceptances"):
        _immutable(table)
    op.execute("""CREATE FUNCTION proposal_delivery_guard() RETURNS trigger AS $$ BEGIN
        IF TG_OP <> 'UPDATE' OR OLD.status='sent' OR
           (to_jsonb(NEW)-ARRAY['status','provider_id','error_code','attempted_at'])
           IS DISTINCT FROM
           (to_jsonb(OLD)-ARRAY['status','provider_id','error_code','attempted_at']) THEN
          RAISE EXCEPTION 'Proposal delivery identity and successful receipts are immutable';
        END IF;
        RETURN NEW;
    END; $$ LANGUAGE plpgsql""")
    op.execute(
        "CREATE TRIGGER proposal_delivery_guard BEFORE UPDATE OR DELETE ON proposal_deliveries "
        "FOR EACH ROW EXECUTE FUNCTION proposal_delivery_guard()"
    )
    op.execute(
        "CREATE TRIGGER proposal_delivery_no_truncate BEFORE TRUNCATE ON proposal_deliveries "
        "FOR EACH STATEMENT EXECUTE FUNCTION proposal_revision_block_mutation()"
    )


def downgrade():
    op.execute("""DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM proposal_publications)
            OR EXISTS (SELECT 1 FROM proposal_acceptances) THEN
            RAISE EXCEPTION 'Retain customer publications and acceptances; use feature rollback';
        END IF;
    END $$""")
    for table in (
        "proposal_deliveries",
        "proposal_acceptances",
        "proposal_publications",
    ):
        op.drop_table(table)
    op.execute("DROP FUNCTION proposal_delivery_guard()")
    # Widened money columns intentionally remain widened during feature rollback.
