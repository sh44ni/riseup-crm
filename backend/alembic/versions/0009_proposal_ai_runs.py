"""Reserve idempotent AI turns, then retain their immutable final audit receipts.

Revision ID: 0009
Revises: 0008
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "proposal_ai_runs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("document_id", sa.Uuid(), nullable=False),
        sa.Column("owner_id", sa.BigInteger(), nullable=False),
        sa.Column("actor_id", sa.BigInteger(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("request_token", sa.Uuid(), nullable=False),
        sa.Column("expected_revision", sa.Integer(), nullable=False),
        sa.Column("resulting_revision", sa.Integer()),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("model", sa.String(100), nullable=False),
        sa.Column("user_message", sa.Text(), nullable=False),
        sa.Column("reply", sa.Text(), nullable=False, server_default=""),
        sa.Column("questions", postgresql.JSONB(), nullable=False, server_default="[]"),
        sa.Column("trace", postgresql.JSONB(), nullable=False, server_default="[]"),
        sa.Column("usage", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("response_ids", postgresql.JSONB(), nullable=False, server_default="[]"),
        sa.Column("error_code", sa.String(64)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
        sa.UniqueConstraint("document_id", "request_token", name="uq_proposal_ai_request"),
        sa.CheckConstraint("status IN ('pending','completed','needs_input','failed')", name="ck_proposal_ai_status"),
        sa.CheckConstraint("(status IN ('pending','failed') AND resulting_revision IS NULL) OR (status IN ('completed','needs_input') AND resulting_revision IS NOT NULL)", name="ck_proposal_ai_result_state"),
        sa.ForeignKeyConstraint(["document_id", "owner_id"], ["proposal_documents.id", "proposal_documents.owner_id"], name="fk_proposal_ai_document_owner"),
        sa.ForeignKeyConstraint(["document_id", "expected_revision"], ["proposal_revisions.document_id", "proposal_revisions.revision"], name="fk_proposal_ai_source_revision"),
        sa.ForeignKeyConstraint(["document_id", "resulting_revision"], ["proposal_revisions.document_id", "proposal_revisions.revision"], name="fk_proposal_ai_result_revision"),
    )
    op.create_index("ix_proposal_ai_runs_document_id", "proposal_ai_runs", ["document_id"])
    op.create_index("uq_proposal_ai_pending", "proposal_ai_runs", ["document_id"], unique=True, postgresql_where=sa.text("status = 'pending'"))
    op.execute("""
    CREATE FUNCTION proposal_ai_finish_once() RETURNS trigger AS $$
    BEGIN
      IF TG_OP = 'UPDATE' AND OLD.status = 'pending' AND NEW.status = 'pending'
         AND (to_jsonb(NEW) - 'trace') IS NOT DISTINCT FROM (to_jsonb(OLD) - 'trace')
         AND jsonb_array_length(NEW.trace) = jsonb_array_length(OLD.trace) + 1
         AND (NEW.trace -> -1 ->> 'sequence')::integer = jsonb_array_length(NEW.trace)
         AND (SELECT COALESCE(jsonb_agg(item ORDER BY position), '[]'::jsonb)
              FROM jsonb_array_elements(NEW.trace) WITH ORDINALITY AS entries(item, position)
              WHERE position <= jsonb_array_length(OLD.trace)) = OLD.trace THEN
        RETURN NEW;
      END IF;
      IF TG_OP <> 'UPDATE' OR OLD.status <> 'pending' OR NEW.status = 'pending'
         OR (to_jsonb(NEW) - ARRAY['status','resulting_revision','reply','questions','trace','usage','response_ids','error_code','finished_at'])
            IS DISTINCT FROM
            (to_jsonb(OLD) - ARRAY['status','resulting_revision','reply','questions','trace','usage','response_ids','error_code','finished_at']) THEN
        RAISE EXCEPTION 'AI request identity and final receipts are immutable';
      END IF;
      RETURN NEW;
    END; $$ LANGUAGE plpgsql
    """)
    op.execute("CREATE TRIGGER proposal_ai_finish_once BEFORE UPDATE OR DELETE ON proposal_ai_runs FOR EACH ROW EXECUTE FUNCTION proposal_ai_finish_once()")
    op.execute("CREATE TRIGGER proposal_ai_no_truncate BEFORE TRUNCATE ON proposal_ai_runs FOR EACH STATEMENT EXECUTE FUNCTION proposal_revision_block_mutation()")


def downgrade():
    op.drop_table("proposal_ai_runs")
    op.execute("DROP FUNCTION proposal_ai_finish_once()")
