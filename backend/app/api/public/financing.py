from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db

router = APIRouter(tags=["Financing"])

@router.get("/api/financing/config")
async def get_financing_config(db: AsyncSession = Depends(get_db)):
    plans_sql = text("""
        SELECT id, name, apr, term_months, min_down_payment_pct, is_default,
               is_active, sort_order, badge_label, description
        FROM financing_plans
        WHERE is_active = true
        ORDER BY sort_order ASC
    """)
    plans = (await db.execute(plans_sql)).mappings().all()

    settings_sql = text("""
        SELECT *
        FROM financing_settings
        WHERE id = 1
    """)
    sett = (await db.execute(settings_sql)).mappings().first()

    formatted_plans = []
    for p in plans:
        pd = dict(p)
        apr_val = float(pd.get("apr") or 0)
        term_months = int(pd.get("term_months") or 12)
        min_down_pct = float(pd.get("min_down_payment_pct") or 0)
        is_def = bool(pd.get("is_default"))
        is_act = bool(pd.get("is_active", True))
        sort_ord = int(pd.get("sort_order") or 0)
        badge = pd.get("badge_label")
        desc = pd.get("description")

        formatted_plans.append({
            "id": pd["id"],
            "name": pd["name"],
            "apr": apr_val,
            "termMonths": term_months,
            "minDownPaymentPct": min_down_pct,
            "isDefault": is_def,
            "isActive": is_act,
            "sortOrder": sort_ord,
            "badgeLabel": badge,
            "description": desc,
            # Keep snake_case keys for backward compatibility
            "term_months": term_months,
            "min_down_payment_pct": min_down_pct,
            "is_default": is_def,
            "is_active": is_act,
            "sort_order": sort_ord,
            "badge_label": badge,
        })

    default_plan = next(
        (p for p in formatted_plans if p["isDefault"]),
        formatted_plans[0] if formatted_plans else None,
    )

    sett_dict = dict(sett) if sett else {}
    min_cost = float(sett_dict.get("min_project_cost") if sett_dict.get("min_project_cost") is not None else 5000)
    max_cost = float(sett_dict.get("max_project_cost") if sett_dict.get("max_project_cost") is not None else 50000)
    def_cost = float(sett_dict.get("default_project_cost") if sett_dict.get("default_project_cost") is not None else 16500)
    cc_flag = bool(sett_dict.get("credit_check_copy_flag") if sett_dict.get("credit_check_copy_flag") is not None else True)
    disclaimer_text = sett_dict.get("disclaimer_text") or sett_dict.get("disclaimerText") or (
        "Checking your eligibility does not impact your credit score. Approvals in under 60 seconds."
    )
    cta_text = sett_dict.get("cta_text") or sett_dict.get("ctaText") or "Apply in 60s"

    settings_payload = {
        "minProjectCost": min_cost,
        "maxProjectCost": max_cost,
        "defaultProjectCost": def_cost,
        "disclaimerText": disclaimer_text,
        "ctaText": cta_text,
        "creditCheckCopyFlag": cc_flag,
        # Keep snake_case keys for backward compatibility
        "min_project_cost": min_cost,
        "max_project_cost": max_cost,
        "default_project_cost": def_cost,
        "disclaimer_text": disclaimer_text,
        "cta_text": cta_text,
        "credit_check_copy_flag": cc_flag,
    }

    return {
        "ok": True,
        "plans": formatted_plans,
        "defaultPlan": default_plan,
        "default_plan": default_plan,
        "settings": settings_payload,
    }

@router.post("/api/financing/calculate")
async def calculate_financing(request: Request, db: AsyncSession = Depends(get_db)):
    body = await request.json()
    plan_id = body.get("planId")
    project_cost = float(body.get("projectCost") or 0)
    down_payment = float(body.get("downPayment") or 0)
    session_id = body.get("sessionId")

    if project_cost <= 0:
        raise HTTPException(status_code=400, detail="Valid project cost is required")

    plan_sql = text("SELECT id, name, apr, term_months FROM financing_plans WHERE id = :pid")
    plan = (await db.execute(plan_sql, {"pid": plan_id})).mappings().first()
    if not plan:
        raise HTTPException(status_code=404, detail="Financing plan not found")

    loan_amount = max(0.0, project_cost - down_payment)
    term_months = int(plan["term_months"])
    apr = float(plan["apr"])

    if apr == 0:
        monthly_payment = round(loan_amount / term_months) if term_months > 0 else 0
    else:
        monthly_rate = (apr / 100.0) / 12.0
        monthly_payment = round(loan_amount * (monthly_rate * (1 + monthly_rate) ** term_months) / (((1 + monthly_rate) ** term_months) - 1))

    # Log calculation
    insert_sql = text("""
        INSERT INTO financing_calculations (plan_id, project_cost, down_payment, monthly_payment, session_id, created_at)
        VALUES (:pid, :cost, :down, :monthly, :sess, NOW())
        RETURNING id
    """)
    calc_id = (await db.execute(insert_sql, {
        "pid": plan["id"],
        "cost": project_cost,
        "down": down_payment,
        "monthly": monthly_payment,
        "sess": session_id,
    })).scalar_one()
    await db.commit()

    return {
        "ok": True,
        "id": calc_id,
        "planName": plan["name"],
        "loanAmount": loan_amount,
        "termMonths": term_months,
        "apr": apr,
        "monthlyPayment": monthly_payment,
    }
