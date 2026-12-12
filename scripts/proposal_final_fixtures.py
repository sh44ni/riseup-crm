"""Synthetic release extremes; no customer data or invented commercial defaults."""

import hashlib
from copy import deepcopy

from PIL import Image, ImageDraw

from app.schemas.proposal_document import ProposalDocument
from app.services.proposal_brand import load_riseup_brand


def minimum_document():
    return ProposalDocument.model_validate({
        "brand": load_riseup_brand().model_dump(mode="json"),
        "title": "Defined leak repair", "summary": "Synthetic final-review fixture.",
        "company": {"name": "RiseUp", "approved": True},
        "customer": {"name": "Synthetic customer"},
        "property": {"address": "Example property"},
        "services": [{"id": "repair", "title": "Leak repair", "fixedPriceCents": 12500,
            "confirmed": True, "noWarrantyConfirmed": True,
            "scope": [{"id": "repair-1", "text": "Complete the defined repair and clean the work area."}]}],
        "offers": [{"id": "repair-offer", "title": "Repair scope", "serviceIds": ["repair"]}],
        "paymentSchedule": {"approved": True, "milestones": [{"id": "completion", "title": "Completion",
            "trigger": "After the agreed repair", "kind": "balance"}]},
    })


def final_cases(media):
    minimum = minimum_document()
    result = [("minimum-repair", minimum)]
    large = minimum.model_copy(deep=True)
    large.title = "Large investment without price truncation"
    large.services[0].fixedPriceCents = 99_999_999_999
    result.append(("large-price", large))
    data = minimum.model_dump(mode="json")
    data["services"] = [{**deepcopy(data["services"][0]), "id": f"service-{index}",
        "title": f"Service {index + 1}: confirmed project work and specified material allowance"}
        for index in range(24)]
    data["offers"][0]["serviceIds"] = [service["id"] for service in data["services"]]
    result.append(("maximum-services", ProposalDocument.model_validate(data)))
    data = minimum.model_dump(mode="json")
    component = deepcopy(data["services"][0])
    component.update(id="package-component", title="Defined package component", fixedPriceCents=None)
    data["services"].append(component)
    data["offers"].append({"id": "package", "title": "Alternative complete package",
        "pricingBasis": "package", "packagePriceCents": 50000,
        "serviceIds": ["repair", "package-component"]})
    data["selection"] = {"offerId": "repair-offer", "addonServiceIds": []}
    result.append(("alternative-package-components", ProposalDocument.model_validate(data)))
    odd = minimum.model_copy(deep=True)
    values = odd.model_dump(mode="json")
    values["assets"], values["placements"] = [], []
    for name, size, classification in (("wide", (3200, 400), "overview"),
        ("tall", (400, 3200), "condition"), ("marked-map", (3000, 1800), "map")):
        image = Image.new("RGB", size, "#d8e5eb")
        draw = ImageDraw.Draw(image)
        draw.rectangle((30, 30, size[0] - 30, size[1] - 30), outline="#137d9c", width=20)
        draw.line((50, 50, size[0] - 50, size[1] - 50), fill="#d43b34", width=18)
        draw.text((60, 65), name.upper() + " — KEEP ORIGINAL MARKINGS", fill="black", font_size=32)
        target = media / (name + ".png")
        image.save(target)
        values["assets"].append({"id": name, "storageKey": target.name,
            "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
            "width": size[0], "height": size[1], "origin": "property",
            "classification": classification, "classificationConfirmed": True})
        values["placements"].append({"id": name, "assetId": name,
            "fit": "contain" if classification == "map" else "cover", "caption": name})
    result.append(("odd-aspect-images-and-marked-map", ProposalDocument.model_validate(values)))
    return result
