from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import text

from app.core.uow import UnitOfWork

PREFIX_MAP: dict[str, tuple[str, str, str]] = {
    # doc_type -> (prefix, sequence_name, fallback_table)
    "estimate": ("EST", "estimate_number_seq", "estimates"),
    "job": ("JOB", "job_number_seq", "jobs"),
    "contract": ("CON", "contract_number_seq", "contracts"),
    "invoice": ("INV", "invoice_number_seq", "invoices"),
    "inspection": ("INSP", "inspection_number_seq", "inspections"),
    "warranty": ("WAR", "warranty_number_seq", "warranties"),
}


async def next_document_number(uow: UnitOfWork, doc_type: str = "estimate") -> str:
    """
    Generates an atomic, collision-free sequential document number using PostgreSQL sequences.
    Example: EST-2026-0001
    """
    config = PREFIX_MAP.get(doc_type.lower())
    if config is None:
        message = f"Unsupported document type: {doc_type}"
        raise ValueError(message)
    prefix, seq_name, table_name = config
    number_column = f"{doc_type.lower()}_number"
    year = datetime.now(UTC).year

    # DDL is transactional. A process-global "initialized" flag can outlive a rollback
    # that removed the sequence. Check on each call and serialize initialization
    # across workers until the caller commits or rolls back.
    await uow.session.execute(
        text("SELECT pg_advisory_xact_lock(1718815600, hashtext(:sequence_name))"),
        {"sequence_name": seq_name},
    )
    await uow.session.execute(text(f"CREATE SEQUENCE IF NOT EXISTS {seq_name}"))
    # Preserve existing sequences; seed a new one above IDs AND imported document
    # numbers. Never reset a live sequence or reuse COUNT(*)-based identifiers.
    await uow.session.execute(
        text(f"""
            SELECT setval(
                '{seq_name}',
                GREATEST(
                    COALESCE((SELECT MAX(id) FROM {table_name}), 0) + 1,
                    COALESCE((SELECT MAX(substring({number_column} FROM :pattern)::bigint)
                              FROM {table_name}), 0) + 1,
                    1
                ),
                false
            )
            WHERE (SELECT last_value = 1 AND NOT is_called FROM {seq_name})
        """),
        {"pattern": f"^{prefix}-[0-9]{{4}}-([0-9]+)(-U)?$"},
    )
    result = await uow.session.execute(text(f"SELECT nextval('{seq_name}')"))
    seq_val = result.scalar_one()

    return f"{prefix}-{year}-{int(seq_val):04d}"
