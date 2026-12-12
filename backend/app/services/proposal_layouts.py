"""Versioned layout registry consumed by planning, manual selection and AI tools."""

from dataclasses import asdict, dataclass, replace


@dataclass(frozen=True)
class LayoutDefinition:
    id: str
    category: str
    description: str
    min_services: int = 0
    max_services: int = 100
    min_photos: int = 0
    min_offers: int = 0
    fallback: str | None = None
    version: int = 1
    max_photos: int = 500
    min_warranties: int = 0
    max_warranties: int = 100
    min_payments: int = 0
    max_payments: int = 40
    max_findings: int = 100
    max_offers: int = 100


LAYOUTS = {
    layout.id: layout
    for layout in (
        LayoutDefinition(
            "cover.hero", "cover", "Large property hero", min_photos=1, fallback="cover.long-title"
        ),
        LayoutDefinition(
            "cover.problem",
            "cover",
            "Property and featured condition",
            min_photos=2,
            fallback="cover.hero",
        ),
        LayoutDefinition(
            "cover.collage",
            "cover",
            "Three-image exterior cover",
            min_photos=3,
            fallback="cover.hero",
        ),
        LayoutDefinition("cover.branded", "cover", "Deliberate no-property-photo cover"),
        LayoutDefinition(
            "cover.long-title",
            "cover",
            "Text-prioritized property cover",
            min_photos=1,
            fallback="cover.branded",
        ),
        LayoutDefinition(
            "cover.options",
            "cover",
            "Multiple real project offers",
            min_photos=1,
            min_offers=2,
            fallback="cover.branded",
        ),
        LayoutDefinition(
            "scope.detailed", "scope", "One detailed service", 1, 1, fallback="scope.expanded"
        ),
        LayoutDefinition(
            "scope.two-column", "scope", "Two balanced services", 2, 2, fallback="scope.expanded"
        ),
        LayoutDefinition(
            "scope.three-column",
            "scope",
            "Three image-led services",
            3,
            3,
            fallback="scope.expanded",
        ),
        LayoutDefinition(
            "scope.four-grid",
            "scope",
            "Four compact service cards",
            4,
            4,
            fallback="scope.expanded",
        ),
        LayoutDefinition("scope.expanded", "scope", "Full-width continuation for long scope", 1, 1),
        LayoutDefinition(
            "scope.text", "scope", "Text-first single service", 1, 1, fallback="scope.expanded"
        ),
        LayoutDefinition(
            "scope.alternatives",
            "scope",
            "Distinct mutually exclusive offers",
            min_offers=2,
            fallback="scope.packages",
        ),
        LayoutDefinition(
            "scope.packages", "scope", "Package investment and selected scope", min_offers=1
        ),
        LayoutDefinition(
            "inspection.featured",
            "inspection",
            "Featured confirmed issue",
            min_photos=1,
            max_photos=1,
            max_findings=3,
            fallback="inspection.text",
        ),
        LayoutDefinition(
            "inspection.summary",
            "inspection",
            "Inspection summary and supporting photographs",
            max_photos=4,
            max_findings=4,
            fallback="inspection.text",
        ),
        LayoutDefinition(
            "inspection.text", "inspection", "Text-led inspection continuation", max_photos=0
        ),
        LayoutDefinition(
            "gallery.two", "gallery", "Two large condition photographs", min_photos=1, max_photos=2
        ),
        LayoutDefinition(
            "gallery.four", "gallery", "Four-photo documentation", min_photos=1, max_photos=4
        ),
        LayoutDefinition(
            "gallery.six", "gallery", "Six-photo documentation", min_photos=1, max_photos=6
        ),
        LayoutDefinition(
            "gallery.eight", "gallery", "Eight-photo documentation", min_photos=1, max_photos=8
        ),
        LayoutDefinition(
            "map.full",
            "map",
            "Uploaded property map image with its original markings",
            min_photos=1,
            max_photos=1,
        ),
        LayoutDefinition(
            "map.evidence",
            "map",
            "Uploaded map image with up to four supporting photographs",
            min_photos=2,
            max_photos=5,
            fallback="map.full",
        ),
        LayoutDefinition(
            "terms.three",
            "warranty",
            "Warranty and three payment milestones",
            max_photos=0,
            min_warranties=1,
            max_warranties=2,
            min_payments=3,
            max_payments=3,
            fallback="warranty.only",
        ),
        LayoutDefinition(
            "terms.four",
            "warranty",
            "Warranty and four payment milestones",
            max_photos=0,
            min_warranties=1,
            max_warranties=2,
            min_payments=4,
            max_payments=4,
            fallback="warranty.only",
        ),
        LayoutDefinition(
            "terms.compact",
            "warranty",
            "Compact warranty and payment information",
            max_photos=0,
            min_warranties=1,
            max_warranties=1,
            min_payments=2,
            max_payments=4,
            fallback="warranty.only",
        ),
        LayoutDefinition(
            "warranty.only",
            "warranty",
            "Full-width warranty terms",
            max_photos=0,
            min_warranties=1,
            max_warranties=2,
        ),
        LayoutDefinition(
            "warranty.services",
            "warranty",
            "Service-specific coverage",
            max_photos=0,
            min_warranties=1,
            max_warranties=2,
        ),
        LayoutDefinition(
            "payments.three",
            "payments",
            "Three confirmed payment milestones",
            max_photos=0,
            min_payments=3,
            max_payments=3,
            fallback="payments.extended",
        ),
        LayoutDefinition(
            "payments.four",
            "payments",
            "Four confirmed payment milestones",
            max_photos=0,
            min_payments=4,
            max_payments=4,
            fallback="payments.extended",
        ),
        LayoutDefinition(
            "payments.extended",
            "payments",
            "Extended readable milestone schedule",
            max_photos=0,
            min_payments=1,
            max_payments=8,
        ),
        LayoutDefinition(
            "pricing.offers",
            "pricing",
            "Alternative investments and explicit package totals",
            max_photos=0,
            min_offers=1,
            max_offers=2,
        ),
        LayoutDefinition(
            "appendix.text", "appendix", "Supporting project details and continuation", max_photos=0
        ),
    )
}

# Fixed cover slots: assigning an image to a page must never silently discard that slot.
for identifier, count in {
    "cover.hero": 1,
    "cover.problem": 2,
    "cover.collage": 3,
    "cover.branded": 0,
    "cover.long-title": 1,
    "cover.options": 1,
}.items():
    LAYOUTS[identifier] = replace(LAYOUTS[identifier], max_photos=count)


def get_layout(identifier: str, version: int = 1) -> LayoutDefinition:
    layout = LAYOUTS.get(identifier)
    if layout is None or layout.version != version:
        message = "Unknown or unsupported proposal page layout"
        raise ValueError(message)
    return layout


def layout_catalog() -> list[dict]:
    """Server-owned options; clients and models select IDs rather than invent markup."""
    binding_fields = {
        "cover": ["summaryRange", "placementIds"],
        "scope": [
            "serviceIds",
            "serviceScopeIds",
            "serviceMaterialIds",
            "serviceInclusionIds",
            "serviceExclusionIds",
            "serviceImagePlacementIds",
        ],
        "pricing": ["offerIds", "offerServiceIds"],
        "gallery": ["placementIds"],
        "inspection": ["findingIds", "placementIds"],
        "map": ["placementIds"],
        "warranty": ["warrantyIds", "warrantyTermIds", "paymentIds", "financingNoteIds"],
        "payments": ["paymentIds", "financingNoteIds"],
        "appendix": [
            "serviceIds",
            "serviceScopeIds",
            "serviceMaterialIds",
            "serviceInclusionIds",
            "serviceExclusionIds",
            "findingIds",
            "warrantyIds",
            "warrantyTermIds",
            "financingNoteIds",
            "summaryRange",
        ],
    }
    return [
        {
            **asdict(layout),
            "renderer": f"pages/{layout.category}.html.j2",
            "bindings": binding_fields[layout.category],
            "paper": "Letter",
            "bodyFontPoints": 10.5,
            "fitStrategy": "render-measure-fallback-continue",
            "mapContent": "uploaded-image" if layout.category == "map" else None,
            "propertyMediaOnly": layout.category in {"cover", "map"},
        }
        for layout in LAYOUTS.values()
    ]
