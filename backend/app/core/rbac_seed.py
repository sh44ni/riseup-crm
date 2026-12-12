"""
System RBAC permission catalog and idempotent database seeding.
Extracted from `app/core/permissions.py` for modularity.
"""
from typing import Any

from sqlalchemy import text

SYSTEM_PERMISSIONS = [
    # Leads
    ("leads.view", "leads", "view", "View CRM leads"),
    ("leads.create", "leads", "create", "Create new leads"),
    ("leads.edit", "leads", "edit", "Edit lead details"),
    ("leads.delete", "leads", "delete", "Delete leads"),
    ("leads.claim", "leads", "claim", "Claim unassigned leads"),
    ("leads.reassign", "leads", "reassign", "Reassign leads to other team members"),
    # Clients
    ("clients.view", "clients", "view", "View CRM clients"),
    ("clients.create", "clients", "create", "Create new clients"),
    ("clients.edit", "clients", "edit", "Edit client details"),
    ("clients.delete", "clients", "delete", "Delete clients"),
    # Pipeline
    ("pipeline.view", "pipeline", "view", "View sales pipeline Kanban and analytics"),
    ("pipeline.advance_stage", "pipeline", "advance_stage", "Move deals between pipeline stages"),
    ("pipeline.override_gate", "pipeline", "override_gate", "Override automated stage transition gates"),
    # Estimates
    ("estimates.view", "estimates", "view", "View roofing estimates"),
    ("estimates.create", "estimates", "create", "Create estimates"),
    ("estimates.send", "estimates", "send", "Send estimates to clients"),
    ("estimates.edit_pricing_templates", "estimates", "edit_pricing_templates", "Modify pricing calculators and cost catalogs"),
    # Contracts
    ("contracts.view", "contracts", "view", "View contracts"),
    ("contracts.edit", "contracts", "edit", "Edit contract drafts and see signing links"),
    ("contracts.void", "contracts", "void", "Void or cancel contracts"),
    # Jobs
    ("jobs.view", "jobs", "view", "View jobs and dispatching"),
    ("jobs.edit", "jobs", "edit", "Edit job schedules and assignments"),
    ("jobs.mark_complete", "jobs", "mark_complete", "Mark jobs completed"),
    # Calendar
    ("calendar.view", "calendar", "view", "View schedule and calendar"),
    ("calendar.create_event", "calendar", "create_event", "Schedule site visits and meetings"),
    ("calendar.view_others", "calendar", "view_others", "View other team members' calendars"),
    # Tasks & Follow-ups
    ("tasks.view", "tasks", "view", "View team and personal tasks"),
    ("tasks.create", "tasks", "create", "Create tasks and follow-ups"),
    ("tasks.edit", "tasks", "edit", "Edit and complete tasks"),
    ("tasks.delete", "tasks", "delete", "Delete tasks"),
    # Inspections
    ("inspections.view", "inspections", "view", "View roof inspections"),
    ("inspections.create", "inspections", "create", "Create and log roof inspections"),
    ("inspections.edit_checklist_templates", "inspections", "edit_checklist_templates", "Edit inspection checklists"),
    # Finances
    ("finances.view", "finances", "view", "View company finances, job margins, and revenue"),
    ("finances.edit", "finances", "edit", "Record payments and edit invoices"),
    # Reports & Warranties
    ("reports.view", "reports", "view", "View executive reporting and KPI trends"),
    ("warranties.view", "warranties", "view", "View warranty certificates"),
    ("warranties.create", "warranties", "create", "Issue warranties"),
    ("warranties.issue", "warranties", "issue", "Issue and send official warranty certificates"),
    ("warranties.edit", "warranties", "edit", "Edit warranty terms"),
    # Estimator Settings
    ("estimator_settings.view", "estimator_settings", "view", "View estimator configuration"),
    ("estimator_settings.edit", "estimator_settings", "edit", "Update cost baselines and square footage formulas"),
    # Roles & Users
    ("roles.view", "roles", "view", "View system roles and matrix"),
    ("roles.create", "roles", "create", "Create new custom roles"),
    ("roles.edit", "roles", "edit", "Modify role permissions and scopes"),
    ("roles.delete", "roles", "delete", "Delete custom roles"),
    ("roles.assign_permissions", "roles", "assign_permissions", "Assign granular permissions to roles"),
    ("users.view", "users", "view", "View team members"),
    ("users.invite", "users", "invite", "Invite new team members"),
    ("users.deactivate", "users", "deactivate", "Deactivate users"),
    ("users.assign_roles", "users", "assign_roles", "Assign roles to users"),
    # Content & Settings Management
    ("settings.edit", "settings", "edit", "Edit CRM appearance settings (banners, quotes, templates)"),
    # Audit
    ("activity.view", "activity", "view", "View the employee activity audit log (who changed what, and when)"),
]


async def seed_system_rbac(conn: Any) -> None:
    """Idempotently seeds all system permissions and ensures the default Owner role exists."""
    for key, resource, action, description in SYSTEM_PERMISSIONS:
        inserted_id = (await conn.execute(
            text("""
                INSERT INTO permissions (key, resource, action, description)
                VALUES (:k, :r, :a, :d)
                ON CONFLICT (key) DO NOTHING
                RETURNING id
            """),
            {"k": key, "r": resource, "a": action, "d": description},
        )).scalar_one_or_none()

        if key == "contracts.edit" and inserted_id is not None:
            await conn.execute(
                text("""
                    INSERT INTO role_permissions (role_id, permission_id, scope)
                    SELECT rp.role_id, :new_id, 'all'
                    FROM role_permissions rp
                    JOIN permissions p ON p.id = rp.permission_id
                    WHERE p.key = 'contracts.view'
                    ON CONFLICT (role_id, permission_id) DO NOTHING
                """),
                {"new_id": inserted_id},
            )

    await conn.execute(text("""
        INSERT INTO roles (name, description, is_protected, signature_access, created_at, updated_at)
        VALUES ('Owner', 'Executive owner with unrestricted access across all systems', true, 'edit', NOW(), NOW())
        ON CONFLICT (name) DO UPDATE SET is_protected = true, signature_access = 'edit'
    """))

    await conn.execute(text("""
        INSERT INTO roles (name, description, is_protected, signature_access, created_at, updated_at)
        VALUES ('Administrator', 'System administrator with elevated operational privileges', true, 'edit', NOW(), NOW())
        ON CONFLICT (name) DO UPDATE SET is_protected = true
    """))

    await conn.execute(text("""
        INSERT INTO roles (name, description, is_protected, signature_access, created_at, updated_at)
        VALUES ('Warranty Issuer', 'Authorized representative permitted to issue and sign official client warranty certificates', false, 'none', NOW(), NOW())
        ON CONFLICT (name) DO NOTHING
    """))

    warranty_role_id = (await conn.execute(text("SELECT id FROM roles WHERE name = 'Warranty Issuer'"))).scalar()
    if warranty_role_id:
        await conn.execute(text("""
            INSERT INTO role_permissions (role_id, permission_id, scope)
            SELECT :rid, p.id, 'all'
            FROM permissions p
            WHERE p.key IN ('clients.view', 'warranties.view', 'warranties.create', 'warranties.issue', 'warranties.edit')
            ON CONFLICT (role_id, permission_id) DO NOTHING
        """), {"rid": warranty_role_id})

    admin_role_id = (await conn.execute(text("SELECT id FROM roles WHERE name = 'Administrator'"))).scalar()
    if admin_role_id:
        await conn.execute(text("""
            INSERT INTO role_permissions (role_id, permission_id, scope)
            SELECT :rid, p.id, 'all'
            FROM permissions p
            ON CONFLICT (role_id, permission_id) DO NOTHING
        """), {"rid": admin_role_id})

    owner_user = (await conn.execute(text("SELECT id FROM users WHERE role = 'owner' ORDER BY id ASC LIMIT 1"))).mappings().first()
    owner_role = (await conn.execute(text("SELECT id FROM roles WHERE name = 'Owner' LIMIT 1"))).mappings().first()
    if owner_user and owner_role:
        await conn.execute(
            text("""
                INSERT INTO user_roles (user_id, role_id, assigned_at)
                VALUES (:uid, :rid, NOW())
                ON CONFLICT (user_id, role_id) DO NOTHING
            """),
            {"uid": owner_user["id"], "rid": owner_role["id"]},
        )
