"""0006_align_client_documents_schema

Revision ID: 0006
Revises: 0005
Create Date: 2026-10-22 04:30:00.000000

Aligns client_documents table across environments:
* Alters file_size column to TEXT (supports formatted size strings like '1.2 MB' and numeric sizes)
* Ensures file_url is nullable (mirrors models.ClientDocument and 0001_initial_schema)
* Ensures url and doc_type columns exist
* Ensures index on client_id exists
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    insp = Inspector.from_engine(conn)
    cols = {c["name"]: c for c in insp.get_columns("client_documents")} if insp.has_table("client_documents") else {}

    if "client_documents" in insp.get_table_names():
        # Alter file_size to TEXT if not already TEXT
        if "file_size" in cols and not isinstance(cols["file_size"]["type"], (sa.Text, sa.String)):
            op.execute("ALTER TABLE client_documents ALTER COLUMN file_size TYPE TEXT USING file_size::text")

        # Drop NOT NULL on file_url if present
        if "file_url" in cols and not cols["file_url"]["nullable"]:
            op.alter_column("client_documents", "file_url", nullable=True)

        # Add url column if missing
        if "url" not in cols:
            op.add_column("client_documents", sa.Column("url", sa.Text(), nullable=True))

        # Add doc_type column if missing
        if "doc_type" not in cols:
            op.add_column("client_documents", sa.Column("doc_type", sa.Text(), nullable=True))

        # Index on client_id
        indexes = {i["name"] for i in insp.get_indexes("client_documents")}
        if "ix_client_documents_client_id" not in indexes:
            op.create_index("ix_client_documents_client_id", "client_documents", ["client_id"])


def downgrade() -> None:
    pass
