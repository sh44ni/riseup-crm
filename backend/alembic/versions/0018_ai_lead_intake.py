"""Durable silent lead screening; additive only."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    existing_tables = set(inspector.get_table_names())

    if "lead_intakes" not in existing_tables:
        op.create_table(
            "lead_intakes",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("submission_key", sa.String(128), nullable=False, unique=True),
            sa.Column("request_hash", sa.String(64), nullable=False),
            sa.Column("kind", sa.String(16), nullable=False),
            sa.Column("payload", pg.JSONB(), nullable=False),
            sa.Column("context", pg.JSONB(), nullable=False),
            sa.Column(
                "conversation_id",
                sa.Uuid(),
                sa.ForeignKey("panther_conversations.id", ondelete="SET NULL"),
            ),
            sa.Column("state", sa.String(20), nullable=False, server_default="received"),
            sa.Column("reason_code", sa.String(40)),
            sa.Column("reason", sa.Text()),
            sa.Column("model", sa.String(128)),
            sa.Column("review_required", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("lease_id", sa.Uuid()),
            sa.Column("lease_until", sa.DateTime(timezone=True)),
            sa.Column(
                "next_attempt_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column("lead_id", sa.BigInteger(), sa.ForeignKey("leads.id", ondelete="SET NULL")),
            sa.Column(
                "spam_attempt_id",
                sa.BigInteger(),
                sa.ForeignKey("spam_attempts.id", ondelete="SET NULL"),
            ),
            sa.Column("is_merged", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column(
                "notification_state", sa.String(16), nullable=False, server_default="not_required"
            ),
            sa.Column("notification_payload", pg.JSONB()),
            sa.Column("notification_lease", sa.Uuid()),
            sa.Column("notification_until", sa.DateTime(timezone=True)),
            sa.Column("notification_attempts", sa.Integer(), nullable=False, server_default="0"),
            sa.Column(
                "notification_retry_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column(
                "restored_by_user_id",
                sa.BigInteger(),
                sa.ForeignKey("users.id", ondelete="SET NULL"),
            ),
            sa.Column("restored_at", sa.DateTime(timezone=True)),
        )
    op.create_index(
        "ix_lead_intakes_queue", "lead_intakes", ["state", "next_attempt_at"], if_not_exists=True
    )
    op.create_index(
        "ix_lead_intakes_hash_created",
        "lead_intakes",
        ["request_hash", "created_at"],
        if_not_exists=True,
    )
    op.create_index(
        "ix_lead_intakes_conversation", "lead_intakes", ["conversation_id"], if_not_exists=True
    )
    op.create_index("ix_lead_intakes_created", "lead_intakes", ["created_at"], if_not_exists=True)

    lead_cols = {c["name"] for c in inspector.get_columns("leads")}
    if "ai_review_status" not in lead_cols:
        op.add_column("leads", sa.Column("ai_review_status", sa.String(32)))
    if "ai_review_reason" not in lead_cols:
        op.add_column("leads", sa.Column("ai_review_reason", sa.Text()))


def downgrade():
    op.drop_column("leads", "ai_review_reason")
    op.drop_column("leads", "ai_review_status")
    op.drop_table("lead_intakes")
