"""Minimal real CRM business tables inside the foundation suite's isolated schema."""

from sqlalchemy import text


async def business_tables(db):
    columns = {
        "clients": {
            "status": "TEXT",
            "client_category": "TEXT",
            "lost_reason": "TEXT",
            "total_revenue": "NUMERIC(10,2)",
            "total_jobs_count": "INT DEFAULT 0",
            "updated_at": "TIMESTAMPTZ DEFAULT NOW()",
        },
        "leads": {
            "status": "TEXT",
            "pipeline_stage": "TEXT",
            "client_id": "BIGINT",
            "estimated_value": "NUMERIC(10,2)",
            "updated_at": "TIMESTAMPTZ DEFAULT NOW()",
            **{
                name: "TIMESTAMPTZ"
                for name in (
                    "contract_signed_at",
                    "stage_entered_at",
                    "site_visit_scheduled_at",
                    "proposal_sent_at",
                    "follow_up_at",
                )
            },
        },
        "estimates": {
            "access_token": "TEXT",
            "job_id": "BIGINT",
            "signature_name": "TEXT",
            **{name: "TIMESTAMPTZ" for name in ("accepted_at", "sent_at", "viewed_at")},
        },
    }
    for table, fields in columns.items():
        for name, definition in fields.items():
            await db.execute(
                text(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {name} {definition}")
            )
    statements = (
        """CREATE TABLE jobs (id BIGSERIAL PRIMARY KEY, job_number TEXT, lead_id BIGINT,
            client_id BIGINT, estimate_id BIGINT, status TEXT, customer_name TEXT,
            customer_phone TEXT, customer_email TEXT, address TEXT, city TEXT, zip TEXT,
            service_type TEXT, contract_value NUMERIC(10,2), notes TEXT, created_by BIGINT)""",
        """CREATE TABLE invoices (id BIGSERIAL PRIMARY KEY, invoice_number TEXT,
            client_id BIGINT, job_id BIGINT, estimate_id BIGINT, status TEXT, amount NUMERIC(10,2),
            milestone_name TEXT,balance NUMERIC(10,2),due_date DATE,payment_terms TEXT,line_items JSONB,
            notes TEXT,subtotal_amount NUMERIC(10,2),discount_amount NUMERIC(10,2),tax_rate NUMERIC,
            tax_amount NUMERIC(10,2),deposit_amount NUMERIC(10,2),accepted_methods JSONB,payment_instructions TEXT)""",
        """CREATE TABLE payments (id BIGSERIAL PRIMARY KEY, invoice_id BIGINT,
            amount NUMERIC(10,2), status TEXT)""",
        """CREATE TABLE activities (id BIGSERIAL PRIMARY KEY,entity_type TEXT,entity_id BIGINT,
            client_id BIGINT,activity_type TEXT,title TEXT,description TEXT,performed_by TEXT,
            created_at TIMESTAMPTZ DEFAULT NOW())""",
        """CREATE TABLE tasks (id BIGSERIAL PRIMARY KEY,entity_type TEXT,entity_id BIGINT,
            client_id BIGINT,title TEXT,description TEXT,assigned_to_user_id BIGINT,
            created_by_user_id BIGINT,event_type TEXT,due_at TIMESTAMPTZ,priority TEXT,
            work_category TEXT,created_at TIMESTAMPTZ,completed_at TIMESTAMPTZ)""",
    )
    for statement in statements:
        await db.execute(text(statement))
