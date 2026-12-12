"""Record Panther conversations, AI turns, private photos and capture events.

Revision ID: 0017
Revises: 0016
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    existing = set(inspector.get_table_names())

    if "panther_conversations" not in existing:
        op.create_table(
            "panther_conversations",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("token_hash", sa.String(64), nullable=False),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
            sa.Column("last_activity_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("ended_at", sa.DateTime(timezone=True)),
            sa.Column("end_reason", sa.String(64)),
            sa.Column("entry_page", sa.String(512), nullable=False),
            sa.Column("attribution", postgresql.JSONB(), nullable=False),
            sa.Column("lead_id", sa.BigInteger(), sa.ForeignKey("leads.id", ondelete="SET NULL")),
            sa.Column("lead_outcome", sa.String(32)),
            sa.Column("capture_failed_at", sa.DateTime(timezone=True)),
            sa.Column("blocked_at", sa.DateTime(timezone=True)),
        )
    op.create_index(
        "ix_panther_conversations_last_activity_at",
        "panther_conversations",
        ["last_activity_at"],
        if_not_exists=True,
    )
    op.create_index(
        "ix_panther_conversations_lead_id", "panther_conversations", ["lead_id"], if_not_exists=True
    )
    if "panther_turns" not in existing:
        op.create_table(
            "panther_turns",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column(
                "conversation_id",
                sa.Uuid(),
                sa.ForeignKey("panther_conversations.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("user_text", sa.Text(), nullable=False),
            sa.Column("request_hash", sa.String(64), nullable=False),
            sa.Column("assistant_text", sa.Text()),
            sa.Column("result", postgresql.JSONB()),
            sa.Column("lease_id", sa.Uuid(), nullable=False),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
            sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("completed_at", sa.DateTime(timezone=True)),
            sa.UniqueConstraint("conversation_id", "id"),
        )
    op.create_index(
        "ix_panther_turns_conversation_id", "panther_turns", ["conversation_id"], if_not_exists=True
    )
    if "panther_attachments" not in existing:
        op.create_table(
            "panther_attachments",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column(
                "turn_id",
                sa.Uuid(),
                sa.ForeignKey("panther_turns.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("content_type", sa.String(32), nullable=False),
            sa.Column("content", sa.LargeBinary(), nullable=False),
        )
    op.create_index(
        "ix_panther_attachments_turn_id", "panther_attachments", ["turn_id"], if_not_exists=True
    )
    if "panther_events" not in existing:
        op.create_table(
            "panther_events",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column(
                "conversation_id",
                sa.Uuid(),
                sa.ForeignKey("panther_conversations.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("kind", sa.String(32), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
    op.create_index(
        "ix_panther_events_conversation_id",
        "panther_events",
        ["conversation_id"],
        if_not_exists=True,
    )


def downgrade():
    for table in (
        "panther_events",
        "panther_attachments",
        "panther_turns",
        "panther_conversations",
    ):
        op.drop_table(table)
