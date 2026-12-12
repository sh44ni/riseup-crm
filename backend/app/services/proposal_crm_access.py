"""Module, record and linked-identity checks at the canonical/CRM boundary."""

from fastapi import HTTPException
from sqlalchemy import select, text

from app.core.permissions import (
    AuthUser,
    check_resource_access,
    get_user_effective_permissions,
    has_permission,
)
from app.models.proposal_document import ProposalEstimateLink, ProposalRecord


def human_actor_id(user):
    identifier = user.get("id")
    if user.get("is_api_key") or user.get("kind") == "api_key" or not str(identifier).isdigit():
        raise HTTPException(403, "A signed-in staff member is required for proposal editing")
    return int(identifier)


async def authorized_proposal(db, document_id, user, permission="estimates:view"):
    if not has_permission(user, permission):
        raise HTTPException(403, "Insufficient estimate permissions")
    row = (
        (
            await db.execute(
                select(
                    ProposalRecord.owner_id,
                    ProposalRecord.lead_id,
                    ProposalEstimateLink.estimate_id,
                )
                .join(ProposalEstimateLink, ProposalEstimateLink.document_id == ProposalRecord.id)
                .where(ProposalRecord.id == document_id)
            )
        )
        .mappings()
        .first()
    )
    if row is None:
        raise HTTPException(404, "Proposal not found")
    assigned = None
    if row["lead_id"] is not None:
        assigned = await db.scalar(
            text("SELECT assigned_to_user_id FROM leads WHERE id=:id"), {"id": row["lead_id"]}
        )
    if not check_resource_access(
        user, permission, creator_id=row["owner_id"], assigned_id=assigned
    ):
        raise HTTPException(404, "Proposal not found")
    if permission == "estimates:create":
        status = await db.scalar(
            text("SELECT status FROM estimates WHERE id=:id"), {"id": row["estimate_id"]}
        )
        if status in {"accepted", "approved"}:
            raise HTTPException(
                409, "Accepted proposals are immutable. Create a new proposal for revised work."
            )
    return row


async def linked_identity(db, customer, property_snapshot, user):
    result, address = customer.model_copy(deep=True), property_snapshot.model_copy(deep=True)
    lead = client = None
    if result.leadId:
        lead = (
            (await db.execute(text("SELECT * FROM leads WHERE id=:id"), {"id": result.leadId}))
            .mappings()
            .first()
        )
        if lead is None or not check_resource_access(
            user,
            "leads:view",
            creator_id=lead.get("created_by_user_id"),
            assigned_id=lead.get("assigned_to_user_id"),
        ):
            raise HTTPException(404, "Linked lead not found")
        if result.clientId is not None and lead.get("client_id") != result.clientId:
            raise HTTPException(422, "Lead and customer associations are inconsistent")
        result.clientId = lead.get("client_id")
    if result.clientId:
        client = (
            (await db.execute(text("SELECT * FROM clients WHERE id=:id"), {"id": result.clientId}))
            .mappings()
            .first()
        )
        if client is None or not check_resource_access(
            user,
            "clients:view",
            creator_id=client.get("acquired_by_user_id"),
            assigned_id=client.get("assigned_to_user_id"),
        ):
            raise HTTPException(404, "Linked customer not found")
    source = lead if lead is not None else client
    if source is not None:
        result.name, result.email, result.phone = (
            str(source.get(field) or "") for field in ("full_name", "email", "phone")
        )
        address.address, address.city, address.postalCode = (
            str(source.get(field) or "") for field in ("address", "city", "zip")
        )
    return result, address


def guard_editor_snapshot(current, proposed, user, *, trusted_revision=False):
    if proposed.id != current.id or proposed.brand != current.brand:
        raise HTTPException(422, "Proposal identity and pinned branding cannot be replaced")
    if (proposed.customer.clientId, proposed.customer.leadId) != (
        current.customer.clientId,
        current.customer.leadId,
    ):
        raise HTTPException(422, "Use an authorized CRM selection to change customer links")
    if (
        (current.customer.clientId or current.customer.leadId)
        and proposed.customer != current.customer
        and not trusted_revision
    ):
        raise HTTPException(422, "Edit linked contact details in the CRM customer record")
    if (
        proposed.company != current.company
        and not has_permission(user, "settings:edit")
        and not trusted_revision
    ):
        raise HTTPException(403, "Company snapshot changes require settings permission")


async def refresh_proposal_actor(db, user):
    """Read active status and current permissions again after lengthy rendering/model I/O."""
    identifier = human_actor_id(user)
    row = (
        (
            await db.execute(
                text("SELECT id,name,email,role,status FROM users WHERE id=:id"), {"id": identifier}
            )
        )
        .mappings()
        .first()
    )
    if row is None or row["status"] != "active":
        raise HTTPException(403, "Proposal editing access changed")
    permissions, protected = await get_user_effective_permissions(db, identifier)
    if row["role"] == "owner":
        permissions["*"] = "all"
    return AuthUser(
        id=identifier,
        name=row["name"],
        email=row["email"],
        role=row["role"],
        permissions=permissions,
        is_protected_owner=protected,
    )
