"""Add UTM, click-id, visitor/session, and channel attribution columns.

Revision ID: 0016
Revises: 0015
"""

import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector

from alembic import op

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None

ANALYTICS_EVENT_COLUMNS: tuple[tuple[str, sa.types.TypeEngine], ...] = (
    ("utm_content", sa.String(128)),
    ("utm_term", sa.String(128)),
    ("click_id", sa.String(128)),
    ("landing_page", sa.String(512)),
)

LEAD_COLUMNS: tuple[tuple[str, sa.types.TypeEngine], ...] = (
    ("visitor_id", sa.String(64)),
    ("session_id", sa.String(64)),
    ("utm_source", sa.String(128)),
    ("utm_medium", sa.String(128)),
    ("utm_campaign", sa.String(128)),
    ("utm_content", sa.String(128)),
    ("utm_term", sa.String(128)),
    ("first_touch_source", sa.String(128)),
    ("first_touch_campaign", sa.String(128)),
    ("landing_page", sa.String(512)),
    ("attributed_channel", sa.String(64)),
)

INDEX_SPECS: tuple[tuple[str, str, list[str]], ...] = (
    ("ix_analytics_events_click_id", "analytics_events", ["click_id"]),
    ("ix_leads_attributed_channel", "leads", ["attributed_channel"]),
    ("ix_leads_visitor_id", "leads", ["visitor_id"]),
    ("ix_leads_session_id", "leads", ["session_id"]),
)


def _add_missing_columns(
    inspector: Inspector,
    table_name: str,
    columns: tuple[tuple[str, sa.types.TypeEngine], ...],
) -> None:
    if not inspector.has_table(table_name):
        return
    existing = {col["name"] for col in inspector.get_columns(table_name)}
    for col_name, col_type in columns:
        if col_name not in existing:
            op.add_column(table_name, sa.Column(col_name, col_type, nullable=True))


def _drop_existing_columns(
    inspector: Inspector,
    table_name: str,
    columns: tuple[tuple[str, sa.types.TypeEngine], ...],
) -> None:
    if not inspector.has_table(table_name):
        return
    existing = {col["name"] for col in inspector.get_columns(table_name)}
    for col_name, _ in reversed(columns):
        if col_name in existing:
            op.drop_column(table_name, col_name)


def upgrade() -> None:
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)

    _add_missing_columns(inspector, "analytics_events", ANALYTICS_EVENT_COLUMNS)
    _add_missing_columns(inspector, "leads", LEAD_COLUMNS)

    for index_name, table_name, cols in INDEX_SPECS:
        if inspector.has_table(table_name):
            op.create_index(index_name, table_name, cols, if_not_exists=True)


def downgrade() -> None:
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)

    for index_name, table_name, _ in reversed(INDEX_SPECS):
        if inspector.has_table(table_name):
            op.drop_index(index_name, table_name=table_name, if_exists=True)

    _drop_existing_columns(inspector, "leads", LEAD_COLUMNS)
    _drop_existing_columns(inspector, "analytics_events", ANALYTICS_EVENT_COLUMNS)
