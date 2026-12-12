# ruff: noqa: E402
# Standalone QA entry: set backend imports before loading application modules.
"""Compose historical scenario shapes and adversarial synthetic cases without GPT."""

import argparse
import asyncio
import base64
import hashlib
import io
import json
import re
import sys
from copy import deepcopy
from pathlib import Path

import pypdfium2 as pdfium
from PIL import Image, ImageDraw
from proposal_review_tools import require, verify_pdf, write_report
from review_proposal_design import reference_fixture_photo

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.schemas.proposal_document import ProposalDocument
from app.services import proposal_renderer
from app.services.proposal_brand import load_riseup_brand
from app.services.proposal_finance import validate_proposal
from app.services.proposal_pagination import compose_proposal
from app.services.proposal_render_check import proposal_browser

SOURCES = [
    "solar-tile-repair-maintenance",
    "roof-conversion-exterior",
    "concrete-tile-leak-repair",
    "gutters-fascia-maintenance",
]


def items(texts, key):
    return [
        {"id": f"{key}-{index}", "text": text.strip()}
        for index, text in enumerate(texts)
        if text.strip()
    ]


def source_services(source, template):
    services, policies = [], {}
    for index, service in enumerate(source["services"]):
        if service["id"] == "package":
            continue
        identifier = service["id"]
        scope = service["bullets"] or [
            stage["title"] + ": " + " ".join(stage["bullets"])
            for stage in source["stages"]
        ]
        for number, note in service.get("bulletNotes", {}).items():
            scope[int(number)] += " " + note
        warranty_ids = []
        for years, label in re.findall(
            r"(\d+)[- ]YEAR\s+([^|]+)", " ".join(service["warranty"].split())
        ):
            policy_id = f"policy-{years}-" + (
                "material"
                if any(word in label for word in ("MATERIAL", "UNDERLAYMENT"))
                else "labor"
            )
            warranty_ids.append(policy_id)
            policies[policy_id] = {
                "id": policy_id,
                "version": 1,
                "title": label.strip().title(),
                "durationMonths": int(years) * 12,
                "approved": True,
                "terms": items(
                    [
                        source["content"][
                            "materialDescription"
                            if "material" in policy_id
                            else "workmanshipDescription"
                        ]
                    ],
                    policy_id,
                ),
            }
        base = (
            service["originalPrice"]
            if service["originalPrice"] is not None
            else service["price"]
        )
        # Exterior reference has intentionally blank prices. Explicit synthetic QA amounts only.
        if base is None and template == "gutters-fascia-maintenance":
            base = [1750, 1250, 750][index]
        value = {
            "id": identifier,
            "title": " ".join(service["title"].split()).title(),
            "scope": items(scope, identifier),
            "fixedPriceCents": round(base * 100) if base is not None else None,
            "warrantyIds": warranty_ids,
            "noWarrantyConfirmed": not warranty_ids,
            "confirmed": True,
            "materials": items(
                [service["allowance"]] if service["allowance"] else [],
                identifier + "-material",
            ),
        }
        if service["originalPrice"] is not None:
            value["discount"] = {
                "kind": "fixed",
                "amountCents": round(
                    (service["originalPrice"] - service["price"]) * 100
                ),
            }
        services.append(value)
    return services, list(policies.values())


def source_media(source, template, media):
    slots = ["cover-aerial"]
    slots += [
        f"condition-{index}"
        for index in range(1, 9)
        if f"condition-{index}" in source["photos"]
    ]
    slots += [
        slot
        for slot in ("diagram", "cover-detail", "product-repair")
        if slot in source["photos"]
    ]
    assets, placements = [], []
    for index, slot in enumerate(slots):
        content = base64.b64decode(
            reference_fixture_photo(slot, template).split(",", 1)[1]
        )
        relative = f"{template}/{slot}.jpg"
        path = media / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        width, height = Image.open(io.BytesIO(content)).size
        assets.append(
            {
                "id": slot,
                "storageKey": relative,
                "sha256": hashlib.sha256(content).hexdigest(),
                "width": width,
                "height": height,
                "origin": "manufacturer" if slot.startswith("product") else "property",
                "classification": "map"
                if slot == "diagram"
                else "overview"
                if index == 0
                else "condition",
                "classificationConfirmed": True,
            }
        )
        placements.append(
            {
                "id": slot,
                "assetId": slot,
                "fit": "contain" if slot.startswith("product") or slot == "diagram" else "cover",
                "caption": "Uploaded map image"
                if slot == "diagram"
                else "Documented project photograph",
            }
        )
    return assets, placements


def reference_case(template, media):
    source = json.loads(
        (
            ROOT / f"backend/tests/fixtures/estimate_templates/{template}.json"
        ).read_text()
    )["proposalData"]
    services, policies = source_services(source, template)
    offers = [
        {
            "id": "project",
            "title": "Confirmed project scope",
            "serviceIds": [service["id"] for service in services],
        }
    ]
    if template == "gutters-fascia-maintenance":
        offers = [
            {
                "id": service["id"],
                "title": service["title"],
                "serviceIds": [service["id"]],
            }
            for service in services
        ]
        offers.append(
            {
                "id": "project",
                "title": "Complete exterior package",
                "serviceIds": [service["id"] for service in services],
                "pricingBasis": "package",
                "packagePriceCents": 300000,
            }
        )
    payments = []
    for index, payment in enumerate(source["payments"]):
        value = {
            "id": f"payment-{index}",
            "title": payment["title"].title(),
            "trigger": payment["description"],
            "kind": payment["kind"],
        }
        if index == len(source["payments"]) - 1:
            value["kind"] = "balance"
        elif payment["kind"] == "fixed":
            value["amountCents"] = round(payment["value"] * 100)
        else:
            value.update(
                kind="percent",
                basisPoints=round(
                    (payment["value"] or (10 if index == 0 else 45)) * 100
                ),
            )
        payments.append(value)
    assets, placements = source_media(source, template, media)
    for service, placement in zip(
        services,
        [item for item in placements if item["id"].startswith("condition-")],
        strict=False,
    ):
        placement["serviceId"] = service["id"]
    return ProposalDocument.model_validate(
        {
            "title": " ".join(
                filter(
                    None,
                    [
                        source["content"]["coverTitleNavy"],
                        source["content"]["coverTitleBlue"],
                    ],
                )
            )
            .replace("\n", " ")
            .title(),
            "summary": (
                "The confirmed scope, documented conditions and project investment "
                "are detailed in this proposal."
            ),
            "brand": load_riseup_brand().model_dump(mode="json"),
            "company": {"name": "RiseUp Roofing & Construction Inc.", "approved": True},
            "customer": {"name": "Synthetic review customer"},
            "property": {"address": "Example review property"},
            "services": services,
            "offers": offers,
            "selection": {"offerId": "project"},
            "warranties": policies,
            "findings": [
                {
                    "id": "finding",
                    "text": source["content"]["findings"],
                    "confirmed": True,
                }
            ]
            if source["content"]["findings"]
            else [],
            "paymentSchedule": {"approved": True, "milestones": payments},
            "assets": assets,
            "placements": placements,
        }
    )


def scenario_cases(media):
    cases = [(template, reference_case(template, media)) for template in SOURCES]
    base = cases[0][1].model_dump(mode="json")
    for count in (0, 1):
        data = deepcopy(base)
        data["assets"], data["placements"] = (
            data["assets"][:count],
            data["placements"][:count],
        )
        cases.append((f"photos-{count}", ProposalDocument.model_validate(data)))
    data = deepcopy(base)
    for service in deepcopy(data["services"]):
        service["id"] += "-additional"
        service["title"] = "Additional " + service["title"]
        data["services"].append(service)
        data["offers"][0]["serviceIds"].append(service["id"])
    cases.append(("six-services", ProposalDocument.model_validate(data)))
    data = deepcopy(base)
    data["services"][0]["scope"] = items(
        [
            f"Stage {index + 1}: "
            + "Retain all confirmed project details and allowances in this scope. " * 4
            for index in range(32)
        ],
        "long",
    )
    data["summary"] = (
        "A detailed, confirmed project overview preserved through every continuation. "
        * 80
    )
    cases.append(("long-scope-summary", ProposalDocument.model_validate(data)))
    return cases


def pdf_contact_sheet(path, output):
    pdf = pdfium.PdfDocument(path)
    images = []
    for index in range(len(pdf)):
        bitmap = pdf[index].render(scale=1.0)
        image = bitmap.to_pil().convert("RGB")
        image.save(output / f"pdf-page-{index + 1}.png")
        image.thumbnail((306, 396))
        images.append(image)
        bitmap.close()
    columns = 3
    board = Image.new(
        "RGB",
        (columns * 322, ((len(images) + columns - 1) // columns) * 424),
        "#d6d6d6",
    )
    draw = ImageDraw.Draw(board)
    for index, image in enumerate(images):
        x, y = index % columns * 322, index // columns * 424
        board.paste(image, (x + 8, y + 24))
        draw.text((x + 8, y + 5), f"Page {index + 1}", fill="black")
    board.save(output / "pdf-contact.png")
    pdf.close()


async def main(case_filter=None, output_path=None, final=False):
    output = Path(output_path) if output_path else ROOT / "qa/proposal-studio/phase-04"
    media = output / "fixtures"
    media.mkdir(parents=True, exist_ok=True)
    proposal_renderer.STATIC_ROOT = media
    report_path = output / "measurements.json"
    reports = (
        json.loads(report_path.read_text())
        if case_filter and report_path.exists()
        else []
    )
    async with proposal_browser() as browser:
        cases = scenario_cases(media)
        if final:
            from proposal_final_fixtures import final_cases
            cases.extend(final_cases(media))
        for name, source in cases:
            if case_filter and name != case_filter:
                continue
            result = await compose_proposal(source, browser_page=browser)
            require(not result.coverage, f"Content coverage failed: {name}")
            require(
                not validate_proposal(result.document).errors,
                f"Commercial validation failed: {name}",
            )
            target = output / name
            target.mkdir(exist_ok=True)
            (target / "document.json").write_text(
                result.document.model_dump_json(indent=2), encoding="utf-8"
            )
            (target / "document.html").write_text(
                proposal_renderer.render_composed_proposal(result.document),
                encoding="utf-8",
            )
            await browser.pdf(
                path=str(target / "document.pdf"),
                prefer_css_page_size=True,
                print_background=True,
            )
            verify_pdf(target / "document.pdf", len(result.document.pages))
            pdf_contact_sheet(target / "document.pdf", target)
            reports = [report for report in reports if report["case"] != name]
            reports.append(
                {
                    "case": name,
                    "pages": len(result.document.pages),
                    "changes": result.changes,
                    "measurements": result.measurements,
                    "coverage": result.coverage,
                }
            )
    write_report(output / "measurements.json", reports)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--case")
    parser.add_argument("--output")
    parser.add_argument("--final", action="store_true")
    args = parser.parse_args()
    asyncio.run(main(args.case, args.output, args.final))
