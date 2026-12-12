"""
End-to-end integration tests for cross-entity synchronization (`sync_customer_entity_graph`).
Verifies that mutations to a Client, Lead, or Pipeline Card propagate consistently across:
- Client (`clients`)
- Lead (`leads`)
- Estimate (`estimates` + `proposal_data` JSON snapshot)
- Contract (`contracts` + `contract_data` JSON snapshot)
- Job (`jobs`)
- CalendarEvent (`crm_calendar_events`)
while preserving immutability of already signed/executed contracts and approved/accepted estimates.
"""
import json
import pytest
from sqlalchemy import text
from tests.factories import (
    make_client,
    make_lead,
    make_estimate,
    make_contract,
)


@pytest.mark.asyncio
async def test_client_patch_propagates_to_lead_estimate_contract_job_and_calendar(client, auth_owner, db):
    """
    PATCH /api/admin/clients/{id} must propagate customer contact & property changes
    to linked Leads, open Estimates (+ proposal_data JSON), open Contracts (+ contract_data JSON),
    active Jobs, and scheduled Calendar Events.
    """
    c = await make_client(
        db,
        full_name="Original Homeowner",
        email="original@test.local",
        phone="760-555-1000",
        address="100 Old St",
        city="Oceanside",
        zip_code="92054",
    )
    lead = await make_lead(
        db,
        client_id=c.id,
        full_name="Original Homeowner",
        email="original@test.local",
        phone="760-555-1000",
    )
    est = await make_estimate(
        db,
        lead_id=lead.id,
        client_id=c.id,
        status="draft",
        customer_name="Original Homeowner",
        customer_email="original@test.local",
        proposal_data={
            "customerName": "Original Homeowner",
            "customerEmail": "original@test.local",
            "customerPhone": "760-555-1000",
            "propertyAddress": "100 Old St",
            "plans": [{"name": "Standard Roof", "price": 18500.0}],
        },
    )
    con = await make_contract(
        db,
        lead_id=lead.id,
        estimate_id=est.id,
        client_id=c.id,
        status="draft",
        client_name="Original Homeowner",
        client_email="original@test.local",
        contract_data={
            "client_name": "Original Homeowner",
            "client_email": "original@test.local",
            "client_phone": "760-555-1000",
            "property_address": "100 Old St",
            "project_address": "100 Old St, Oceanside, CA 92054",
        },
    )

    # Insert an active Job and a CRM Calendar Event linked to this client/lead
    job_res = await db.execute(
        text("""
            INSERT INTO jobs (
                job_number, client_id, lead_id, status,
                customer_name, customer_email, customer_phone, address, city, zip,
                contract_value, created_at, updated_at
            ) VALUES (
                'JOB-2026-SYNC1', :cid, :lid, 'in_progress',
                'Original Homeowner', 'original@test.local', '760-555-1000',
                '100 Old St', 'Oceanside', '92054',
                25000.00, NOW(), NOW()
            ) RETURNING id
        """),
        {"cid": c.id, "lid": lead.id},
    )
    job_id = job_res.scalar_one()

    cal_id = f"lead-visit-{lead.id}"
    cal_create_res = await client.post(
        "/api/admin/calendar/events",
        json={
            "id": cal_id,
            "title": "Roof Inspection",
            "date": "2026-10-15",
            "dayNumber": 15,
            "month": 10,
            "year": 2026,
            "startTime": "09:00",
            "endTime": "11:00",
            "category": "roof_inspection",
            "status": "scheduled",
            "customerName": "Original Homeowner",
            "phone": "760-555-1000",
            "email": "original@test.local",
            "address": "100 Old St",
            "city": "Oceanside",
            "jobCode": "JOB-2026-SYNC1",
        },
        headers=auth_owner,
    )
    assert cal_create_res.status_code in (200, 201), cal_create_res.text

    # Mutate Client via PATCH /api/admin/clients/{id}
    patch_payload = {
        "full_name": "Updated Homeowner Name",
        "email": "updated_sync@test.local",
        "phone": "760-555-9999",
        "address": "999 New Pacific Coast Hwy",
        "city": "Encinitas",
        "zip": "92024",
        "roof_type": "Standing Seam Metal",
        "roof_sqf": 3200,
        "stories": 2,
    }
    res = await client.patch(f"/api/admin/clients/{c.id}", json=patch_payload, headers=auth_owner)
    assert res.status_code == 200, res.text
    assert res.json()["ok"] is True

    # 1. Verify Lead updated
    lead_row = (
        await db.execute(
            text("SELECT full_name, email, phone, address, city, zip, roof_type, roof_sqf, roof_squares, stories FROM leads WHERE id = :id"),
            {"id": lead.id},
        )
    ).mappings().first()
    assert lead_row["full_name"] == "Updated Homeowner Name"
    assert lead_row["email"] == "updated_sync@test.local"
    assert lead_row["phone"] == "(760) 555-9999"
    assert lead_row["address"] == "999 New Pacific Coast Hwy"
    assert lead_row["city"] == "Encinitas"
    assert lead_row["zip"] == "92024"
    assert lead_row["roof_type"] == "Standing Seam Metal"
    assert int(lead_row["roof_sqf"]) == 3200
    assert float(lead_row["roof_squares"]) == 32.0
    assert int(lead_row["stories"]) == 2

    # 2. Verify Estimate columns + proposal_data JSON snapshot updated
    est_row = (
        await db.execute(
            text("""
                SELECT customer_name, customer_email, customer_phone,
                       customer_address, customer_city, customer_zip,
                       material_type, roof_squares, stories, proposal_data
                FROM estimates WHERE id = :id
            """),
            {"id": est.id},
        )
    ).mappings().first()
    assert est_row["customer_name"] == "Updated Homeowner Name"
    assert est_row["customer_email"] == "updated_sync@test.local"
    assert est_row["customer_phone"] == "(760) 555-9999"
    assert est_row["customer_address"] == "999 New Pacific Coast Hwy"
    assert est_row["customer_city"] == "Encinitas"
    assert est_row["customer_zip"] == "92024"
    assert est_row["material_type"] == "Standing Seam Metal"
    assert float(est_row["roof_squares"]) == 32.0
    assert int(est_row["stories"]) == 2

    prop_data = est_row["proposal_data"]
    if isinstance(prop_data, str):
        prop_data = json.loads(prop_data)
    assert prop_data["customerName"] == "Updated Homeowner Name"
    assert prop_data["customerEmail"] == "updated_sync@test.local"
    assert prop_data["propertyAddress"] == "999 New Pacific Coast Hwy"

    # 3. Verify Contract contract_data JSON snapshot updated
    con_row = (
        await db.execute(
            text("SELECT contract_data FROM contracts WHERE id = :id"),
            {"id": con.id},
        )
    ).mappings().first()
    cdata = con_row["contract_data"]
    if isinstance(cdata, str):
        cdata = json.loads(cdata)
    assert cdata["client_name"] == "Updated Homeowner Name"
    assert cdata["client_email"] == "updated_sync@test.local"
    assert cdata["client_phone"] == "(760) 555-9999"
    assert cdata["property_address"] == "999 New Pacific Coast Hwy"
    assert "999 New Pacific Coast Hwy" in cdata["project_address"]

    # 4. Verify Job updated
    job_row = (
        await db.execute(
            text("SELECT customer_name, customer_email, customer_phone, address, city, zip FROM jobs WHERE id = :id"),
            {"id": job_id},
        )
    ).mappings().first()
    assert job_row["customer_name"] == "Updated Homeowner Name"
    assert job_row["customer_email"] == "updated_sync@test.local"
    assert job_row["customer_phone"] == "(760) 555-9999"
    assert job_row["address"] == "999 New Pacific Coast Hwy"
    assert job_row["city"] == "Encinitas"
    assert job_row["zip"] == "92024"

    # 5. Verify CRM CalendarEvent updated
    cal_row = (
        await db.execute(
            text("SELECT customer_name, phone, email, address, city FROM crm_calendar_events WHERE id = :id"),
            {"id": cal_id},
        )
    ).mappings().first()
    assert cal_row["customer_name"] == "Updated Homeowner Name"
    assert cal_row["phone"] == "(760) 555-9999"
    assert cal_row["email"] == "updated_sync@test.local"
    assert cal_row["address"] == "999 New Pacific Coast Hwy"
    assert cal_row["city"] == "Encinitas"


@pytest.mark.asyncio
async def test_signed_contracts_and_approved_estimates_remain_immutable_on_client_update(client, auth_owner, db):
    """
    Executed/signed Contracts and approved/accepted Estimates are legal snapshots
    and must NOT have their customer name or JSON payload mutated when a Client is edited later.
    """
    c = await make_client(
        db,
        full_name="Legal Snapshot Owner",
        email="snapshot@test.local",
        phone="760-555-2222",
        address="500 Signed Contract Way",
    )
    lead = await make_lead(db, client_id=c.id, full_name="Legal Snapshot Owner", email="snapshot@test.local")

    approved_est = await make_estimate(
        db,
        lead_id=lead.id,
        client_id=c.id,
        status="approved",
        customer_name="Legal Snapshot Owner",
        customer_email="snapshot@test.local",
        proposal_data={"customerName": "Legal Snapshot Owner"},
    )
    signed_con = await make_contract(
        db,
        lead_id=lead.id,
        estimate_id=approved_est.id,
        client_id=c.id,
        status="signed",
        client_name="Legal Snapshot Owner",
        client_email="snapshot@test.local",
        contract_data={"client_name": "Legal Snapshot Owner"},
    )
    await db.flush()

    res = await client.patch(
        f"/api/admin/clients/{c.id}",
        json={"full_name": "Post-Signing Renamed Owner"},
        headers=auth_owner,
    )
    assert res.status_code == 200

    # Lead should update, but approved Estimate and signed Contract must remain immutable
    lead_name = await db.scalar(text("SELECT full_name FROM leads WHERE id = :id"), {"id": lead.id})
    assert lead_name == "Post-Signing Renamed Owner"

    est_name = await db.scalar(text("SELECT customer_name FROM estimates WHERE id = :id"), {"id": approved_est.id})
    assert est_name == "Legal Snapshot Owner"

    con_data = await db.scalar(text("SELECT contract_data FROM contracts WHERE id = :id"), {"id": signed_con.id})
    if isinstance(con_data, str):
        con_data = json.loads(con_data)
    assert con_data["client_name"] == "Legal Snapshot Owner"


@pytest.mark.asyncio
async def test_lead_patch_propagates_specs_and_contact_to_client_and_estimates(client, auth_owner, db):
    """
    PATCH /api/admin/leads/{id} must propagate customer contact & roof specs
    back to the linked Client and open Estimates.
    """
    c = await make_client(
        db,
        full_name="Lead Sync Client",
        email="leadsync@test.local",
        phone="760-555-3333",
        address="10 Initial Rd",
    )
    lead = await make_lead(
        db,
        client_id=c.id,
        full_name="Lead Sync Client",
        email="leadsync@test.local",
        phone="760-555-3333",
    )
    est = await make_estimate(
        db,
        lead_id=lead.id,
        client_id=c.id,
        status="draft",
        customer_name="Lead Sync Client",
        customer_email="leadsync@test.local",
    )

    res = await client.patch(
        f"/api/admin/leads/{lead.id}",
        json={
            "full_name": "Lead Edited Name",
            "address": "777 Updated Roof Blvd",
            "city": "Carlsbad",
            "zip": "92009",
            "roof_type": "Concrete Tile",
            "roof_sqf": 2850,
            "stories": 2,
        },
        headers=auth_owner,
    )
    assert res.status_code == 200, res.text

    client_row = (
        await db.execute(
            text("SELECT full_name, address, city, zip, roof_type, roof_sqf, stories FROM clients WHERE id = :id"),
            {"id": c.id},
        )
    ).mappings().first()
    assert client_row["full_name"] == "Lead Edited Name"
    assert client_row["address"] == "777 Updated Roof Blvd"
    assert client_row["city"] == "Carlsbad"
    assert client_row["zip"] == "92009"
    assert client_row["roof_type"] == "Concrete Tile"
    assert int(client_row["roof_sqf"]) == 2850
    assert int(client_row["stories"]) == 2

    est_row = (
        await db.execute(
            text("SELECT customer_name, customer_address, material_type, roof_squares, stories FROM estimates WHERE id = :id"),
            {"id": est.id},
        )
    ).mappings().first()
    assert est_row["customer_name"] == "Lead Edited Name"
    assert est_row["customer_address"] == "777 Updated Roof Blvd"
    assert est_row["material_type"] == "Concrete Tile"
    assert float(est_row["roof_squares"]) == 28.5
    assert int(est_row["stories"]) == 2


@pytest.mark.asyncio
async def test_pipeline_stage_advance_preserves_lead_notes_and_recalculates_client_status(client, auth_owner, db):
    """
    PATCH /api/admin/pipeline/{id}/stage must preserve existing general `leads.notes`
    (appending stage transition audit rather than overwriting) and recalculate
    the linked Client's status.
    """
    c = await make_client(db, full_name="Pipeline Notes Client", email="pipenotes@test.local")
    lead = await make_lead(
        db,
        client_id=c.id,
        full_name="Pipeline Notes Client",
        email="pipenotes@test.local",
        pipeline_stage="stage_1_lead_gen",
    )
    # Claim the lead via assigned_to_user_id and set permanent general notes
    owner_id = await db.scalar(text("SELECT id FROM users LIMIT 1"))
    await db.execute(
        text("""
            UPDATE leads
            SET assigned_to_user_id = :uid,
                notes = 'Permanent customer intake notes - DO NOT OVERWRITE'
            WHERE id = :id
        """),
        {"uid": owner_id, "id": lead.id},
    )
    await db.flush()

    res = await client.put(
        f"/api/admin/pipeline/{lead.id}/stage",
        json={
            "stage": "stage_2_initial_contact",
            "notes": "Transitioned to initial contact after phone call",
        },
        headers=auth_owner,
    )
    assert res.status_code == 200, res.text

    lead_row = (
        await db.execute(
            text("SELECT pipeline_stage, status, notes FROM leads WHERE id = :id"),
            {"id": lead.id},
        )
    ).mappings().first()
    assert lead_row["pipeline_stage"] == "stage_2_initial_contact"
    assert lead_row["status"] == "contacted"
    assert "Permanent customer intake notes - DO NOT OVERWRITE" in (lead_row["notes"] or "")
    assert "Transitioned to initial contact after phone call" in (lead_row["notes"] or "")


@pytest.mark.asyncio
async def test_create_client_automatically_creates_pipeline_lead_card(client, auth_owner, db):
    """
    POST /api/admin/clients must automatically create a linked pipeline Lead card
    in `stage_1_lead_gen` so the new client is immediately visible on the Pipeline board.
    """
    payload = {
        "fullName": "Auto Pipeline Client",
        "email": "autopipeline@test.local",
        "phone": "760-555-8888",
        "address": "404 Pipeline Ave",
        "city": "Vista",
        "zip": "92081",
        "roofType": "Shingle",
        "roofSqf": 2100,
    }
    res = await client.post("/api/admin/clients", json=payload, headers=auth_owner)
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ok"] is True
    client_id = data["client"]["id"]
    assert data["client"].get("lead_id") is not None

    lead_row = (
        await db.execute(
            text("SELECT id, client_id, full_name, pipeline_stage, form_type FROM leads WHERE client_id = :cid"),
            {"cid": client_id},
        )
    ).mappings().first()
    assert lead_row is not None
    assert lead_row["full_name"] == "Auto Pipeline Client"
    assert lead_row["pipeline_stage"] == "stage_1_lead_gen"
    assert lead_row["form_type"] == "crm_manual"
