"""Keep contextual editor selection with durable assistant reservations.

Revision ID: 0010
Revises: 0009
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "proposal_ai_runs",
        sa.Column(
            "request_context",
            postgresql.JSONB(),
            nullable=False,
            server_default="{}",
        ),
    )


def downgrade():
    op.drop_column("proposal_ai_runs", "request_context")
