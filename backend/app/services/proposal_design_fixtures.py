"""Synthetic visual-gallery content. Never used to initialize customer proposals."""


def composite_fixtures(photo: str, photographs: list[str]) -> dict:
    services = [
        {
            "id": "solar",
            "title": "Solar panel removal & reinstallation",
            "scope": [
                "Protect and store the confirmed panels during roofing work.",
                "Reinstall the agreed panels after the roofing stage.",
                "Document completion and verify operation within the confirmed scope.",
            ],
            "materials": [],
        },
        {
            "id": "repair",
            "title": "Concrete tile repair & waterproofing",
            "scope": [
                "Protect the confirmed work area and adjoining surfaces.",
                "Complete the documented repair scope and replace agreed materials.",
                "Retain the confirmed allowances and exclusions in the final proposal.",
                "Photograph the completed area and clean the site.",
            ],
            "materials": ["Approved underlayment selection", "Confirmed decking allowance"],
        },
        {
            "id": "maintenance",
            "title": "Roof maintenance",
            "scope": [
                "Inspect the agreed maintenance areas.",
                "Complete the confirmed service items and document the result.",
            ],
            "materials": [],
        },
    ]
    detailed = {
        "id": "detailed",
        "title": "Localized tile roof repair & waterproofing",
        "scope": [
            "Protect adjoining surfaces and establish safe access to the confirmed repair area.",
            "Remove the agreed tile and existing materials within the documented work boundary.",
            "Inspect exposed decking and refer any unapproved additional work for confirmation.",
            "Install the selected materials in accordance with their approved specifications.",
            "Reinstall the agreed tiles and complete the confirmed waterproofing details.",
            "Document completion, remove project debris and perform the final walkthrough.",
        ],
        "materials": [
            "Selected underlayment and confirmed allowance",
            "Additional work requires approval",
        ],
    }
    policies = [
        {
            "id": "workmanship",
            "title": "Workmanship warranty",
            "durationMonths": 24,
            "approved": True,
            "terms": [
                "Applies to the confirmed service scope.",
                "Coverage follows the approved policy conditions.",
            ],
        },
        {
            "id": "material",
            "title": "Material warranty",
            "durationMonths": 360,
            "approved": True,
            "terms": [
                "Applies to the selected covered materials.",
                "Manufacturer eligibility and exclusions remain applicable.",
            ],
        },
    ]
    titles = [
        "Deposit",
        "Project preparation",
        "Material delivery",
        "Roofing progress",
        "Weatherproofing",
        "Reinstallation",
        "Final details",
        "Completion",
    ]
    payments = [
        {"id": f"p{index}", "title": title, "trigger": "At the confirmed project milestone."}
        for index, title in enumerate(titles)
    ]
    return {
        "photo": photo,
        "company": {
            "name": "RISEUP ROOFING & CONSTRUCTION INC.",
            "approved": True,
            "licenseNumbers": [],
            "credentials": [],
        },
        "property": {"address": "Example project · San Diego County"},
        "services": services,
        "detailed": detailed,
        "policies": policies,
        "payments": payments,
        "payment_amounts": {item["id"]: 81250 for item in payments},
        "images": [
            {"src": src, "caption": f"Reference condition {index + 1} · visual fixture"}
            for index, src in enumerate(photographs)
        ],
        "findings": [
            "The scope addresses the contractor-confirmed project conditions.",
            "Photographs document the agreed areas; they do not expand the scope.",
        ],
        "financing": [
            "Financing availability and terms are confirmed separately.",
            "Use only company-approved payment methods and disclosures.",
        ],
        "offers": [
            {"id": "repair", "title": "Localized repair", "pricingBasis": "sum_services"},
            {
                "id": "package",
                "title": "Coordinated repair & solar package",
                "pricingBasis": "package",
            },
        ],
        "amounts": {"solar": 180000, "repair": 395000, "maintenance": 75000},
    }
