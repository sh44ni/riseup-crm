export interface GuideSection {
  id: string;
  title: string;
  content: string;
  highlights?: string[];
}

export interface GuideFAQ {
  question: string;
  answer: string;
}

export interface Guide {
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  summary: string;
  coverImage: string;
  category: 'Residential Roofing' | 'Commercial Roofing' | 'Energy Efficiency' | 'Home Construction';
  publishedAt: string;
  updatedAt: string;
  readTimeMinutes: number;
  author: {
    name: string;
    role: string;
    license: string;
  };
  tableOfContents: { id: string; title: string }[];
  sections: GuideSection[];
  faqs: GuideFAQ[];
  relatedServices: { name: string; slug: string }[];
  tags: string[];
}

export const GUIDES: Guide[] = [
  {
    slug: 'tile-roof-relay-vs-replacement',
    title: 'Tile Roof Relay vs Replacement: The Complete San Diego Guide',
    seoTitle: 'Tile Roof Relay vs Replacement San Diego | Rise Up',
    seoDescription: 'Discover why San Diego homeowners choose tile roof relay (lift and reset) over full replacement. Compare costs, underlayment lifespans, and 50% savings.',
    summary:
      'Concrete and Spanish clay roof tiles can last 50 to 100 years, but the asphalt felt underlayment beneath them deteriorates in just 18 to 25 years. Learn how a tile relay restores watertight security at half the cost of replacement.',
    coverImage: '/images/services/tile-roofing.jpg',
    category: 'Residential Roofing',
    publishedAt: '2026-01-10T08:00:00Z',
    updatedAt: '2026-09-01T10:00:00Z',
    readTimeMinutes: 8,
    author: {
      name: 'Rise Up Technical Team',
      role: 'Master Roofing Contractors',
      license: 'CSLB #1096492 (Class B & C-39)',
    },
    tableOfContents: [
      { id: 'the-tile-dilemma', title: 'The Underlayment Paradox: Why Tile Roofs Leak' },
      { id: 'what-is-tile-relay', title: 'What is a Tile Lift and Reset (Relay)?' },
      { id: 'cost-comparison', title: 'Relay vs Full Replacement Cost Comparison' },
      { id: 'when-to-relay', title: 'When is a Relay Feasible vs Replacement Required?' },
      { id: 'underlayment-technology', title: 'Modern Dual-Ply Synthetic Underlayments' },
      { id: 'title-24-compliance', title: 'California Title 24 Compliance & Cool Roofs' },
    ],
    sections: [
      {
        id: 'the-tile-dilemma',
        title: 'The Underlayment Paradox: Why Tile Roofs Leak',
        content: `In Southern California communities like Rancho Santa Fe, Carlsbad, La Jolla, and Poway, tile roofing is the architectural gold standard. Concrete tiles and authentic Spanish clay S-tiles are practically indestructible, easily enduring 50 to 100+ years of coastal sun and seasonal rains.

However, many homeowners are shocked when water spots appear on ceilings after just 18 to 22 years while the tiles look completely intact from the street.

The culprit is the organic asphalt felt underlayment beneath the tiles. Tile roofing systems are watershedding barriers, not completely waterproof envelopes. Rainwater naturally channels through tile interlocks into the valley pans and drainage planes. Under San Diego's scorching UV radiation and thermal cycling, traditional 30-lb organic asphalt felt bakes, dries out, and cracks. Once cracked, rainwater drains straight through into the plywood roof deck.`,
        highlights: [
          'Roofing tiles last 50–100 years, but standard builder-grade felt underlayment fails in 18–25 years.',
          'Tiles shed surface water; the underlying membrane provides 100% of the true waterproof seal.',
          'Leaks occur around flashings, valley pans, and chimney crickets even without broken surface tiles.',
        ],
      },
      {
        id: 'what-is-tile-relay',
        title: 'What is a Tile Lift and Reset (Relay)?',
        content: `A Tile Lift and Reset (commonly known as a Tile Relay) is an engineered restoration technique where our master roofers carefully remove your existing tiles, store them safely on the roof or ground, strip the failed paper down to raw wood sheathing, repair any dry-rotted decking, and install dual-layer high-temperature synthetic underlayment.

Once new 26-gauge galvanized or copper flashings, eave bird stops, and elevated battens are fastened, we reinstall your original tiles back into position, replacing only the small percentage of tiles that were cracked over the years. Fresh mortar is then packed along ridges and hips to create a weather-sealed finish.`,
        highlights: [
          'Preserves 85% to 95% of your original, structurally sound tiles.',
          'Upgrades the waterproof membrane from fragile felt to commercial-grade synthetic rubberized asphalt.',
          'Restores roof life expectancy by 25+ years at a fraction of full replacement pricing.',
        ],
      },
      {
        id: 'cost-comparison',
        title: 'Relay vs Full Replacement Cost Comparison',
        content: `Because concrete and Spanish clay tiles represent a massive portion of total project material expenses, reusing your existing tiles delivers dramatic savings.

On an average 2,800-square-foot San Diego residence:
- **Full Tile Replacement:** Involves purchasing thousands of pounds of new concrete or clay tiles, freight charges, disposal fees for heavy old tiles, and complete labor. Total cost typically ranges from **$28,000 to $52,000+**.
- **Tile Relay (Lift & Reset):** Eliminates tile material purchases and landfill weight charges. Total investment typically ranges from **$14,000 to $24,000**.

Homeowners typically save between **40% and 55%** while receiving the exact same 25-year non-prorated waterproof warranty on the underlying system.`,
      },
      {
        id: 'when-to-relay',
        title: 'When is a Relay Feasible vs Replacement Required?',
        content: `A tile relay is viable if your existing tiles are structurally sound and not excessively spalling or brittle. Standard concrete flat and S-tiles from manufacturers like Eagle, Boral, Monier, and Auburn are prime candidates.

However, full replacement is required if:
1. **Severe Clay Deterioration:** Historic 70-year-old unglazed clay tiles have developed severe freeze-thaw or salt-air crumbling.
2. **Discontinued Profiles with Extensive Breakage:** If over 30% of the tiles are broken and matching salvage profiles cannot be acquired.
3. **Weight Limitations:** If structural framing cannot support existing heavy clay tiles and the homeowner wishes to transition to lightweight standing seam metal or Owens Corning architectural shingles.`,
      },
      {
        id: 'underlayment-technology',
        title: 'Modern Dual-Ply Synthetic Underlayments',
        content: `When Rise Up executes a tile relay in San Diego County, we never reinstall obsolete organic paper felt. Instead, we install advanced SBS-modified self-adhering membranes (such as Boral TileSeal or Sharkskin Ultra SA).

These high-temperature membranes feature:
- Thermal resistance up to 250°F (essential under dark sun-baked tiles).
- Self-sealing elastomeric compounds that grip around nail and screw penetrations.
- Tear-resistant cross-laminated polyethylene facers that will not crack during building seismic movement.`,
      },
      {
        id: 'title-24-compliance',
        title: 'California Title 24 Compliance & Cool Roofs',
        content: `Under California Energy Code Title 24 Part 6, re-roofing projects in Climate Zones 7 (Coastal San Diego) and 10 (Inland San Diego) must meet specific solar reflectance and thermal emittance standards.

During a tile relay, we can apply Title 24 compliant reflective coatings or install elevated batten systems. Elevated counter-battens create a continuous 3/4-inch convective airflow cavity beneath the tiles ("Above-Sheathing Ventilation"), reducing heat transfer into your attic by up to 30°F and lowering summer air conditioning costs.`,
      },
    ],
    faqs: [
      {
        question: 'How long does a tile roof relay take on a San Diego home?',
        answer:
          'A typical tile relay takes 3 to 5 working days. Day 1 is detachment, stacking, and tear-off; Day 2 is deck inspection, dry rot repairs, and synthetic underlayment installation; Days 3 through 5 involve flashing installation, tile re-laying, ridge mortar detailing, and magnetic clean-up.',
      },
      {
        question: 'Will broken tiles be replaced during the relay?',
        answer:
          'Yes. We maintain relationships with regional tile yards and carry extensive stock of legacy Boral, Monier, and Lifetile profiles. We replace damaged units with exact dimensional and color matches.',
      },
      {
        question: 'Can solar panels be reinstalled after a tile relay?',
        answer:
          'Yes! Rise Up specializes in solar detach and reset. We safely remove your solar panels before the relay and reinstall them onto new leak-proof tile-replacement flashing mounts once the relay is complete.',
      },
    ],
    relatedServices: [
      { name: 'Tile Roofing Installation & Relay', slug: 'tile-roofing' },
      { name: 'Roof Repair & Leak Detection', slug: 'roof-repair' },
      { name: 'Solar Roofing & Detach/Reset', slug: 'solar-roofing' },
    ],
    tags: ['Tile Roof Relay', 'Tile Lift and Reset', 'Tile Underlayment', 'San Diego Roofing', 'Title 24'],
  },
  {
    slug: 'commercial-flat-roof-solutions',
    title: 'Commercial Flat Roof Solutions: TPO, PVC & Silicone Coatings Compared',
    seoTitle: 'Commercial Flat Roofs San Diego: TPO vs PVC | Rise Up',
    seoDescription: 'Compare commercial flat roofs in San Diego: TPO, PVC & silicone coatings. Compare costs, 25-yr NDL warranties & Title 24 cool roof rules. Free audit.',
    summary:
      'Evaluate single-ply TPO, chemical-resistant PVC, and 100% silicone roof coatings. Learn how commercial property owners save 50% on CapEx while securing California Title 24 compliance.',
    coverImage: '/img/projects/sd-commercial-tpo-after.webp',
    category: 'Commercial Roofing',
    publishedAt: '2026-01-22T08:00:00Z',
    updatedAt: '2026-09-02T11:00:00Z',
    readTimeMinutes: 10,
    author: {
      name: 'Rise Up Commercial Engineering',
      role: 'Commercial Division Specialist',
      license: 'CSLB #1096492 (Class B & C-39)',
    },
    tableOfContents: [
      { id: 'commercial-landscape', title: 'The Commercial Flat Roof Challenge in San Diego' },
      { id: 'tpo-overview', title: 'TPO Single-Ply: The Energy-Efficient Workhorse' },
      { id: 'pvc-overview', title: 'PVC Membranes: Chemical & Grease Defense' },
      { id: 'silicone-coatings', title: 'Silicone Restoration: The 50% Cost-Saving Alternative' },
      { id: 'tax-advantages', title: 'IRS Section 179 & Depreciation Tax Benefits' },
      { id: 'comparison-table', title: 'Engineering Matrix: TPO vs PVC vs Silicone' },
    ],
    sections: [
      {
        id: 'commercial-landscape',
        title: 'The Commercial Flat Roof Challenge in San Diego',
        content: `Commercial buildings in San Diego County—from retail shopping plazas in Oceanside to industrial distribution warehouses in Otay Mesa and biotech laboratories in Torrey Pines—face intense environmental demands. Flat and low-slope roofs must endure high solar UV radiation, coastal salt air, ponding water from seasonal downpours, and heavy maintenance foot traffic around commercial HVAC units.

Choosing the appropriate flat roof system dictates your facility maintenance budget, energy efficiency, and long-term asset value.`,
      },
      {
        id: 'tpo-overview',
        title: 'TPO Single-Ply: The Energy-Efficient Workhorse',
        content: `Thermoplastic Polyolefin (TPO) is the fastest-growing commercial roofing membrane in North America. Formulated from ethylene propylene rubber and polypropylene, TPO features heat-welded seams that create a continuous monolithic sheet.

Key benefits of TPO in San Diego:
- **Title 24 Cool Roof Performance:** High solar reflectance index (SRI > 100) drops surface temperatures from 160°F to 90°F.
- **Superior Seam Strength:** Hot-air heat-welded laps are up to 4 times stronger than taped or glued EPDM seams.
- **Cost-Effective:** Typically ranges between **$6.50 and $11.00 per square foot installed**.`,
      },
      {
        id: 'pvc-overview',
        title: 'PVC Membranes: Chemical & Grease Defense',
        content: `Polyvinyl Chloride (PVC) is the premier choice for commercial properties with rooftop restaurants, food processing plants, manufacturing facilities, and chemical exhaust vents.

While TPO can soften or blister when exposed to animal fats, greases, and harsh chemicals, PVC’s chemical formulation remains completely impervious. PVC also offers superior puncture resistance and flexibility across thermal cycles. Pricing generally ranges from **$8.50 to $14.00 per square foot installed**.`,
      },
      {
        id: 'silicone-coatings',
        title: 'Silicone Restoration: The 50% Cost-Saving Alternative',
        content: `If your existing commercial flat roof (aged TPO, PVC, modified bitumen, or metal) is structurally sound with dry insulation, a full tear-off is rarely needed.

Rise Up's fluid-applied 100% high-solids silicone roof restoration applies directly over the cleaned and prepped existing membrane. Silicone forms a seamless, joint-free rubber shield that:
- Permanently withstands continuous ponding water without softening.
- Eliminates expensive landfill tear-off fees and loud tenant disruptions.
- Costs between **$3.50 and $7.00 per square foot**—less than half the price of a full re-roof.
- Carries renewable 10 to 20-year manufacturer labor and material warranties.`,
      },
      {
        id: 'tax-advantages',
        title: 'IRS Section 179 & Depreciation Tax Benefits',
        content: `One of the most compelling financial reasons commercial property owners select silicone roof coatings over full replacement is tax treatment.

Under IRS guidelines:
- **Roof Replacement:** Classified as a capital expenditure (CapEx) and must be depreciated over **39 years**.
- **Silicone Restoration:** Classified as building repair and maintenance. Under IRS Section 179 and Tax Cuts and Jobs Act (TCJA) provisions, 100% of the restoration investment can often be deducted in the **very first tax year**, unlocking immediate cash flow advantages.`,
      },
      {
        id: 'comparison-table',
        title: 'Engineering Matrix: TPO vs PVC vs Silicone',
        content: `Here is how the top three commercial options stack up:
- **TPO (60-Mil):** Best for warehouses, offices, retail. High UV reflection, 20–25 year life, moderate cost.
- **PVC (60-Mil):** Best for restaurants, food processing, industrial chemical exposure. Fire-resistant, 25–30 year life, higher cost.
- **Silicone Coating:** Best for existing roofs needing leak encapsulation without tear-off. 15–20 renewable year life, lowest upfront cost, 100% tax deductible.`,
      },
    ],
    faqs: [
      {
        question: 'Does silicone roof coating void my existing roof warranty?',
        answer:
          'No. As certified commercial applicators for leading coating manufacturers (GAF, Carlisle, Henry), our installations provide an independent manufacturer-backed warranty that replaces expired underlying warranties.',
      },
      {
        question: 'How do you detect wet insulation before applying commercial roof coatings?',
        answer:
          'We conduct evening infrared thermal scans and non-destructive core samples. Any wet insulation boards are cut out and replaced with dry polyisocyanurate before coatings are sprayed.',
      },
    ],
    relatedServices: [
      { name: 'Commercial Roofing Solutions', slug: 'commercial-roofing' },
      { name: 'Commercial Roof Inspection', slug: 'commercial-roof-inspection' },
      { name: 'Industrial Roofing Contractors', slug: 'industrial-roofing' },
      { name: 'Roof Coating & Restoration', slug: 'roof-coating' },
    ],
    tags: ['Commercial Roofing', 'TPO Roofing', 'PVC Membrane', 'Silicone Roof Coating', 'Title 24'],
  },
  {
    slug: 'what-is-built-up-roofing-bur',
    title: 'What is Built-Up Roofing (BUR)? Lifespan, Layers & Repair in San Diego',
    seoTitle: 'What is Built Up Roofing (BUR)? San Diego Commercial Guide',
    seoDescription: 'Comprehensive guide to built-up roofing (BUR) and modified bitumen in San Diego. Multi-ply tar and gravel layers, repair procedures, and maintenance.',
    summary:
      'What is built up roofing? Explore the multi-ply architecture of traditional BUR and modern polymer-modified bitumen. Learn how redundant asphalt plies deliver decades of puncture-resistant performance.',
    coverImage: '/images/services/modified-bitumen.jpg',
    category: 'Commercial Roofing',
    publishedAt: '2026-02-05T08:00:00Z',
    updatedAt: '2026-09-03T09:00:00Z',
    readTimeMinutes: 9,
    author: {
      name: 'Rise Up Roofing Engineering',
      role: 'Commercial Flat Roof Specialist',
      license: 'CSLB #1096492 (Class B & C-39)',
    },
    tableOfContents: [
      { id: 'definition', title: 'What is Built-Up Roofing (BUR)?' },
      { id: 'anatomy-of-bur', title: 'The Anatomy of a Multi-Ply BUR System' },
      { id: 'bur-vs-mod-bit', title: 'BUR vs Modern Modified Bitumen (SBS & APP)' },
      { id: 'common-failure-modes', title: 'Diagnosing BUR Leaks & Failure Modes' },
      { id: 'repair-protocols', title: 'Built Up Roof Repair & Restoration Protocols' },
      { id: 'title-24-granules', title: 'California Cool Roof Cap Sheet Mandates' },
    ],
    sections: [
      {
        id: 'definition',
        title: 'What is Built-Up Roofing (BUR)?',
        content: `What is built up roofing? Built-up roofing, commonly abbreviated as BUR and historically known as "tar and gravel" roofing, has been the reliable cornerstone of North American commercial flat roofing for more than 120 years.

A BUR system is composed of multiple alternating layers of bitumen (asphalt or coal tar pitch) and reinforcing fabric plies (fiberglass felts or polyester mats), topped with a protective surfacing layer such as aggregate gravel or a mineral-granule cap sheet.

Unlike single-ply membranes that rely on a single 45-to-60-mil barrier, a 4-ply BUR system creates a heavy, multi-layered waterproof cushion up to 250 mils thick that provides exceptional resistance to punctures, dropped tools, and mechanical HVAC vibration.`,
      },
      {
        id: 'anatomy-of-bur',
        title: 'The Anatomy of a Multi-Ply BUR System',
        content: `A complete commercial built-up roof system consists of five essential structural components:
1. **Structural Roof Deck:** The foundation substrate (corrugated steel, plywood, or poured concrete).
2. **Thermal Insulation / Coverboard:** Rigid polyisocyanurate insulation fastened or adhered to meet California energy codes.
3. **Base Sheet:** A heavy asphalt-coated fiberglass anchor sheet mechanically attached to the substrate.
4. **Interply Reinforcement Felts:** Two to four plies of fiberglass felts laminated with continuous moppings of hot asphalt or cold low-odor adhesive.
5. **Surfacing Cap Sheet / Ballast:** Flood coat of asphalt embedded with gravel or an SBS mineral-granule cap sheet reflecting sunlight.`,
      },
      {
        id: 'bur-vs-mod-bit',
        title: 'BUR vs Modern Modified Bitumen (SBS & APP)',
        content: `Polymer-modified bitumen is the modern technological evolution of traditional built-up roofing:
- **SBS (Styrene-Butadiene-Styrene):** Infuses synthetic rubber into asphalt, providing extraordinary elasticity and cold-weather elongation that accommodates building thermal movement.
- **APP (Atactic Polypropylene):** Infuses plastic polymers, providing high resistance to Southern California UV degradation.

Modified bitumen can be installed using clean cold-applied adhesives or self-adhering membranes, eliminating the hot tar kettles and heavy fumes of legacy BUR.`,
      },
      {
        id: 'common-failure-modes',
        title: 'Diagnosing BUR Leaks & Failure Modes',
        content: `While built-up roofs are tough, age and sun exposure eventually manifest in recognizable symptoms:
- **Alligatoring:** Deep crazing patterns in the asphalt flood coat caused by loss of volatile oils under UV rays.
- **Blisters & Ridging:** Trapped moisture or air expanding beneath plies during hot summer days.
- **Flashing Splits:** Thermal movement pulling asphalt away from parapet walls, expansion joints, or drain collars.`,
      },
      {
        id: 'repair-protocols',
        title: 'Built Up Roof Repair & Restoration Protocols',
        content: `When executing built up roof repair in San Diego, surgical accuracy prevents full replacement:
1. **Core Moisture Survey:** Non-destructive infrared imaging pinpoints any trapped moisture within insulation.
2. **Surgical Blister Extraction:** Blisters are sliced open, dried, re-laid, and reinforced with woven polyester mesh and elastomeric mastic.
3. **Seamless Silicone Fluid Overlay:** Aged BUR roofs can be thoroughly power-washed, primed, and coated with a 50-mil seamless silicone envelope, restoring complete watertight integrity without tear-off.`,
      },
      {
        id: 'title-24-granules',
        title: 'California Cool Roof Cap Sheet Mandates',
        content: `Traditional black gravel BUR roofs absorb enormous amounts of solar heat, driving rooftop temperatures past 175°F. Modern California Title 24 regulations require commercial low-slope roofs to feature cool reflective surfaces.

By installing high-albedo mineral cap sheets or applying bright white fluid silicone restorations, building owners achieve compliance while substantially lowering indoor cooling overhead.`,
      },
    ],
    faqs: [
      {
        question: 'How long does a built-up roof (BUR) last in San Diego?',
        answer:
          'A properly installed 3-ply or 4-ply BUR or modified bitumen system typically lasts 20 to 30 years in Southern California. Routine bi-annual inspections and prompt flashing maintenance can extend service life beyond 35 years.',
      },
      {
        question: 'Can you walk on a built-up roof without damaging it?',
        answer:
          'Yes. The multiple laminated plies and dense mineral surfacing make BUR far more resistant to maintenance foot traffic than lightweight single-ply membranes.',
      },
    ],
    relatedServices: [
      { name: 'Modified Bitumen & BUR Roofing', slug: 'modified-bitumen' },
      { name: 'Commercial Roofing Solutions', slug: 'commercial-roofing' },
      { name: 'Commercial Roof Inspection', slug: 'commercial-roof-inspection' },
    ],
    tags: ['Built Up Roofing', 'BUR', 'Modified Bitumen', 'Commercial Flat Roofs', 'San Diego'],
  },
  {
    slug: 'california-title-24-cool-roof-guide',
    title: 'California Title 24 Cool Roof Requirements: Compliance Guide for San Diego',
    seoTitle: 'CA Title 24 Cool Roof Guide San Diego | Rise Up Roofing',
    seoDescription: 'Complete homeowner and commercial guide to California Title 24 Cool Roof mandates in San Diego. Climate zones 7 & 10, solar reflectance, and rebates.',
    summary:
      'Understand California Title 24 Part 6 cool roof mandates for San Diego County. Learn required Solar Reflectance Index (SRI) values, compliant materials, and utility bill reductions.',
    coverImage: '/images/services/residential-roofing.jpg',
    category: 'Energy Efficiency',
    publishedAt: '2026-02-14T08:00:00Z',
    updatedAt: '2026-09-04T10:00:00Z',
    readTimeMinutes: 7,
    author: {
      name: 'Rise Up Energy & Sustainability Team',
      role: 'Certified Title 24 Building Compliance',
      license: 'CSLB #1096492 (Class B & C-39)',
    },
    tableOfContents: [
      { id: 'what-is-title-24', title: 'What is California Title 24 Part 6?' },
      { id: 'san-diego-climate-zones', title: 'San Diego Climate Zones: Zone 7 vs Zone 10' },
      { id: 'sri-metrics', title: 'Understanding Aged Solar Reflectance & Thermal Emittance' },
      { id: 'compliant-materials', title: 'Compliant Roofing Materials (Shingle, Tile, Metal & Flat)' },
      { id: 'financial-benefits', title: 'Energy Savings & SDG&E Rebate Opportunities' },
    ],
    sections: [
      {
        id: 'what-is-title-24',
        title: 'What is California Title 24 Part 6?',
        content: `California’s Building Energy Efficiency Standards (Title 24, Part 6) are among the most stringent environmental building codes in the nation. Updated every three years by the California Energy Commission (CEC), Title 24 mandates that all residential and commercial re-roofing projects that replace more than 50% of the roof area must incorporate high-reflectivity "Cool Roof" materials.

The goal of cool roofing is twofold: reduce indoor cooling loads for homeowners and mitigate the "Urban Heat Island" effect across Southern California metropolitan regions.`,
      },
      {
        id: 'san-diego-climate-zones',
        title: 'San Diego Climate Zones: Zone 7 vs Zone 10',
        content: `San Diego County spans two primary CEC climate zones with distinct compliance thresholds:
- **Climate Zone 7 (Coastal San Diego):** Includes Oceanside, Carlsbad, Encinitas, Del Mar, La Jolla, and San Diego coastal areas. Due to moderating marine layers, cool roof standards are slightly more flexible for steep-slope shingles.
- **Climate Zone 10 (Inland Valley San Diego):** Includes Escondido, San Marcos, Poway, El Cajon, Rancho Bernardo, and Ramona. In Zone 10, intense summer heat triggers strict mandatory cool roof standards for both low-slope flat roofs and steep-slope residential re-roofs.`,
      },
      {
        id: 'sri-metrics',
        title: 'Understanding Aged Solar Reflectance & Thermal Emittance',
        content: `Title 24 evaluates roofing materials using two physical parameters certified by the Cool Roof Rating Council (CRRC):
1. **Solar Reflectance:** The fraction of solar energy reflected away from the roof surface (measured 0.0 to 1.0).
2. **Thermal Emittance:** The relative ability of the roof to radiate absorbed heat back into the atmosphere (measured 0.0 to 1.0).
3. **Solar Reflectance Index (SRI):** A composite score incorporating both metrics. High-performance cool roofs typically require an aged SRI of **75+ for low-slope** and **16+ to 20+ for steep-slope shingles**.`,
      },
      {
        id: 'compliant-materials',
        title: 'Compliant Roofing Materials (Shingle, Tile, Metal & Flat)',
        content: `Modern cool roofs do not have to look like plain white commercial coatings. Today’s manufacturers produce gorgeous architectural materials certified for Title 24:
- **Asphalt Shingles:** Owens Corning TruDefinition Duration Cool and GAF Timberline HDZ RS shingles utilize specially coated granules that reflect invisible infrared light while offering rich designer colors.
- **Concrete & Clay Tiles:** Boral and Eagle cool roof tiles meet Title 24 without altering authentic Mediterranean silhouettes.
- **Standing Seam Metal:** Kynar 500 solar-reflective pigments exceed Title 24 standards across dozens of architectural color finishes.
- **Low-Slope Flat Roofs:** Bright white Carlisle 60-mil TPO or fluid-applied silicone coatings provide SRI ratings exceeding 100.`,
      },
      {
        id: 'financial-benefits',
        title: 'Energy Savings & SDG&E Rebate Opportunities',
        content: `A Title 24 compliant cool roof can lower roof surface temperatures by 40°F to 60°F during peak summer heat waves. This reduces heat transfer into your attic, decreasing air conditioning power consumption by **15% to 25%**.

Combined with SDG&E time-of-use rate structures, homeowners in inland valleys often save hundreds of dollars annually on electric utility bills.`,
      },
    ],
    faqs: [
      {
        question: 'Do I need a city building permit for a Title 24 cool roof in San Diego?',
        answer:
          'Yes. All municipal building departments in San Diego County require a permit for re-roofing and mandate submission of CF-1R Title 24 energy compliance forms. Rise Up handles all permit filings and compliance documentation.',
      },
      {
        question: 'Are Title 24 cool shingles more expensive than regular shingles?',
        answer:
          'The price difference is minimal—typically only 3% to 5% more for premium cool shingles—an investment that is quickly recovered through lower air conditioning bills.',
      },
    ],
    relatedServices: [
      { name: 'Residential Roofing Services', slug: 'residential' },
      { name: 'Tile Roofing Installation & Relay', slug: 'tile-roofing' },
      { name: 'Metal Roofing Systems', slug: 'metal-roofing' },
      { name: 'Commercial Roofing Solutions', slug: 'commercial-roofing' },
    ],
    tags: ['Title 24', 'Cool Roofs', 'Energy Efficiency', 'San Diego Climate Zones', 'CRRC'],
  },
  {
    slug: 'home-remodeling-costs-san-diego',
    title: 'San Diego Home Remodeling & Addition Costs: 2026 Price & Permitting Guide',
    seoTitle: 'San Diego Home Remodeling Costs 2026 | Rise Up Roofing',
    seoDescription: 'Comprehensive guide to San Diego home remodeling and addition costs. Room additions ($275-$450/sq ft), ADUs, kitchen remodels, and deck building.',
    summary:
      'Planning a home remodel or addition in San Diego? Get realistic 2026 price benchmarks for room additions, ADU construction, kitchen remodels, and custom Trex decks, plus permitting requirements.',
    coverImage: '/images/services/home-additions.jpg',
    category: 'Home Construction',
    publishedAt: '2026-03-01T08:00:00Z',
    updatedAt: '2026-09-05T12:00:00Z',
    readTimeMinutes: 11,
    author: {
      name: 'Rise Up General Construction Division',
      role: 'Licensed Class B General Contractor',
      license: 'CSLB #1096492 (Class B & C-39)',
    },
    tableOfContents: [
      { id: 'market-overview', title: 'The San Diego Home Remodeling Market in 2026' },
      { id: 'room-addition-costs', title: 'Room Additions & Second-Story Expansions ($/sq ft)' },
      { id: 'adu-costs', title: 'Accessory Dwelling Units (ADUs) & Garage Conversions' },
      { id: 'kitchen-bath-costs', title: 'Kitchen Remodeling & Luxury Bath Renovation Costs' },
      { id: 'deck-outdoor-costs', title: 'Custom Decks & Outdoor Living Construction Costs' },
      { id: 'permitting-timeline', title: 'San Diego City & County Permitting Timelines' },
    ],
    sections: [
      {
        id: 'market-overview',
        title: 'The San Diego Home Remodeling Market in 2026',
        content: `With San Diego single-family home prices hovering near historic highs and mortgage interest rates remaining elevated, thousands of coastal and inland homeowners are choosing to "remodel in place" rather than selling and upgrading.

Expanding your home’s footprint or renovating tired living spaces creates immediate lifestyle enjoyment while adding substantial appraised market equity. As licensed Class B general contractors and C-39 roofing specialists, Rise Up provides transparent, realistic pricing data to help homeowners plan their investments.`,
      },
      {
        id: 'room-addition-costs',
        title: 'Room Additions & Second-Story Expansions ($/sq ft)',
        content: `In San Diego County, residential room additions typically cost between **$275 and $450+ per square foot**.
- **Ground-Floor Bump-Out (300–500 sq ft):** Total investment ranges from **$85,000 to $180,000**.
- **Second-Story Vertical Addition (600–1,200 sq ft):** Requires foundation reinforcing and structural shear walls, ranging from **$190,000 to $380,000+**.
- **Primary Bedroom Suite Addition:** Includes luxury curbless bath and walk-in closets, typically **$110,000 to $225,000**.

Because Rise Up manages both structural framing and master roofing weatherproofing in-house, we eliminate the costly sub-contractor markups typical of conventional builders.`,
      },
      {
        id: 'adu-costs',
        title: 'Accessory Dwelling Units (ADUs) & Garage Conversions',
        content: `California’s progressive ADU laws make adding a secondary dwelling unit one of the highest-yield real estate investments in San Diego:
- **Garage Conversion ADU (400–500 sq ft):** Ranges between **$115,000 and $175,000**. Uses existing framing and foundation.
- **Detached New-Construction ADU (600–1,000 sq ft):** Ranges between **$210,000 and $365,000**. Includes trenching for water/sewer lateral lines, electrical subpanels, and solar panels.

In San Diego’s rental market, a modern 1-bedroom ADU commands **$2,200 to $3,400 per month**, delivering a strong recurring cash-on-cash return.`,
      },
      {
        id: 'kitchen-bath-costs',
        title: 'Kitchen Remodeling & Luxury Bath Renovation Costs',
        content: `Kitchens and bathrooms yield the highest return on investment in residential construction:
- **Mid-Range Kitchen Remodel:** Semi-custom cabinets, quartz countertops, new appliances, tile backsplash: **$32,000 to $58,000**.
- **High-End Architectural Kitchen Remodel:** Load-bearing wall removal for open-concept floor plan, custom waterfall islands, luxury appliances: **$68,000 to $130,000+**.
- **Primary Luxury Bathroom Remodel:** Curbless zero-threshold walk-in shower, freestanding soaking tub, dual vanity, radiant heated tile flooring: **$24,000 to $55,000**.`,
      },
      {
        id: 'deck-outdoor-costs',
        title: 'Custom Decks & Outdoor Living Construction Costs',
        content: `Southern California’s climate makes outdoor living space an extension of your home:
- **Trex Composite Decking:** Ranges from **$45 to $85 per square foot installed**. Requires zero staining, painting, or splinter remediation.
- **Hillside Cantilevered View Decks:** Requires geotechnical caissons and engineered steel posts, ranging from **$28,000 to $75,000+**.
- **Covered Patio Additions:** Heavy-timber Douglas Fir with tongue-and-groove cedar ceilings and recessed LED lighting: **$16,000 to $42,000**.`,
      },
      {
        id: 'permitting-timeline',
        title: 'San Diego City & County Permitting Timelines',
        content: `Permitting is a critical variable in project scheduling:
- **City of San Diego DSD (Development Services Department):** Typical plan check review takes 6 to 12 weeks for room additions and ADUs. Expedited ADU programs can cut this to 4 to 6 weeks.
- **County of San Diego (Unincorporated):** Plan checks typically run 4 to 8 weeks.
- **Coastal Overlay Zone:** Properties west of Interstate 5 may require Coastal Commission clearance if altering building height or exterior envelope. Rise Up handles all drafting, engineering calculations, and city submittals.`,
      },
    ],
    faqs: [
      {
        question: 'Do I need architectural plans and engineering for a room addition?',
        answer:
          'Yes. All room additions and ADUs require stamped structural engineering calculations, architectural site plans, and California Title 24 energy calculations. Rise Up provides full design-build drafting and engineering services in-house.',
      },
      {
        question: 'Can I finance my home addition or remodel project?',
        answer:
          'Yes. We offer zero-down payment plans and low monthly financing options with terms extending up to 10 to 12 years to keep your remodeling project manageable.',
      },
    ],
    relatedServices: [
      { name: 'General Construction & Decks', slug: 'construction' },
      { name: 'Custom Home & Room Additions', slug: 'home-additions' },
      { name: 'ADU Construction Contractors', slug: 'adu-construction' },
      { name: 'Custom Deck Builder & Balconies', slug: 'deck-builder' },
    ],
    tags: ['Home Remodeling Costs', 'Room Additions', 'ADU Construction', 'Deck Builders', 'San Diego Costs'],
  },
  {
    slug: 'emergency-roof-leak-triage-san-diego',
    title: 'Emergency Roof Leak Triage in San Diego: First 60 Minutes Protocol',
    seoTitle: 'Roof Leaking Now? 60-Min San Diego Triage | Rise Up',
    seoDescription: 'Active roof leak in San Diego? Follow our 60-minute triage checklist to stop drywall collapse, trace moisture & document insurance claims. 24/7 dispatch.',
    summary: 'When storm rains trigger a sudden ceiling leak, taking immediate emergency action protects structural framing and prevents thousands in drywall damage. Step-by-step triage guide from licensed C-39 roofers.',
    coverImage: '/images/services/roof-repair.jpg',
    category: 'Residential Roofing',
    publishedAt: '2026-02-15T08:00:00Z',
    updatedAt: '2026-10-11T12:00:00Z',
    readTimeMinutes: 7,
    author: {
      name: 'Rise Up Rapid Response Team',
      role: 'Emergency Leak Specialists',
      license: 'CSLB #1096492 (C-39 & Class B)',
    },
    tableOfContents: [
      { id: 'first-15-minutes', title: 'The First 15 Minutes: Containment & Electrical Safety' },
      { id: 'ceiling-relief-hole', title: 'The Ceiling Relief Hole: Preventing Sudden Collapse' },
      { id: 'leak-origin-tracing', title: 'Tracing the Source: Why Leaks Travel Away from Drips' },
      { id: 'emergency-tarping', title: 'Emergency Storm Tarping: Safe Protocols' },
      { id: 'insurance-documentation', title: 'Insurance Photo Documentation Checklist' },
      { id: 'permanent-repair', title: 'Permanent Waterproof Repair vs Cosmetic Patch' },
    ],
    sections: [
      {
        id: 'first-15-minutes',
        title: 'The First 15 Minutes: Containment & Electrical Safety',
        content: `When Southern California experiences intense atmospheric river storm events, dormant roof weaknesses suddenly manifest as brown water stains and steady drips from drywall ceilings. The first fifteen minutes of discovering an active leak determine whether damage is confined to a minor repair or escalates into structural framing rot and ruined flooring.

First, identify if the water is dripping near electrical fixtures, ceiling fans, or recessed lighting. If moisture is entering through or pooling around electrical boxes, immediately go to your main breaker panel and shut off power to that circuit. Never touch wet switches or damp fixtures while standing on moist flooring.

Second, place deep plastic bins or buckets directly under the drip. Lay down heavy towels or plastic painter's sheeting around the perimeter to catch bouncing droplets and prevent hardwood floor cupping.`,
        highlights: [
          'De-energize circuit breakers immediately if water enters near ceiling light fixtures or outlets.',
          'Contain water with high-rim buckets; place towels around perimeter to protect hardwood and laminate.',
          'Move high-value electronics and furniture out of the drip perimeter immediately.',
        ],
      },
      {
        id: 'ceiling-relief-hole',
        title: 'The Ceiling Relief Hole: Preventing Sudden Collapse',
        content: `Many homeowners are terrified of piercing their drywall ceiling, but poking a small relief hole is the single most critical triage step you can take.

When rainwater penetrates roof decking, it pools on top of horizontal drywall sheets. Drywall acts like a sponge, absorbing gallons of water until the paper backing saturates. Once the weight exceeds the holding capacity of drywall screws, a 10-foot section can collapse instantaneously without warning, shattering fixtures and saturating everything beneath it.

To safely relieve hydrostatic pressure:
1. Locate the center of the water bulge or sagging drywall blister.
2. Position a five-gallon bucket directly beneath the center point.
3. Using a long screwdriver, awl, or nail on a pole, carefully pierce a single 1/4-inch hole in the center of the sag.
4. Step back immediately as trapped water drains into the bucket in a controlled stream.

A 1/4-inch hole costs under $100 to patch and spackle, whereas an entire collapsed ceiling costs $2,500 to $6,000+ in hazmat remediation, insulation replacement, and drywall hanging.`,
        highlights: [
          'Water pooling on drywall creates sudden collapse hazards; controlled drainage prevents disaster.',
          'Puncture a single 1/4-inch hole in the lowest point of the sagging blister to funnel water into a bucket.',
          'Small relief holes save thousands of dollars compared to whole-room ceiling collapse.',
        ],
      },
      {
        id: 'leak-origin-tracing',
        title: 'Tracing the Source: Why Leaks Travel Away from Drips',
        content: `One of the most perplexing realities of residential roofing is that water rarely enters the roof directly above where it drips into the ceiling.

Water follows the path of least resistance through gravity and capillary suction. On pitched tile or shingle roofs, wind-driven rain might enter through a cracked pipe boot collar or an unsealed ridge cap 20 feet up the slope. The water hits the underlayment, travels down a rafter timber, crosses a horizontal ceiling joist, and only drips down into drywall when it encounters a low spot or drywall seam.

Rise Up Roofing deploys calibrated FLIR infrared thermal cameras during inspections. Because wet insulation and drywall conduct heat differently than dry building materials, thermal imaging reveals the invisible moisture trail through rafters and insulation straight back to the true exterior roof penetration.`,
      },
      {
        id: 'emergency-tarping',
        title: 'Emergency Storm Tarping: Safe Protocols',
        content: `Never attempt to climb onto a wet, slippery tile or shingle roof during an active rainstorm. Wet Spanish tile and steep pitched roofs are slip hazards that can result in catastrophic falls.

If emergency weatherproofing is required during active rainfall:
- **Professional Priority Dispatch:** Call a licensed roofing contractor equipped with OSHA fall-arrest harnesses, roof ropes, and ladder stabilizers.
- **Sandbag & Furring Strip Securing:** Professional emergency tarping involves rolling heavy-duty UV-resistant woven poly tarps over the roof ridge line and fastening them with 2x4 furring wood strips and neoprene screws, or securing them with weighted sandbags. Tarps should never be anchored by putting loose bricks or concrete pavers that can slide off in high winds.
- **Temporary Mastic Sealant:** For localized flashing leaks, wet-surface elastomeric sealants that cure underwater can be applied to halt active intrusion until permanent decking repairs can be completed.`,
        highlights: [
          'Never climb onto a wet roof during rainstorms; tile roofs become frictionless ice rinks when wet.',
          'Tarps must wrap over the ridge cap so rainwater sheds over the top rather than draining underneath.',
          'Rise Up provides 24/7 priority emergency dispatch with a 60-to-90 minute response window across San Diego County.',
        ],
      },
      {
        id: 'insurance-documentation',
        title: 'Insurance Photo Documentation Checklist',
        content: `If your roof leak stems from a sudden covered peril—such as severe wind blowing off shingles, tree limbs puncturing the deck, or atmospheric storm damage—your homeowner insurance policy may cover interior water damage restoration.

Follow this documentation checklist before cleaning up:
1. **Wide-Angle Overview:** Photograph the entire room showing the relationship between the ceiling leak, floor damage, and personal property.
2. **Close-Up Damage Shots:** Take sharp, well-lit photos of sagging drywall, ruined insulation, water rings, and damaged flooring.
3. **Save Compromised Items:** Do not throw away water-damaged electronics or high-value furniture until the insurance adjuster has inspected them or given written permission.
4. **Professional Scope of Work:** Have Rise Up provide an official itemized contractor assessment detailing the storm-induced exterior entry point, thermal moisture perimeter, and rebuild estimate.`,
      },
      {
        id: 'permanent-repair',
        title: 'Permanent Waterproof Repair vs Cosmetic Patch',
        content: `Temporary patches and roofing tar only buy a few days of protection. A permanent repair requires diagnosing and fixing the root cause:
- **Tile Roofs:** Stripping back a 10x10 foot section of tiles around the leak, removing rotted sheathing, installing dual-ply high-temperature synthetic underlayment, sealing flashings with ASTM-certified polyurethane, and resetting original tiles.
- **Shingle Roofs:** Replacing damaged shingles with matching Owens Corning duration architectural shingles, replacing rusted chimney step flashings, and installing ice and water shield membrane in valleys.
- **Commercial Flat Roofs:** Robotic heat-welding a new TPO or PVC membrane patch over dry core insulation and sealing perimeter scuppers.`,
      },
    ],
    faqs: [
      {
        question: 'How quickly can Rise Up Roofing respond to an active leak in San Diego?',
        answer: 'During storm events, our emergency dispatch crews operate 24/7 across San Diego County, typically arriving on-site within 60 to 90 minutes with temporary tarping, water-containment equipment, and thermal diagnostics.',
      },
      {
        question: 'Will insurance pay for my leaking roof repair?',
        answer: 'Homeowners insurance generally covers interior water damage and structural roof repairs if the leak was caused by a sudden, accidental storm event (like wind tearing off shingles or fallen branches). Insurance typically does not cover wear-and-tear degradation of old underlayment. We provide itemized photo reports formatted for claims adjusters.',
      },
      {
        question: 'Can you fix a roof leak permanently while it is still raining?',
        answer: 'Permanent repairs require dry wood decking (under 15% moisture content) for adhesives and synthetic underlayments to bond properly. During active rain, we execute emergency temporary tarping and water-diversion seals. Once the storm clears, we return to perform the permanent, code-compliant reconstruction.',
      },
    ],
    relatedServices: [
      { name: 'Roof Repair & Leak Detection', slug: 'roof-repair' },
      { name: 'Roof Inspection & Thermal Diagnostics', slug: 'roof-inspection' },
      { name: 'Tile Roofing Installation & Relay', slug: 'tile-roofing' },
    ],
    tags: ['Roof Leak Repair', 'Emergency Roofing', 'San Diego Storm Repair', 'Ceiling Leaks', 'Insurance Claims'],
  },
  {
    slug: 'commercial-tpo-vs-pvc-roofing-san-diego',
    title: 'Commercial TPO vs PVC Roofing in San Diego: The Engineering Comparison',
    seoTitle: 'TPO vs PVC Flat Roofs San Diego | Title 24 | Rise Up',
    seoDescription: 'Compare commercial TPO vs PVC single-ply roofing in San Diego: Title 24 SRI cool roofs, grease & chemical resistance, costs & 25-yr NDL warranties.',
    summary: 'Detailed engineering breakdown of TPO vs PVC single-ply membranes for San Diego commercial warehouses, retail centers, restaurant properties, and industrial facilities.',
    coverImage: '/images/services/commercial-roofing.jpg',
    category: 'Commercial Roofing',
    publishedAt: '2026-03-01T08:00:00Z',
    updatedAt: '2026-10-11T12:00:00Z',
    readTimeMinutes: 9,
    author: {
      name: 'Rise Up Commercial Systems Division',
      role: 'Certified Single-Ply Technicians',
      license: 'CSLB #1096492 (C-39)',
    },
    tableOfContents: [
      { id: 'molecular-breakdown', title: 'TPO vs PVC: Molecular Chemistry & Flexibility' },
      { id: 'title-24-cool-roofs', title: 'California Title 24 Solar Reflectance (SRI) Mandates' },
      { id: 'chemical-grease-resistance', title: 'Chemical, Grease & Acid Resistance for Industrial Uses' },
      { id: 'welding-seam-integrity', title: 'Hot-Air Seam Welding: Robotic Varimat vs Hand Welds' },
      { id: 'ndl-warranties', title: '20 to 25-Year NDL (No Dollar Limit) Manufacturer Coverage' },
      { id: 'cost-lifecycle-roi', title: 'Installed Cost per Sq Ft & 30-Year Lifecycle Analysis' },
    ],
    sections: [
      {
        id: 'molecular-breakdown',
        title: 'TPO vs PVC: Molecular Chemistry & Flexibility',
        content: `When commercial property owners, facility engineers, and HOA boards evaluate flat and low-slope roofing systems in San Diego, thermoplastic single-ply membranes represent over 80% of new commercial installations. The two market leaders are Thermoplastic Polyolefin (TPO) and Polyvinyl Chloride (PVC).

While both systems are white, heat-welded thermoplastic membranes, their chemical formulation dictates drastically different performance profiles:
- **TPO (Thermoplastic Polyolefin):** Formulated from ethylene propylene rubber polymerized with polypropylene. TPO contains no added liquid plasticizers; its flexibility is inherent to its rubber-polyolefin polymer backbone. This gives TPO exceptional UV resistance, high tear and puncture resistance, and long-term dimensional stability under intense California sunshine.
- **PVC (Polyvinyl Chloride):** Formulated from vinyl chloride combined with liquid or solid plasticizers (such as DuPont™ Elvaloy® KEE). PVC has been installed successfully for over 50 years. Its primary engineering advantage is unmatched resistance to animal fats, oils, jet fuels, and harsh chemical airborne exhaust.`,
        highlights: [
          'TPO is naturally flexible without plasticizers, offering industry-leading UV resistance at a competitive price.',
          'PVC contains chemical-resistant polymers engineered specifically for restaurants, food processing, and chemical exhaust.',
          'Both systems utilize hot-air welded seams that are physically stronger than the membrane itself.',
        ],
      },
      {
        id: 'title-24-cool-roofs',
        title: 'California Title 24 Solar Reflectance (SRI) Mandates',
        content: `Under California's Title 24 Part 6 Building Energy Efficiency Standards, all non-residential flat roof replacements and new builds must satisfy strict Solar Reflectance Index (SRI) thresholds. In Climate Zones 7, 8, 9, 10, and 14 across San Diego County, low-slope roofs require a minimum aged SRI of 64 or an initial SRI of 82.

Both white TPO and white PVC easily exceed California Title 24 standards:
- **TPO Initial SRI:** Typically 100 to 104, reflecting up to 87% of solar radiant energy.
- **PVC Initial SRI:** Typically 98 to 103, reflecting up to 85% of solar heat.

By reflecting solar radiation rather than absorbing it like black asphalt built-up roofs (which reach surface temperatures of 165°F to 185°F), cool single-ply roofs maintain surface temperatures within 10°F to 15°F of ambient air. This slashes facility air conditioning cooling loads by 15% to 35% during peak summer months.`,
      },
      {
        id: 'chemical-grease-resistance',
        title: 'Chemical, Grease & Acid Resistance for Industrial Uses',
        content: `The critical selection criterion between TPO and PVC is what is exhausting onto the roof:
- **Restaurants & Food Facilities:** Commercial kitchens exhaust vaporized animal fats and cooking oils through rooftop exhaust fans. Animal grease rapidly dissolves and swells standard TPO membranes, turning them into gummy, perforated sheets within 12 to 24 months. For restaurants, dining halls, and bakeries, PVC (or KEE-modified PVC) is mandatory because it is completely impervious to animal fats.
- **Warehouses & Logistics Centers:** Logistics facilities, distribution centers, and office parks with standard HVAC units experience zero animal fat exhaust. For these facilities, 60-mil or 80-mil TPO delivers superior puncture resistance against foot traffic and rooftop maintenance contractors at 20% to 30% lower material cost.
- **Industrial & Aerospace Facilities:** For facilities venting acids, jet fuels, or harsh solvents, specialized chemical-resistant PVC formulations provide guaranteed containment.`,
        highlights: [
          'Restaurants, commercial kitchens, and food processing plants must specify PVC due to animal grease.',
          'Warehouses, distribution hubs, and retail centers maximize ROI with 60-mil or 80-mil TPO membranes.',
          'Chemical manufacturing facilities require specialized DuPont™ Elvaloy® KEE formulations.',
        ],
      },
      {
        id: 'welding-seam-integrity',
        title: 'Hot-Air Seam Welding: Robotic Varimat vs Hand Welds',
        content: `Unlike black EPDM rubber roofs (which rely on chemical adhesive tapes that degrade after 10 to 15 years), both TPO and PVC are thermoplastic materials joined through hot-air fusion welding.

Rise Up utilizes computerized Leister Varimat V2 robotic hot-air welders. The automated machine traverses roof laps at calibrated speeds, heating the overlapping membrane interfaces to 1,000°F–1,150°F before applying weighted pressure rollers. This fuses the top and bottom sheets into a monolithic, homogenous weld.

In peel tests, properly hot-air welded seams exhibit "film tearing" bond strength—meaning the actual membrane tears before the fused seam separates. Detailed penetrations around HVAC curbs, scuppers, and vent pipes are sealed by certified hand-welders with Leister Triac heat guns and tested with a blunted inspection pick.`,
      },
      {
        id: 'ndl-warranties',
        title: '20 to 25-Year NDL (No Dollar Limit) Manufacturer Coverage',
        content: `For commercial property owners and institutional real estate asset managers, the true value of a commercial roof installation is the manufacturer warranty.

As certified commercial installers for Carlisle SynTec, GAF Commercial, and Elevate (Firestone), Rise Up Roofing provides manufacturer-inspected No Dollar Limit (NDL) warranties ranging from 20 to 25 years.

Key benefits of an NDL warranty:
- **Zero Financial Cap:** Unlike standard prorated material warranties that decline in value each year, an NDL warranty pays 100% of the cost to repair roof leaks, regardless of cost.
- **Both Labor & Materials Included:** Covers both defective membrane materials and certified contractor installation labor.
- **Rigorous Third-Party Inspection:** Prior to warranty issuance, a technical field inspector from Carlisle or GAF conducts a comprehensive roof audit, verifying seam welds, flashing details, and fastening densities.`,
        highlights: [
          'NDL warranties provide complete balance-sheet protection with zero out-of-pocket caps for 20 to 25 years.',
          'Requires certified contractor status and third-party manufacturer quality sign-off.',
          'Fully transferable to new building purchasers, enhancing property valuation during sales.',
        ],
      },
      {
        id: 'cost-lifecycle-roi',
        title: 'Installed Cost per Sq Ft & 30-Year Lifecycle Analysis',
        content: `In Southern California commercial construction:
- **60-Mil TPO System:** Typically $6.50 to $10.50 per square foot installed (including mechanically fastened insulation and single-ply membrane).
- **80-Mil Extreme TPO:** Typically $8.00 to $12.50 per square foot, providing enhanced puncture resistance and 25-year NDL eligibility.
- **60-to-80-Mil PVC System:** Typically $9.50 to $14.50 per square foot due to higher raw chemical resin costs.
- **Flute-Fill Metal Retrofit:** For aging corrugated metal warehouses, installing flute-fill polyiso insulation and an overlay TPO membrane costs $5.50 to $8.50/sq ft, saving 40% compared to complete metal tear-offs.`,
      },
    ],
    faqs: [
      {
        question: 'Which is better for a San Diego warehouse roof: TPO or PVC?',
        answer: 'For commercial warehouses and distribution centers without restaurant grease exhaust, 60-mil or 80-mil TPO is generally the superior choice. It provides exceptional tensile strength, outstanding Title 24 cool-roof energy savings, and 20-to-25 year NDL warranties at a lower cost than PVC.',
      },
      {
        question: 'Can you install TPO or PVC over an existing flat roof without tearing it off?',
        answer: 'Yes, California building codes permit a maximum of two roofing layers. If your existing low-slope roof has only one layer and the underlying insulation is dry (verified by thermal scans), we can mechanically attach fanfold or polyiso recovery board and overlay a new single-ply membrane, saving thousands in tear-off and landfill disposal fees.',
      },
      {
        question: 'How long do commercial TPO roof seams last in Southern California?',
        answer: 'Because TPO seams are hot-air welded into a single monolithic layer rather than glued with contact adhesive, the seams remain watertight for the entire 25 to 30+ year lifespan of the membrane.',
      },
    ],
    relatedServices: [
      { name: 'Commercial Roofing Solutions', slug: 'commercial-roofing' },
      { name: 'Industrial Roofing Services', slug: 'industrial-roofing' },
      { name: 'Roof Coating & Restoration', slug: 'roof-coating' },
      { name: 'Commercial Roof Inspection', slug: 'commercial-roof-inspection' },
    ],
    tags: ['TPO Roofing', 'PVC Roofing', 'Commercial Roofing San Diego', 'Title 24 Cool Roof', 'NDL Warranty'],
  },
  {
    slug: 'rancho-san-diego-deck-building-permits-materials',
    title: 'Deck Building in Rancho San Diego: County Permits, WUI Fire Codes & Trex',
    seoTitle: 'Rancho San Diego Deck Permits, WUI Codes & Costs',
    seoDescription: 'Guide to custom deck building in Rancho San Diego & East County: County permit rules, Class A WUI fire codes, Trex vs redwood & hillside caissons.',
    summary: 'Navigating County of San Diego building permits, high wildfire severity WUI requirements, and selecting high-performance composite decking for hillside Rancho San Diego homes.',
    coverImage: '/images/services/deck-builder.jpg',
    category: 'Home Construction',
    publishedAt: '2026-03-15T08:00:00Z',
    updatedAt: '2026-10-11T12:00:00Z',
    readTimeMinutes: 8,
    author: {
      name: 'Rise Up Structural Carpentry Division',
      role: 'Licensed Class B General Builders',
      license: 'CSLB #1096492 (Class B & C-39)',
    },
    tableOfContents: [
      { id: 'permit-requirements', title: 'County of San Diego Deck Permit Thresholds' },
      { id: 'wui-fire-regulations', title: 'Wildland-Urban Interface (WUI) & Class A Fire Materials' },
      { id: 'composite-vs-redwood', title: 'Trex Transcend Composite vs Natural California Redwood' },
      { id: 'hillside-caissons', title: 'Hillside Slope Engineering: Drilled Concrete Caissons' },
      { id: 'cable-view-railings', title: 'Modern Cable Railings & Tempered Glass Balustrades' },
      { id: 'habitable-waterproofing', title: 'Walk-Out Second-Story Decks Over Habitable Living Space' },
    ],
    sections: [
      {
        id: 'permit-requirements',
        title: 'County of San Diego Deck Permit Thresholds',
        content: `Rancho San Diego, Jamul, Mt. Helix, and surrounding East County communities feature breathtaking foothill vistas and expansive outdoor properties. However, building an exterior deck requires adherence to County of San Diego Department of Planning & Development Services (PDS) codes.

Many homeowners ask whether a deck requires a municipal permit. In the County of San Diego:
- **Exempt from Permits:** A detached, ground-level platform deck that is less than 30 inches above adjacent grade at all points, covers less than 200 square feet, and is not attached to a dwelling or serving an exit door does not require a building permit.
- **Permit Required:** Any deck higher than 30 inches above grade, attached directly to the home's structural framing (ledger board), cantilevered, or located on a steep hillside slope requires structural engineering calculations, architectural site plans, and a formal building permit.

Rise Up Roofing & Construction provides turnkey design-build permitting. Our engineers calculate seismic tie-downs, lateral wind loading, soil bearing capacities, and joist spans to ensure rapid plan approval with County plan-checkers.`,
        highlights: [
          'Decks over 30 inches high or attached to the home require County of San Diego building permits.',
          'Unpermitted elevated decks can void homeowner insurance coverage and create serious liability during home sales.',
          'Rise Up handles all blueprints, structural engineering calculations, and building department inspections.',
        ],
      },
      {
        id: 'wui-fire-regulations',
        title: 'Wildland-Urban Interface (WUI) & Class A Fire Materials',
        content: `Much of Rancho San Diego is designated as a High or Very High Fire Hazard Severity Zone (FHSZ) under California Wildland-Urban Interface (WUI) building regulations (CBC Chapter 7A).

In these designated fire zones, traditional softwoods like pine or untreated cedar can act as kindling for windblown wildfire embers. California WUI building codes require exterior decking materials that resist ignition and flame spread:
- **Class A Fire-Rated Composite Decking:** Trex Transcend Lineage and TimberTech AZEK Vintage collections are engineered to meet California WUI ignition-resistant standards, achieving Class A flame-spread ratings.
- **Heavy Timber or Steel Substructures:** Joists and beams must either be minimum 2x6 pressure-treated lumber with ember-resistant flashing tape or non-combustible cold-formed light-gauge steel framing.
- **Enclosed Under-Deck Skirting:** Elevated decks facing open brush slopes must have fire-resistant soffits or non-combustible ember-resistant mesh screens (1/8-inch maximum wire mesh) preventing flying embers from lodging beneath the deck platform.`,
        highlights: [
          'Rancho San Diego properties face strict California CBC Chapter 7A WUI fire regulations.',
          'Class A fire-rated composite decking resists flying embers and reduces wildfire home ignition risk.',
          'Steel joist substructures and 1/8-inch ember screening provide complete fire-safe outdoor living.',
        ],
      },
      {
        id: 'composite-vs-redwood',
        title: 'Trex Transcend Composite vs Natural California Redwood',
        content: `For decades, California redwood was the standard decking material in San Diego. While redwood offers natural beauty initially, East County's microclimate—intense 100°F+ summer UV radiation followed by winter rains—is brutal on natural timber.

Comparison of materials in Rancho San Diego:
- **Natural Redwood:** Requires power washing, stripping, sanding, and restaining every 12 to 18 months. Within 4 to 7 years, redwood boards exposed to direct East County sun begin to check, warp, cup, and develop painful splinters. Total 20-year maintenance costs frequently exceed the initial build price.
- **Trex Transcend Composite:** Engineered with a 95% recycled core encapsulated in a protective polymer shell. Trex never splinters, warps, or rots, and requires zero sanding, staining, or chemical sealing—just an occasional rinse with soapy water. It is backed by a 25-year fade and stain manufacturer warranty.`,
      },
      {
        id: 'hillside-caissons',
        title: 'Hillside Slope Engineering: Drilled Concrete Caissons',
        content: `Homes in Rancho San Diego and Mt. Helix are frequently situated on dramatic hillside slopes to capture panoramic mountain views. Building an elevated deck on sloping terrain requires structural geotechnical engineering:
1. **Soil Bearing Analysis:** Verifying bedrock depth and expansive clay soil characteristics.
2. **Drilled Concrete Caissons:** Drilling 18-to-24-inch diameter foundation piers 6 to 15 feet down to solid bedrock, reinforced with heavy rebar cages.
3. **Elevated Galvanized Post Hardware:** Anchoring heavy 6x6 or 8x8 posts with Simpson Strong-Tie elevated standoff bases that keep timber off wet soil.
4. **Diagonal Seismic X-Bracing:** Installing engineered cross-bracing that resists severe Santa Ana wind gusts and earthquake lateral shear forces.`,
        highlights: [
          'Hillside decks require deep drilled concrete caissons anchored directly to bedrock.',
          'Simpson Strong-Tie structural hardware ensures seismic resistance and lateral stability.',
          'Engineered for 80+ MPH Santa Ana wind events common in East County canyons.',
        ],
      },
      {
        id: 'cable-view-railings',
        title: 'Modern Cable Railings & Tempered Glass Balustrades',
        content: `Traditional 2x2 wood railing balusters obstruct up to 60% of your view. For Rancho San Diego view decks, modern low-profile railing systems maximize sightlines:
- **Marine-Grade 316 Stainless Cable Railing:** Ultra-slim 1/8-inch horizontal cables spaced 3 inches on center provide structural fall protection while virtually disappearing against landscape horizons.
- **Powder-Coated Aluminum Posts:** Architectural textured black or bronze aluminum posts that never rust or require repainting.
- **Tempered Glass View Panels:** 1/2-inch structural tempered glass panels offer crystal-clear panoramic visibility while blocking canyon wind drafts for comfortable evening entertaining.`,
      },
      {
        id: 'habitable-waterproofing',
        title: 'Walk-Out Second-Story Decks Over Habitable Living Space',
        content: `One of the most complex architectural projects is a second-story walk-out deck built over living space, a garage, or a patio room. If the deck surface leaks, water ruins finished ceilings below.

Because Rise Up holds both a C-39 Roofing License and a Class B General Building License, we specialize in seamless waterproof deck construction:
- We install multi-ply elastomeric or PVC pedestrian waterproof walking deck membranes (such as DecTec or Desert Crete systems).
- All deck-to-wall transitions are protected with heavy-gauge soldered metal flashing tucked beneath building paper and siding.
- Composite deck boards can be installed on top of the waterproof membrane using elevated pedestal systems, giving you the luxury of a Trex surface over an ironclad waterproof roof.`,
      },
    ],
    faqs: [
      {
        question: 'How much does it cost to build a custom deck in Rancho San Diego?',
        answer: 'Custom composite deck construction in Rancho San Diego typically ranges from $45 to $85 per square foot installed, with complete projects ranging from $15,000 for standard patio decks to $45,000+ for multi-level hillside view decks with cable railings and concrete caissons.',
      },
      {
        question: 'Do Trex decks get too hot to walk on in Rancho San Diego summers?',
        answer: 'Standard early composites could become hot in direct sun. However, modern collections like Trex Transcend Lineage feature advanced heat-mitigating polymers designed to stay cooler in direct sunlight than traditional composite or dark stained wood.',
      },
      {
        question: 'How long does the County of San Diego deck permit process take?',
        answer: 'Standard deck plan checks through the County of San Diego Planning & Development Services department typically take 3 to 6 weeks. Rise Up manages the entire engineering calculation and plan submittal process on your behalf.',
      },
    ],
    relatedServices: [
      { name: 'Custom Deck Builder & Balconies', slug: 'deck-builder' },
      { name: 'General Construction & Decks', slug: 'construction' },
      { name: 'Custom Home & Room Additions', slug: 'home-additions' },
    ],
    tags: ['Deck Builder Rancho San Diego', 'Trex Composite Decks', 'San Diego County Permits', 'WUI Fire Codes', 'Hillside Decks'],
  },
  {
    slug: 'coastal-tile-roof-underlayment-lifespan',
    title: 'Coastal Tile Roof Underlayment: Why 20-Year Leaks Happen & How to Fix Them',
    seoTitle: 'Why Coastal Tile Roofs Leak at 20 Years | Rise Up',
    seoDescription: 'Why tile roofs in Oceanside, Carlsbad & Encinitas leak at 20 years: marine fog & heat bake felt paper. Learn how a tile relay saves up to 50%.',
    summary: 'An in-depth technical analysis of why coastal North County San Diego tile roofs develop hidden underlayment leaks, and how an engineered lift-and-relay restores 25+ years of watertight protection.',
    coverImage: '/images/services/tile-roofing.jpg',
    category: 'Residential Roofing',
    publishedAt: '2026-04-01T08:00:00Z',
    updatedAt: '2026-10-11T12:00:00Z',
    readTimeMinutes: 8,
    author: {
      name: 'Rise Up Coastal Roofing Specialists',
      role: 'Tile Relay Master Craftsmen',
      license: 'CSLB #1096492 (C-39)',
    },
    tableOfContents: [
      { id: 'coastal-microclimate', title: 'The Coastal Microclimate: Salt Air, Marine Fog & Thermal Cycling' },
      { id: 'underlayment-degradation', title: 'Why Tiles Don\'t Leak But Organic Felt Fails Completely' },
      { id: 'synthetic-vs-peel-stick', title: 'Modern SBS Modified Bitumen & Synthetic Underlayments' },
      { id: 'lift-and-relay-workflow', title: 'The 6-Step Lift & Relay Workflow (Saving 90% of Tiles)' },
      { id: 'eave-bird-stops-mortar', title: 'Upgrading Eave Closures, Valley Metal & Mortar Caps' },
      { id: 'solar-integration', title: 'Integrating Solar Panels with a Tile Underlayment Relay' },
    ],
    sections: [
      {
        id: 'coastal-microclimate',
        title: 'The Coastal Microclimate: Salt Air, Marine Fog & Thermal Cycling',
        content: `From Oceanside and Carlsbad down through Encinitas, Solana Beach, and Del Mar, concrete and clay tile roofs define Southern California coastal architecture. While the ocean views and temperate weather are world-renowned, the local marine microclimate creates unique stressors for residential roofing envelopes.

Coastal North County homes endure heavy morning marine fog ("May Gray" and "June Gloom") carrying airborne ocean salt mist. By midday, intense UV sunshine burns through the fog layer, causing rapid temperature swings of 35°F to 45°F within a few hours.

This constant moisture-drying cycle, combined with corrosive ocean sodium deposits, causes standard galvanized fasteners to rust, valleys to collect damp debris, and builder-grade underlayments to degrade decades ahead of schedule.`,
        highlights: [
          'Coastal marine fog and airborne salt mist corrode unsealed metal valleys and fasteners.',
          'Rapid daily thermal expansion cycles bake fragile organic asphalt felt underlayment.',
          'Coastal tile roofs require 316 stainless fasteners, elevated battens, and premium synthetic membranes.',
        ],
      },
      {
        id: 'underlayment-degradation',
        title: 'Why Tiles Don\'t Leak But Organic Felt Fails Completely',
        content: `The most common misconception among coastal homeowners is: "My roof isn't leaking—none of my tiles are broken!"

Tile roofs are shedding systems, not monolithic waterproof seals. Concrete tiles interlock with gaps designed to shed bulk water, but wind-driven rain naturally penetrates through vertical laps and channels down the drainage plane beneath the tiles.

The actual waterproof envelope of your home is the underlayment installed over the plywood deck. In homes built during the 1990s and early 2000s, builders installed standard 30-lb organic asphalt felt paper. Under the tile, temperatures regularly reach 140°F in summer. Over 18 to 22 years, the volatile oils in asphalt evaporate, leaving the paper brittle like dried autumn leaves. When winter rain hits, water seeps through cracked felt paper directly into structural plywood.`,
      },
      {
        id: 'synthetic-vs-peel-stick',
        title: 'Modern SBS Modified Bitumen & Synthetic Underlayments',
        content: `When Rise Up performs a tile roof restoration, we replace failed organic felt with engineered commercial-grade underlayments designed for 25+ year longevity:
- **Dual-Layer High-Temp Synthetic Underlayment:** Engineered with woven polymer scrims and UV-stabilized coatings. Synthetic underlayments do not rot, dry out, or crack, and maintain elasticity under 240°F thermal loads.
- **SBS Self-Adhering Modified Bitumen (Peel-and-Stick):** For low-pitch tile roofs (under 4:12) or critical eaves and valleys, rubberized asphalt peel-and-stick membranes adhere directly to wood sheathing. When tile fasteners penetrate the membrane, the rubberized SBS asphalt seals tightly around the nail shank, creating an impenetrable gasket seal.`,
        highlights: [
          'Synthetic underlayment will not crack, rot, or degrade under coastal humidity and UV heat.',
          'Self-adhering SBS modified bitumen creates gasket seals around fastener penetrations.',
          'Provides 25-year non-prorated waterproof warranties.',
        ],
      },
      {
        id: 'lift-and-relay-workflow',
        title: 'The 6-Step Lift & Relay Workflow (Saving 90% of Tiles)',
        content: `A tile relay (lift and reset) is the smartest investment for coastal homeowners because concrete and Spanish clay tiles last 75 to 100 years. There is zero reason to throw away thousands of pounds of perfectly good tile.

Rise Up's master relay workflow:
1. **Careful Tile Removal:** Crews systematically remove original tiles, sorting and stacking them safely on the roof and ground.
2. **Deck Inspection & Repair:** We strip failed paper to bare wood, inspect sheathing, and replace rotted plywood or sagging rafters.
3. **Dual-Ply Waterproof Membrane:** Installing high-temp synthetic underlayment with 4-inch side laps and 6-inch end laps fastened with plastic cap nails.
4. **New 26-Gauge Valley Metal & Flashing:** Installing pre-bent galvanized or copper valley pans, chimney step flashings, and plumbing pipe boots.
5. **Tile Reinstallation:** Reinstalling your authentic original tiles using stainless screws or ring-shank nails.
6. **Ridge & Hip Mortar Weather-Sealing:** Packing fresh color-matched mortar on ridge caps with weep holes to allow trapped moisture to escape.`,
      },
      {
        id: 'eave-bird-stops-mortar',
        title: 'Upgrading Eave Closures, Valley Metal & Mortar Caps',
        content: `Proper detail work at edges and penetrations separates master roofers from cut-rate contractors:
- **Eave Bird Stops & Risers:** Installing metal or terracotta bird stops at eaves prevents birds, rodents, and bats from nesting under tiles, while maintaining air ventilation slots.
- **Elevated Batten System:** Installing elevated counter-battens allows rainwater and morning condensation to freely drain under tiles toward gutters without damming up behind horizontal wood strips.
- **Debris-Clearing Valleys:** Installing wide "open" valleys with metal hemmed edges prevents pine needles and eucalyptus leaves from damming water into underlayment seams.`,
      },
      {
        id: 'solar-integration',
        title: 'Integrating Solar Panels with a Tile Underlayment Relay',
        content: `Many coastal homeowners with 18-to-25 year old tile roofs want solar panels, or already have panels installed. Installing solar panels on an aging underlayment is a recipe for disaster—when the roof leaks 3 years later, taking the panels off and reinstalling them costs $4,000 to $8,000 in separate solar technician fees.

Rise Up provides integrated solar detach-and-reset with tile underlayment relays:
- Our licensed electrical team safely unplugs, labels, and dismounts your solar array.
- We perform the complete underlayment relay, installing engineered tile-replacement solar mounts (like QuickMount PV) that flash directly into the waterproof underlayment rather than bolting through cracked tiles.
- We reinstall and commission your solar panels with seamless single-source warranty accountability.`,
      },
    ],
    faqs: [
      {
        question: 'How much does a tile roof lift and relay cost in Oceanside and Carlsbad?',
        answer: 'A tile roof relay typically costs between $5.50 and $9.50 per square foot, ranging from $14,000 to $24,000 for a standard 2,500 sq ft home. This saves homeowners 40% to 55% compared to purchasing new tiles, while delivering the same 25-year non-prorated waterproof security.',
      },
      {
        question: 'How long does a tile roof lift and relay take to complete?',
        answer: 'A typical residential tile relay takes 4 to 7 business days from initial tile removal through deck repairs, membrane installation, tile reinstallation, and ridge mortar packing.',
      },
      {
        question: 'What happens if some of my original tiles break during the relay?',
        answer: 'Concrete tiles are durable, but 5% to 10% may have pre-existing hairline cracks from foot traffic over 20 years. Rise Up sources exact manufacturer matches from local San Diego tile bone-yards, matching profile, color, and weathering within 2 shade units.',
      },
    ],
    relatedServices: [
      { name: 'Tile Roofing Installation & Relay', slug: 'tile-roofing' },
      { name: 'Roof Repair & Leak Detection', slug: 'roof-repair' },
      { name: 'Solar Roofing & Detach/Reset', slug: 'solar-roofing' },
    ],
    tags: ['Tile Roof Relay', 'Tile Underlayment', 'Oceanside Roofing', 'Carlsbad Roof Repair', 'Coastal Roofing'],
  },
  {
    slug: 'roof-replacement-cost-san-diego',
    title: 'San Diego Roof Replacement Cost & Estimate Guide (2026–2027)',
    seoTitle: 'San Diego Roof Replacement Cost & Estimate Guide | Rise Up',
    seoDescription:
      '2026–2027 San Diego roof replacement cost guide: Title 24 cool shingles, tile relays, standing seam metal, flat TPO, deck rot & free estimates.',
    summary:
      'Itemized 2026–2027 San Diego County residential roof replacement and tile relay pricing: Title 24 cool shingles, concrete and Spanish clay tile, standing seam metal, TPO/SBS flat roofs, CRC R908 decking, DSD/PDS permits, and $0-down financing.',
    coverImage: '/images/services/residential-roofing.jpg',
    category: 'Residential Roofing',
    publishedAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    readTimeMinutes: 8,
    author: {
      name: 'Rise Up Technical Team',
      role: 'C-39 Roofing & Class B Estimators',
      license: 'CSLB #1096492 (Class B & C-39)',
    },
    tableOfContents: [
      { id: 'san-diego-roof-cost-summary', title: '2026–2027 San Diego Roof Replacement Cost by System' },
      { id: 'shingle-tile-metal-flat-pricing', title: 'Cool Shingles vs. Tile Relay, Standing Seam Metal & Flat TPO' },
      { id: 'crc-r908-decking-fascia-drivers', title: 'CRC R908 Tear-Off, CDX Decking & Class B Fascia Allowances' },
      { id: 'pitch-access-permits-microclimate', title: 'Pitch, Two-Story Scaffolding, DSD/PDS Permits & Hardware' },
      { id: 'certified-inspection-and-financing', title: '$650 Certified Inspection Credit, Estimates & $0-Down Financing' },
      { id: 'comparing-san-diego-roof-quotes', title: 'How to Audit a San Diego Roof Estimate Line by Line' },
    ],
    sections: [
      {
        id: 'san-diego-roof-cost-summary',
        title: '2026–2027 San Diego Roof Replacement Cost by System',
        content: `Across San Diego County in 2026 and 2027, most residential roof replacements range from $10,500 to $38,000, depending on roof square footage (16 to 32 roofing squares), slope steepness, tear-off layers, and California Title 24 Cool Roof assembly selection.

Materials account for roughly 35% to 45% of total project pricing, while in-house C-39 labor, C&D landfill weight fees, flashing metal, and Class B carpentry drive the remainder. Unlike room additions or ADUs, re-roofing must satisfy California Residential Code (CRC R908) bare-deck rules and Climate Zone 7 or 10 solar reflectance mandates.`,
        highlights: [
          'Architectural Title 24 Cool Shingles (Owens Corning Duration Cool): ~$10,500–$13,500 on compact single-story homes; $14,000–$18,500+ on 2,200–2,800 sq ft roofs.',
          'Tile Underlayment Lift-and-Reset Relay: $14,000–$24,000 reusing 85%–95% of intact concrete or clay tiles.',
          'Full New Spanish Clay Tile: $28,000–$52,000+ including new kiln-fired tile freight, heavy disposal, and framing verification.',
          'Standing Seam Metal & Flat TPO/SBS: $24,000–$42,000+ for 24-gauge Kynar metal; $9,500–$19,500+ for low-slope TPO or 2-ply SBS assemblies.',
        ],
      },
      {
        id: 'shingle-tile-metal-flat-pricing',
        title: 'Cool Shingles vs. Tile Relay, Standing Seam Metal & Flat TPO',
        content: `1. Owens Corning Duration Cool Shingles ($5.50–$8.25/sq ft): CRRC-rated cool granules satisfy Title 24 reflectance rules in Coastal Zone 7 and Inland Zone 10. Turn-key installations average $10,500–$13,500 on 1,400–1,800 sq ft homes and $14,000–$18,500+ on larger multi-gable homes, backed by up to 25-year non-prorated system and workmanship coverage.

2. Tile Relay vs. Full Spanish Clay Tile: In Poway, Carlsbad, Rancho Bernardo, and Oceanside, concrete and clay tiles outlast their 18–25-year #30 felt. A lift-and-reset relay ($14,000–$24,000) swaps failed felt for dual-layer 250°F SBS synthetic membrane and new 26-gauge valleys, saving 40%–55% over new tile. Full Spanish clay tile replacement runs $28,000–$52,000+ due to clay freight, heavy dump fees, and Class B dead-load engineering when converting from shingles.

3. Standing Seam Metal ($24,000–$42,000+): Concealed-fastener 24-gauge Kynar 500 panels deliver WUI Class A non-combustible ember protection for canyon and foothill properties in Ramona, Alpine, Fallbrook, and Scripps Ranch.

4. Low-Slope TPO & SBS Flat Roofs ($9,500–$19,500+): Mid-century ranches and ADUs under 2:12 pitch require tapered polyiso drainage, white 60-mil Title 24 TPO, or 2-ply granulated SBS modified bitumen.`,
      },
      {
        id: 'crc-r908-decking-fascia-drivers',
        title: 'CRC R908 Tear-Off, CDX Decking & Class B Fascia Allowances',
        content: `Under CRC R908, roofs with two legacy shingle layers, brittle tile felt, or moisture staining must be stripped to clean wood decking before new membranes go down. Hauling 3 to 10+ tons of composition debris or concrete tile adds $1,200 to $3,500 in labor and C&D landfill fees.

Many 1950s–1980s homes in La Mesa, El Cajon, and Escondido still have spaced 1x4 or 1x6 skip-sheeting. Re-decking with 1/2-inch or 5/8-inch structural CDX plywood—or replacing delaminated sheets around valleys and pipe boots—typically costs $95 to $145 per 4x8 sheet installed.

Because Rise Up holds dual CSLB #1096492 C-39 Roofing and Class B General Building licenses, our in-house framing carpenters also replace rotted Douglas Fir fascia boards and rafter tails ($1,200–$3,800 typical allowance) without subcontractor markups.`,
        highlights: [
          'CRC R908 bare-deck tear-off prevents trapped moisture and protects up to 25-year system warranties.',
          'CDX plywood re-decking runs $95–$145 per 4x8 sheet; skip-sheeting requires solid CDX conversion for shingle nailing.',
          'Dual C-39 + Class B licensing handles fascia, rafter-tail, and cricket framing under one schedule.',
        ],
      },
      {
        id: 'pitch-access-permits-microclimate',
        title: 'Pitch, Two-Story Scaffolding, DSD/PDS Permits & Hardware',
        content: `Steep 7:12 to 10:12 roof pitches, two-story eaves, tight La Jolla or Coronado lot lines, and hillside access require roof jacks, harness staging, or perimeter scaffolding—adding $1,500 to $4,500 in safety setup. Solar detach-and-reset with waterproof tile-replacement stanchions typically adds $3,000 to $6,500 when coordinated during reroofing.

Permitting depends on jurisdiction: City of San Diego projects route through DSD (Development Services Department), unincorporated communities like Fallbrook, Lakeside, and Valley Center route through County PDS (Planning & Development Services), and North County cities run municipal portals. Permit fees, Title 24 CF1R/CF2R Cool Roof filings, and mid-roof sheathing inspections typically add $450 to $950.

Microclimate hardware matters too: homes within three miles of the coast require 316 stainless steel fasteners and 16-oz copper or Kynar-coated flashings (+$900–$2,400) against salt spray, while 100°F+ inland valleys rely on balanced ridge ventilation and 250°F SBS membranes.`,
      },
      {
        id: 'certified-inspection-and-financing',
        title: '$650 Certified Inspection Credit, Estimates & $0-Down Financing',
        content: `Homeowners ready to compare replacement scopes receive free satellite-assisted ballpark estimates and itemized written proposals from Rise Up.

When you need forensic documentation first—for real estate escrow, HOA review, or storm insurance—we perform a $650 certified C-39 + Class B photo inspection covering roof planes, valleys, flashings, fascia, and attic sheathing moisture readings. If you contract a roof replacement with Rise Up within 60 days, 100% of that $650 fee is credited toward your project total.

To prevent winter rain from compounding deck rot, qualified homeowners can also pair replacement contracts with $0-down monthly financing or progress-billing schedules.`,
      },
      {
        id: 'comparing-san-diego-roof-quotes',
        title: 'How to Audit a San Diego Roof Estimate Line by Line',
        content: `Before signing any roofing contract, confirm these items appear in writing:
1. Active CSLB C-39 and Class B license numbers (#1096492) with current Workers' Compensation coverage.
2. Explicit CRC R908 bare-deck tear-off scope rather than vague overlay language.
3. Written unit pricing per 4x8 CDX plywood sheet and per linear foot for Class B fascia rot repairs.
4. High-temperature synthetic or 250°F SBS underlayment rating, flashing gauge, and CRRC Cool Roof ID.
5. Full inclusion of City DSD or County PDS permits, dump fees, and up to 25-year written warranty registration.`,
      },
    ],
    faqs: [
      {
        question: 'How much does a roof replacement cost in San Diego County in 2026–2027?',
        answer:
          'Most San Diego single-family roof replacements cost $10,500–$13,500 for compact Title 24 cool shingle roofs and $14,000–$18,500+ for 2,200–2,800 sq ft shingle homes. Concrete/clay tile relays average $14,000–$24,000, standing seam metal runs $24,000–$42,000+, and new Spanish clay tile runs $28,000–$52,000+.',
      },
      {
        question: 'Why do two San Diego roof estimates differ by $5,000 or more?',
        answer:
          'Large price gaps usually reflect omitted scope: skipping CRC R908 bare-deck tear-off, substituting 15-lb felt for 250°F SBS tile underlayment, leaving out City DSD or County PDS permits, omitting 316 stainless coastal fasteners, or hiding CDX plywood and fascia rot charges until tear-off.',
      },
      {
        question: 'Are CDX plywood repairs, fascia rot, and DSD/PDS permits included in a quote?',
        answer:
          'An itemized estimate includes municipal permits and Title 24 inspections ($450–$950 typical) in the base price and lists transparent unit rates ($95–$145 per 4x8 CDX sheet; $1,200–$3,800 typical eave rot ranges) for hidden damage uncovered during tear-off.',
      },
      {
        question: 'How do the $650 certified inspection credit and $0-down financing work?',
        answer:
          'Our $650 certified C-39 + Class B photo inspection documents roof and attic conditions for escrow, insurance, or budgeting, and 100% of the fee is credited toward a roof replacement contracted within 60 days. Qualified homeowners can also use $0-down monthly financing or progress payments.',
      },
    ],
    relatedServices: [
      { name: 'Residential Roofing', slug: 'residential' },
      { name: 'Tile Underlayment Replacement', slug: 'tile-roof-underlayment-replacement' },
      { name: 'Flat Roof Replacement', slug: 'flat-roof-repair-replacement' },
      { name: 'Certified Roof Inspection', slug: 'roof-inspection' },
    ],
    tags: [
      'San Diego Roof Replacement Cost',
      'Roof Estimate San Diego',
      'Title 24 Cool Shingles',
      'Tile Roof Relay Cost',
      'CRC R908',
    ],
  },
  {
    slug: 'solar-detach-and-reset-roofing-san-diego',
    title: 'Solar Detach & Reset for Roof Replacement in San Diego (NEM 2.0 / 3.0 Guide)',
    seoTitle: 'San Diego Solar Detach & Reset Roofing Guide | Rise Up',
    seoDescription:
      'San Diego solar detach & reset for roof replacement: protect NEM 2.0 status, upgrade QuickMount/IronRidge flashings & keep one C-39/Class B warranty.',
    summary:
      'How San Diego homeowners with active rooftop solar arrays avoid 8–12 week split-contractor delays, voided warranties, and stanchion leaks—covering NEC rapid shutdown, CRC R908 re-decking, QuickMount/IronRidge flashings, Enphase/SolarEdge commissioning, and SDG&E NEM 2.0 protection.',
    coverImage: '/images/services/solar-roofing.jpg',
    category: 'Residential Roofing',
    publishedAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    readTimeMinutes: 8,
    author: {
      name: 'Rise Up Technical Team',
      role: 'C-39 Roofing & Solar R&R Specialists',
      license: 'CSLB #1096492 (Class B & C-39)',
    },
    tableOfContents: [
      { id: 'split-contractor-warranty-trap', title: 'The Split-Contractor Trap: Voided Solar & Roof Warranties' },
      { id: 'disconnect-mapping-and-protection', title: 'Rapid Shutdown, Serial Mapping & Crated Array Storage' },
      { id: 'crc-r908-decking-and-stanchions', title: 'CRC R908 Re-Decking & QuickMount/IronRidge Stanchions' },
      { id: 'recommission-critter-guard-sdge-nem', title: 'Enphase/SolarEdge Commissioning & SDG&E NEM 2.0 Protection' },
      { id: 'solar-rr-cost-and-timeline', title: 'San Diego Solar R&R Pricing, Timeline & Single-Source Warranty' },
    ],
    sections: [
      {
        id: 'split-contractor-warranty-trap',
        title: 'The Split-Contractor Trap: Voided Solar & Roof Warranties',
        content: `Across San Diego County, tens of thousands of homes in Oceanside, Carlsbad, Poway, Mira Mesa, and Chula Vista carry rooftop solar arrays installed over aging 18-to-25-year roofs. When that roof finally requires a CRC R908 shingle tear-off or tile underlayment relay, hiring two separate companies creates an immediate liability gap.

Most traditional C-39 roofers refuse to disconnect live solar panels, leaving homeowners to coordinate an outside solar contractor. Third-party solar R&R (remove and reinstall) crews routinely quote 8-to-12-week scheduling backlogs between detach and reset—leaving roofs tarped through coastal fog or winter rain—and frequently walk across newly laid concrete tiles without C-39 waterproofing accountability.

Worse, if a roof penetration leaks two years later, the roofer blames the solar stanchion mounts while the solar installer blames the roof underlayment. Keeping roof replacement and solar R&R under one dual-licensed contractor (CSLB #1096492) closes that finger-pointing loop completely.`,
        highlights: [
          'Split-contractor scheduling routinely leaves San Diego roofs exposed or tarped for 8–12 weeks between detach and reset.',
          'Single-source C-39 + Class B accountability eliminates finger-pointing between roof underlayment and solar stanchion leaks.',
          'Preserves up to 25-year non-prorated waterproofing coverage across every solar roof penetration.',
        ],
      },
      {
        id: 'disconnect-mapping-and-protection',
        title: 'Rapid Shutdown, Serial Mapping & Crated Array Storage',
        content: `Safe solar detachment begins before a single bolt is loosened. Our in-house solar R&R technicians initiate NEC rapid shutdown, isolate AC breakers and DC strings, and record baseline array production from your monitoring portal so any pre-existing faulted panel or optimizer is documented upfront.

Every module is photographed, labeled with its exact string position and serial number, and unclipped carefully to protect MC4 connectors, grounding lugs, and module backsheets. Rather than stacking solar glass directly onto concrete driveways or landscaping, panels and extruded aluminum rails are padded, strapped, and stored in upright protective crates on-site while roof tear-off proceeds.`,
      },
      {
        id: 'crc-r908-decking-and-stanchions',
        title: 'CRC R908 Re-Decking & QuickMount/IronRidge Stanchions',
        content: `Many 2010s-era solar installations used exposed lag bolts, mastic-smeared L-feet, or surface-drilled concrete tiles that crack under foot traffic and thermal expansion. During a full roof replacement or tile relay, reusing compromised legacy mounts guarantees future leaks.

Once the array is cleared, our C-39 and Class B crew executes a complete CRC R908 bare-deck tear-off beneath the entire array footprint. Any moisture-softened CDX plywood or split rafters caused by old lag bolts are replaced in-house before installing new Title 24 Cool Roof shingles or dual-layer 250°F SBS synthetic tile underlayment.

We then discard legacy fasteners and install code-compliant waterproof stanchions: QuickMount or IronRidge FlashFoot2 sealed mounts on Owens Corning Duration Cool shingle roofs, and stainless steel tile-replacement hooks with sub-flashed waterproof bases on S-tile and Spanish clay roofs. Every structural lag penetrates solid rafter framing and seals tightly into the underlayment plane.`,
        highlights: [
          'Bare-deck CRC R908 inspection catches hidden lag-bolt deck rot before new shingles or tile go down.',
          'Upgrades legacy drilled tiles and caulked L-feet to QuickMount, IronRidge FlashFoot2, or stainless tile-replacement hooks.',
        ],
      },
      {
        id: 'recommission-critter-guard-sdge-nem',
        title: 'Enphase/SolarEdge Commissioning & SDG&E NEM 2.0 Protection',
        content: `After roof flashings, valley metal, and tiles or shingles pass municipal inspection, we reset your original racking and modules back onto the newly flashed mounts. Because coastal pigeons and inland squirrels frequently nest beneath raised arrays, we install or replace PVC-coated galvanized steel critter guard along the array perimeter without drilling through module frames.

Electrical re-commissioning includes verifying grounding continuity, checking Enphase microinverter or SolarEdge optimizer DC voltage readings per string, and confirming full grid-tie output on your inverter monitoring app. Crucially for San Diego Gas & Electric (SDG&E) customers, a like-for-like detach and reset alters zero panel count, inverter AC capacity, or system kW rating—meaning your grandfathered NEM 2.0 (or existing NEM 3.0) interconnection tariff remains completely untouched without triggering a utility re-application.`,
      },
      {
        id: 'solar-rr-cost-and-timeline',
        title: 'San Diego Solar R&R Pricing, Timeline & Single-Source Warranty',
        content: `Coordinated in-house solar detach-and-reset in San Diego County typically adds $3,000 to $6,500 for standard 14-to-28 panel residential systems when performed alongside a roof replacement or tile underlayment relay—often $1,500 to $2,500 less than standalone third-party solar R&R quotes because staging, safety harnesses, and tile handling happen under one mobilization.

Timeline stays predictable: Day 1 covers rapid shutdown, serial mapping, and crated detach; Days 2 through 5 cover CRC R908 tear-off, Class B CDX decking repairs, Title 24 Cool Roof or SBS tile relay installation, and municipal inspection; the final day completes array reset, critter guard, and string commissioning. Every penetration and roof plane is backed by up to 25-year single-source workmanship and system protection under CSLB #1096492.`,
      },
    ],
    faqs: [
      {
        question: 'Will detaching and resetting my solar panels affect my SDG&E NEM 2.0 status?',
        answer:
          'No. Because a solar detach and reset reinstalls your existing panels and inverters at the exact same kW DC and AC capacity without modifying your utility interconnection, your grandfathered SDG&E NEM 2.0 rate schedule stays intact without triggering NEM 3.0.',
      },
      {
        question: 'How much does solar detach and reset cost during a San Diego roof replacement?',
        answer:
          'For most 14-to-28 panel San Diego residential arrays, in-house solar detach and reset ranges from $3,000 to $6,500 when bundled with a roof replacement or tile relay, including new QuickMount, IronRidge FlashFoot2, or stainless tile-replacement flashings and electrical commissioning.',
      },
      {
        question: 'Can you replace cracked lag-bolt mounts and damaged decking under my solar panels?',
        answer:
          'Yes. Once modules and rails are safely crated, our dual-licensed C-39 and Class B crew strips the roof down to bare sheathing per CRC R908, replaces any rotted CDX plywood or rafters, and upgrades old caulked lag bolts to sealed waterproof stanchion flashings.',
      },
      {
        question: 'How long is my solar system offline during a combined roof and solar R&R project?',
        answer:
          'Because Rise Up handles both roofing and solar R&R in-house, your array is typically offline for only 4 to 7 business days—avoiding the 8-to-12-week scheduling delays common when hiring separate roofing and solar subcontractors.',
      },
    ],
    relatedServices: [
      { name: 'Solar Roofing Integration', slug: 'solar-roofing' },
      { name: 'Residential Roofing', slug: 'residential' },
      { name: 'Tile Underlayment Replacement', slug: 'tile-roof-underlayment-replacement' },
      { name: 'Roof Repair & Flashing', slug: 'roof-repair' },
    ],
    tags: [
      'Solar Detach and Reset',
      'San Diego Solar Roofing',
      'NEM 2.0 Roof Replacement',
      'QuickMount IronRidge Flashing',
      'CRC R908',
    ],
  },
  {
    slug: 'c39-vs-class-b-roofing-contractor-california',
    title: 'C-39 Roofing vs. Class B License in California: Why Dual Licensing Matters',
    seoTitle: 'C-39 vs. Class B Roofing License California | Rise Up',
    seoDescription:
      'California C-39 Roofing vs Class B license guide: avoid mid-reroof stop-work orders, framing & fascia rot markups, and verify active CSLB credentials.',
    summary:
      'A practical California field guide comparing CSLB C-39 Roofing and Class B General Building licenses—explaining what C-39 covers vs. where structural rafter, ledger, fascia, skylight curb, stucco, and gutter tie-in repairs require Class B authority to prevent stop-work delays.',
    coverImage: '/img/standard/craft.webp',
    category: 'Residential Roofing',
    publishedAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    readTimeMinutes: 8,
    author: {
      name: 'Rise Up Technical Team',
      role: 'Dual C-39 Roofing & Class B Estimators',
      license: 'CSLB #1096492 (Class B & C-39)',
    },
    tableOfContents: [
      { id: 'c39-vs-class-b-legal-scope', title: 'C-39 Roofing vs. Class B General Building: Legal CSLB Scope' },
      { id: 'where-c39-only-stops-at-tearoff', title: 'Where C-39 Authority Stops After CRC R908 Tear-Off' },
      { id: 'dsd-pds-inspection-speed', title: 'Accelerating DSD, Oceanside, Carlsbad & County PDS Inspections' },
      { id: 'how-to-verify-cslb-insurance', title: 'How to Verify CSLB License Status, Workers’ Comp & $2M Bond' },
      { id: 'dual-license-contract-checklist', title: 'Single-Contract Accountability for Roof & Structural Scope' },
    ],
    sections: [
      {
        id: 'c39-vs-class-b-legal-scope',
        title: 'C-39 Roofing vs. Class B General Building: Legal CSLB Scope',
        content: `When comparing San Diego roofing bids, most homeowners look only at the shingle brand or total price—overlooking the license classification printed beside the CSLB number. Under California Contractors State License Board (CSLB) rules, a C-39 Roofing license and a Class B General Building license authorize very different scopes of work.

A C-39 Roofing Contractor is licensed to install, repair, and replace waterproofing membranes, Title 24 Cool Shingles, concrete and clay tiles, standing seam metal panels, TPO/SBS flat roofs, roof flashings, and localized incidental plywood sheathing swaps directly tied to roof fastening.

A Class B General Building Contractor is authorized to execute multi-trade structural construction and framing work involving at least two unrelated building trades—such as structural carpentry, load-bearing beams, exterior stucco and lath repairs, drywall, and full roof-to-wall tie-ins. Holding both classifications under CSLB #1096492 lets one contractor legally complete both waterproofing and structural carpentry without crossing licensing boundaries.`,
        highlights: [
          'C-39 covers roof membranes, shingles, tiles, metal panels, flashings, and localized sheathing swaps.',
          'Class B covers structural rafters, ledger beams, extensive fascia/eave rebuilds, stucco tie-ins, and multi-trade construction.',
          'Dual licensing (CSLB #1096492) eliminates mid-project subcontractor handoffs when hidden rot appears.',
        ],
      },
      {
        id: 'where-c39-only-stops-at-tearoff',
        title: 'Where C-39 Authority Stops After CRC R908 Tear-Off',
        content: `Under California Residential Code (CRC R908), residential re-roofing requires stripping old roofing down to bare sheathing for inspection. On San Diego homes built in the 1960s through 1990s, tear-off routinely exposes wood damage that exceeds incidental C-39 sheathing repair:

1. Sistered Douglas Fir Rafters & Load-Bearing Ledger Beams: Water intrusion along valleys, patio ties, and chimney crickets frequently softens rafter tails or wall ledgers that carry roof dead loads.
2. Extensive Fascia, Sub-Fascia & Exposed Eave Tongue-and-Groove Rebuilds: Coastal fog in Oceanside and Carlsbad or termite damage inland often requires replacing full perimeter fascia runs and 2x6 tongue-and-groove eaves.
3. Parapet Stucco/Lath Tie-Ins & Structural Skylight Curbing: Cutting back stucco along parapet walls to install proper Z-bar and counter-flashing, or framing new headers and curbs for larger skylights, crosses into multi-trade Class B work.
4. Seamless Gutter, Soffit & Patio/ADU Roof Ties: Integrating Kynar aluminum gutters with drip-edge aprons, rebuilding vented soffits, or tying a patio cover or ADU roof cleanly into a main residence requires structural framing and exterior finish coordination.

When a C-39-only contractor hits these conditions mid-tear-off, the job either stalls under a municipal stop-work order, gets patched poorly without permits, or waits weeks while an outside framer adds steep change-order markups.`,
      },
      {
        id: 'dsd-pds-inspection-speed',
        title: 'Accelerating DSD, Oceanside, Carlsbad & County PDS Inspections',
        content: `Once an existing roof is stripped down to raw wood, every day of delay exposes interior ceilings to coastal marine moisture or sudden winter storms. If a C-39-only roofer has to pause production for two weeks while you hire—or they subcontract—a framing carpenter to sister rafters or rebuild eaves, your open roof deck sits under temporary tarps awaiting two separate scheduling queues.

Dual C-39 and Class B licensing keeps framing carpenters and C-39 roofers mobilized on the same jobsite. Whether your permit runs through City of San Diego DSD (Development Services Department), Oceanside, Carlsbad, or County of San Diego PDS (Planning & Development Services), structural wood corrections, sheathing nailing, Title 24 Cool Roof components, and flashing details are built to pass mid-roof and final inspections in one continuous sequence.`,
        highlights: [
          'In-house Class B framing keeps open roof decks from sitting tarped for 1–2 weeks waiting on framing subs.',
          'Seamless gutter aprons, soffits, stucco counter-flashings, and roof membranes pass DSD and PDS inspections under one permit.',
        ],
      },
      {
        id: 'how-to-verify-cslb-insurance',
        title: 'How to Verify CSLB License Status, Workers’ Comp & $2M Bond',
        content: `Before signing any San Diego roofing contract, run a two-minute check on the official CSLB license lookup portal using the contractor's license number:

1. Confirm Active Classifications: Verify both C-39 and Class B (if wood framing, fascia, stucco, or patio/ADU tie-ins are in scope) show "Active" status with zero suspensions.
2. Check Workers’ Compensation Insurance: Never hire a contractor claiming a Workers’ Compensation exemption if a crew will climb onto your roof. Active Workers’ Comp protects homeowners from personal injury liability on two-story jobsites.
3. Verify General Liability & Contractor Bond: Confirm active $2M+ General Liability coverage alongside the statutory CSLB contractor license bond, and request a certificate of insurance naming your property address before tear-off begins.
4. Confirm In-House Crews & Warranty Terms: Ask whether installation crews are W-2 employees or brokered day labor, and confirm written workmanship and manufacturer system warranties up to 25 years.`,
      },
      {
        id: 'dual-license-contract-checklist',
        title: 'Single-Contract Accountability for Roof & Structural Scope',
        content: `A single dual-licensed contract under CSLB #1096492 protects your schedule, budget, and building envelope. Unit rates for CDX plywood sheets, sistered Douglas Fir rafters, primed fascia boards, stucco patch tie-ins, and seamless gutters are documented upfront—so there is never a finger-pointing dispute between a roofer, a framer, and a gutter installer if moisture ever tests your eaves.`,
      },
    ],
    faqs: [
      {
        question: 'Can a C-39 roofing contractor legally replace rotted rafters, fascia, and stucco tie-ins in California?',
        answer:
          'A C-39 contractor can replace roof membranes and localized incidental sheathing, but extensive structural framing—such as sistering Douglas Fir rafters, rebuilding load-bearing ledgers, framing skylight headers, or cutting and patching exterior stucco/lath—falls under Class B General Building authority or requires subcontracting a licensed framing/stucco trade.',
      },
      {
        question: 'Why does hiring a dual C-39 and Class B contractor prevent mid-reroof delays?',
        answer:
          'When CRC R908 bare-deck tear-off uncovers termite-damaged fascia, rotted rafter tails, or failing parapet stucco, a dual-licensed C-39 + Class B crew performs structural framing and waterproofing immediately in-house—avoiding 1-to-2-week stop-work delays waiting for an outside framing subcontractor.',
      },
      {
        question: 'How do I check if a San Diego roofer carries active Workers’ Compensation and liability coverage?',
        answer:
          'Enter the contractor’s CSLB number on the official California CSLB website to confirm active license classifications (such as C-39 and Class B under #1096492), active Workers’ Compensation policy details (never an exemption for crewed jobs), active bond status, and request a $2M General Liability certificate.',
      },
      {
        question: 'Does dual licensing cover seamless gutters, soffits, and patio or ADU roof tie-ins?',
        answer:
          'Yes. Under Class B + C-39 licensing, one team coordinates roof drip-edge aprons, .032 seamless aluminum or copper gutters, vented soffit rebuilds, and structural patio cover or ADU roof tie-ins so City DSD or County PDS inspections sign off cleanly under one contract.',
      },
    ],
    relatedServices: [
      { name: 'Residential Roofing', slug: 'residential' },
      { name: 'Rain Gutters & Seamless Downspouts', slug: 'gutters' },
      { name: 'General Construction & Remodeling', slug: 'construction' },
      { name: 'Certified Roof Inspection', slug: 'roof-inspection' },
    ],
    tags: [
      'C-39 vs Class B California',
      'CSLB Roofing License',
      'San Diego Roofing Contractor',
      'Structural Roof Framing',
      'CRC R908',
    ],
  },
  {
    slug: 'san-diego-home-insurance-roof-inspection-guide',
    title: 'San Diego Home Insurance Roof Inspection & Non-Renewal Guide',
    seoTitle: 'San Diego Home Insurance Roof Inspection Guide | Rise Up',
    seoDescription:
      'Resolve San Diego home insurance roof non-renewal & FAIR Plan audits with a $650 certified C-39 + Class B photo inspection, FLIR scan & WUI compliance.',
    summary:
      'How San Diego homeowners respond to 60-day homeowners insurance non-renewal and California FAIR Plan roof audits—covering what drone underwriters flag across WUI and coastal zones, WUI Chapter 7A Class A requirements, and how a $650 certified C-39 + Class B inspection resolves disputes.',
    coverImage: '/images/services/roof-inspection.jpg',
    category: 'Residential Roofing',
    publishedAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    readTimeMinutes: 8,
    author: {
      name: 'Rise Up Technical Team',
      role: 'C-39 Roofing & Class B Inspectors',
      license: 'CSLB #1096492 (Class B & C-39)',
    },
    tableOfContents: [
      { id: 'why-insurers-issue-non-renewals', title: 'Why Insurers & FAIR Plan Issue 60-Day Roof Non-Renewals' },
      { id: 'what-underwriters-flag-in-san-diego', title: 'Six Roof Defects Underwriters Flag Across San Diego Zones' },
      { id: 'certified-650-roof-inspection-dossier', title: 'How the $650 Certified C-39 + Class B Inspection Works' },
      { id: 'targeted-repairs-vs-full-relay', title: 'Corrective Repairs vs. Tile Relay or Class A Reroof' },
      { id: 'deadline-and-permit-documentation', title: 'Meeting Your 60-Day Carrier Deadline with DSD/PDS Proof' },
    ],
    sections: [
      {
        id: 'why-insurers-issue-non-renewals',
        title: 'Why Insurers & FAIR Plan Issue 60-Day Roof Non-Renewals',
        content: `Across San Diego County, private homeowners insurance carriers and the California FAIR Plan have shifted from passive policy renewals to automated aerial drone imagery and 4-point exterior underwriting audits. Homeowners in Wildland-Urban Interface (WUI) corridors like Poway, Ramona, Scripps Ranch, Escondido, and Fallbrook—as well as coastal salt zones—increasingly receive 60-day non-renewal warnings or steep surcharges even when interior ceilings show zero leaks.

Underwriters rely on high-resolution overhead photos and third-party exterior drive-by reports. Because a remote reviewer cannot see whether your roof has solid CDX sheathing or intact underlayment, surface weathering, slipped tiles, or missing permit records routinely trigger blanket cancellation notices unless a licensed C-39 and Class B contractor documents actual roof condition.`,
        highlights: [
          'Carriers use aerial imagery and 4-point audits across Poway, Ramona, Scripps Ranch, Escondido, Fallbrook, and coastal corridors.',
          'Many 60-day non-renewal notices stem from surface photo flags that can be cleared or repaired before policy expiration.',
        ],
      },
      {
        id: 'what-underwriters-flag-in-san-diego',
        title: 'Six Roof Defects Underwriters Flag Across San Diego Zones',
        content: `When reviewing San Diego underwriting letters, the same six physical and paperwork triggers appear repeatedly:

1. Exposed #30 Felt & Slipped Concrete Tiles: Wind-shifted S-tiles or cracked ridge mortar exposing sun-baked asphalt underlayment.
2. Shingle Granule Loss & Cupping Over 20 Years Old: Balding fiberglass mats, curled shingle tabs, or lifted seal strips flagged as end-of-life wear.
3. Organic Moss, Lichen & Debris Dams: Accumulated eucalyptus leaves, pine needles, or moss retaining moisture along valleys and eaves.
4. Missing Bird-Stops & WUI Chapter 7A Ember Gaps: Open terracotta eave channels lacking metal bird-stops or Class A non-combustible ember-blocking closures in high-fire zones.
5. Corroded Coastal Valleys & Pipe Boots: Rusted galvanized valley pans, lifted chimney counter-flashings, and split neoprene plumbing collars.
6. Missing Installation & Material Documentation: Policies lacking proof of reroof year, Class A fire assembly rating, or City DSD / County PDS final permit sign-off.`,
      },
      {
        id: 'certified-650-roof-inspection-dossier',
        title: 'How the $650 Certified C-39 + Class B Inspection Works',
        content: `Generic handyman checklists rarely satisfy insurance underwriters. To dispute an inaccurate aerial flag or document corrective repairs, carriers require formal evidence signed by an active California C-39 Roofing and Class B General Building contractor (CSLB #1096492).

Rise Up's $650 certified roof inspection provides a complete underwriting dossier:
- GPS-Stamped Close-Up Photography: Detailed photos of every roof slope, ridge cap, valley pan, plumbing flashing, and eave bird-stop—proving physical condition where grainy satellite shots failed.
- FLIR Thermal & Attic Sheathing Audit: Interior infrared moisture scanning and CDX plywood/rafter inspection verifying dry structural framing.
- Remaining Useful Life (RUL) & Class A Certification: Written technical assessment stating roof age indicators, Title 24 / Class A fire rating compliance, and exact repair scope if defects exist.
- 100% Project Credit Within 60 Days: If your inspection confirms the roof needs corrective flashing repairs, a tile underlayment relay, or a full CRC R908 replacement, 100% of the $650 inspection fee is credited directly toward any work contracted with Rise Up within 60 days.`,
        highlights: [
          'Includes GPS-stamped slope/flashing photos, attic FLIR moisture scan, and Remaining Useful Life certification.',
          '100% of the $650 certified inspection fee credits toward any contracted repair or replacement within 60 days.',
        ],
      },
      {
        id: 'targeted-repairs-vs-full-relay',
        title: 'Corrective Repairs vs. Tile Relay or Class A Reroof',
        content: `An honest certified inspection separates minor cosmetic flags from true waterproofing failure. If your shingles or concrete tile underlayment still hold measurable remaining life, targeted C-39 corrective work—re-securing slipped tiles, packing fresh ridge mortar, installing metal eave bird-stops, swapping rusted coastal valleys, and clearing valley debris—often resolves carrier objections in one to two days.

Conversely, when #30 felt beneath 22-year-old tiles has turned brittle or 25-year-old shingles show widespread mat exposure, patching will not pass reinspection. In those cases, executing a dual-layer 250°F SBS tile underlayment relay or a CRC R908 Title 24 Cool Roof replacement (such as Owens Corning Duration Cool) provides WUI Chapter 7A Class A documentation and up to 25-year written warranty proof.`,
      },
      {
        id: 'deadline-and-permit-documentation',
        title: 'Meeting Your 60-Day Carrier Deadline with DSD/PDS Proof',
        content: `Insurance carriers enforce strict 30-to-60-day cure windows. Delaying until week five leaves little room for material staging or municipal sign-offs. Rise Up prioritizes underwriting inspections and delivers itemized before-and-after photo logs, CSLB #1096492 certifications, Title 24 CF1R/CF2R filings, Class A product data sheets, and City DSD or County PDS final permit cards formatted for immediate submission to your broker or California FAIR Plan underwriter.`,
      },
    ],
    faqs: [
      {
        question: 'Can a $650 certified roof inspection overturn a San Diego insurance non-renewal notice?',
        answer:
          'Yes, when aerial imagery misreads surface moss, shadows, or isolated slipped tiles on an otherwise sound roof. Our GPS-stamped C-39 + Class B photo report, FLIR attic moisture scan, and Remaining Useful Life certification under CSLB #1096492 give underwriters the verified proof needed to clear or rescope a notice.',
      },
      {
        question: 'What happens if the inspection shows my roof needs repairs or replacement to keep coverage?',
        answer:
          'You receive an itemized repair or CRC R908 replacement scope immediately, and 100% of the $650 inspection fee is credited toward any contracted repair, tile relay, or roof replacement signed with Rise Up within 60 days.',
      },
      {
        question: 'What do California FAIR Plan and WUI underwriters look for on San Diego tile and shingle roofs?',
        answer:
          'Underwriters specifically check for Class A WUI Chapter 7A fire compliance, intact eave bird-stops that block wind-blown embers, zero exposed #30 felt under shifted tiles, intact shingle granules without curling, clean debris-free valleys, and City DSD or County PDS permit proof.',
      },
      {
        question: 'How fast can Rise Up complete corrective roof work before my 60-day policy deadline?',
        answer:
          'Targeted flashing, valley, and tile-reset repairs typically finish within 1 to 2 days after approval, while full shingle replacements and tile underlayment relays generally take 3 to 7 working days plus municipal inspection sign-off and final warranty documentation.',
      },
    ],
    relatedServices: [
      { name: 'Certified Roof Inspection', slug: 'roof-inspection' },
      { name: 'Tile Underlayment Replacement', slug: 'tile-roof-underlayment-replacement' },
      { name: 'Roof Repair & Flashing', slug: 'roof-repair' },
      { name: 'Residential Roofing', slug: 'residential' },
    ],
    tags: [
      'Home Insurance Roof Inspection',
      'San Diego FAIR Plan Roof',
      'WUI Class A Roof Certification',
      'Roof Non-Renewal San Diego',
      'CSLB 1096492',
    ],
  },
];

export function getGuideBySlug(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

export function getAllGuideSlugs(): string[] {
  return GUIDES.map((g) => g.slug);
}
