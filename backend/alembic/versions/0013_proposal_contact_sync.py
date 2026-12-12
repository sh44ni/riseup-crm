"""Audit automatic CRM contact propagation without impersonating a human author.

Revision ID: 0013
Revises: 0012
"""

from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade():
    op.drop_constraint("ck_proposal_actor_kind", "proposal_revisions", type_="check")
    op.alter_column("proposal_revisions", "actor_id", nullable=True)
    op.create_check_constraint(
        "ck_proposal_actor_kind",
        "proposal_revisions",
        "actor_kind IN ('manual','ai','restore','sync')",
    )
    op.create_check_constraint(
        "ck_proposal_actor_identity",
        "proposal_revisions",
        "actor_id IS NOT NULL OR actor_kind = 'sync'",
    )


def downgrade():
    op.execute("""DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM proposal_revisions WHERE actor_kind='sync') THEN
            RAISE EXCEPTION 'Retain CRM synchronization history; use the feature flag for rollback';
        END IF;
    END $$""")
    op.drop_constraint("ck_proposal_actor_identity", "proposal_revisions", type_="check")
    op.drop_constraint("ck_proposal_actor_kind", "proposal_revisions", type_="check")
    op.alter_column("proposal_revisions", "actor_id", nullable=False)
    op.create_check_constraint(
        "ck_proposal_actor_kind", "proposal_revisions", "actor_kind IN ('manual','ai','restore')"
    )
