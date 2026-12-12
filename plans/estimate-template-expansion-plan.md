# Four source PDF templates: phased implementation plan

Reviewed: November 24, 2026. Status: implementation in progress; the four new layouts are draft previews, not approved for customer delivery.

## Implementation checkpoint

The current implementation uses the established positioned HTML/SVG and embedded-font approach. The original two-options HTML has not been changed. The new layouts are not being represented as 100% reference matches.

Implemented so far:

- Frozen source hashes, page metadata and repeatable Poppler baseline rendering for all 16 pages (`scripts/inspect_estimate_references.py`).
- A single backend catalog containing the existing template and the four actual reference templates; frontend selection consumes that catalog.
- Versioned, validated reference payloads and separate draft records, with optimistic revision checks and protection against accidentally saving a reference draft through the old two-options adapter.
- Initial Jinja layout candidates for all four references, with their actual page order, gallery counts, fifth-page appendix and exact PDF paper sizes. Chromium's custom-size rounding is corrected with `pypdf`.
- Editable client/company data, page wording, services, prices, allowances, warranty wording, payment schedules and captions. Reference defaults deliberately omit previous customers, project photos and sample prices.
- Individual upload/replace controls for all 66 declared photo/product placements; linked-photo reuse with separate crops; shared photo-window geometry and clip masks; contain mode for diagrams/screenshots; replacement company/credential artwork. The solar repair card has separate tile and plywood product images.
- Batch gallery uploads fill empty numbered frames in file order and preserve successful uploads if a later file fails. Blue/red/yellow polygon, line and text-label overlays are saved in original-image coordinates and follow crop/zoom in the PDF.
- Four populated source-data fixtures, with photo-region records, live field/photo bounding-box capture and a repeatable source/candidate/overlay/difference review for all 16 pages. Fixture crops remain explicitly unapproved and stay outside production assets/defaults.
- Source-specific layout refinements for covers, repair stages, the repair investment strip, three/four-card scope pages, condition galleries, warranty panels and the appendix. English glyph subsets of Montserrat and Roboto Condensed are bundled with OFL licenses; the preparation script verifies upstream font checksums.
- Earlier draft values and uploads survive newly added photo frames. Direct client prefill checks client access, and saved lead/client associations remain synchronized with the payload.
- The existing and reference wizards now share one layout and preview frame: matched panel sizing, progress/step selector, fixed Back/Next footer, save/error feedback, responsive editor/preview switching, page navigation and zoom/fit controls. New-template forms use the existing recessed inputs and cards, with client lookup, page-grouped uploads, collapsible scope/payment editors and wording search. The original wizard no longer asks for template selection twice, and its saves are serialized before leaving.
- Image-byte validation, EXIF orientation, actual image transcoding, dimensions and hashes. Files continue using the existing local upload store.
- Shared saved-template dispatch for preview, export and send; stale cached attachments are regenerated. The four new templates remain gated from PDF delivery while visual verification is incomplete.

Verification includes 39 standalone backend tests (including a mutation check for every marked printed binding), 17 focused frontend tests, CRM production build/TypeScript checks, scoped ESLint, Ruff, source hashes and rendering of 3/4/5/4 candidate pages at the original paper sizes. Browser UI checks confirmed identical desktop panel/header/footer geometry for both wizards, responsive mobile editor/preview switching, photo-page synchronization, dark-mode input contrast and the original client-to-plan workflow. All draft writes in those UI checks were mocked. Docker Chromium also rendered the existing two-options template as two pages and all four reference drafts with their expected page counts. Authenticated API checks previewed all 16 pages. All four templates passed real local PostgreSQL create/save/restore and stale-save checks inside a rolled-back transaction. An earlier live browser check covered a real synthetic image upload with an outline visible in the preview; its synthetic upload was removed. These checks do **not** establish full PDF visual fidelity or a production/staging end-to-end pass.

Still required before activation:

1. Finish reviewing the page-by-page source-content/region manifest and populated fixture crops. Repeat populated comparisons after each design change; empty-photo draft renders are not a fidelity test.
2. Complete the original decorative artwork, typography, special illustrations, source-specific geometry and formatting. The current candidates still have visual differences; they are not final replicas.
3. Measure/enforce field capacities for every text region and verify all alternate data sets, actual uploaded photographs and every repeated data binding.
4. Complete durable media/revision retention and S3 migration. Batch gallery assignment and editable diagram overlays are implemented; historical media retention and storage migration are still pending.
5. Finish immutable sent revisions/render fingerprints, portal/acceptance and downstream financial integration, real database tests, full e2e journeys and staging verification.
6. Activate a template only after its complete visual and functional acceptance gates pass.

The earlier repository-wide quality check reported regressions already present in the working tree. Its baseline has not been raised. The focused checks above cover this implementation; they do not establish a clean whole-repository quality gate.

Useful checks:

```powershell
python scripts/inspect_estimate_references.py --check
python scripts/review_estimate_html.py
python scripts/review_estimate_html.py --reference
# Open tmp/pdfs/estimate-candidates/populated/index.html for the current draft comparisons.
# From backend/, with a Python environment containing the project dependencies:
python -m pytest tests/unit --confcutdir=tests/unit -q
# From crm/:
npx tsc -b --pretty false
npx vitest run src/components/estimates/reference/ReferenceEstimateStudio.test.tsx
npx vitest run src/components/estimates/reference
# Local PostgreSQL only; estimate writes are rolled back:
# From backend/, pipe scripts/verify_reference_drafts.py into the running API container's Python.
```

## Required outcome

Add the four PDFs in `estimate_templates/` as four separately selectable, fully editable estimate templates. Keep the existing two-options estimate available, giving five working choices. Reproduce each source's design, page order, page dimensions, photographs, clipping shapes, typography, colors, illustrations, borders, captions, and spacing. Every displayed business value and every project photograph must come from saved data. Preview, download, and email must represent the same saved revision.

This is an extension of the current Jinja2/HTML and Chromium pipeline. It is not a redesign, a PDF attachment uploader, or a set of flattened page backgrounds with a few editable fields.

Exact reproduction is the acceptance requirement, not a claim that fidelity has already been achieved. Most source text and artwork are flattened together. Exact editable reproduction depends on recovering or rebuilding clean artwork and matching fonts. A font substitution, painted-over customer name, or approximate illustration cannot be called a 100% match. Resolve those differences against the source before activating a template.

## 1. Verified source inventory

All 16 pages were rendered and visually inspected. PDF objects, available text, font names, image sizes, and page rectangles were also inspected. Source filenames are UUIDs; the names below describe their actual content rather than the existing placeholder registry labels.

| Reference | Source PDF | Actual pages and dimensions | New template ID / renderer key |
|---|---|---|---|
| A | [418DCBD4-6F96-4AC8-B34C-AD38ABD37510.pdf](../estimate_templates/418DCBD4-6F96-4AC8-B34C-AD38ABD37510.pdf) | 3 pages; **827.25 x 1069.5 pt**, custom size on every page | `concrete-tile-leak-repair` / `concrete_tile_leak_repair` |
| B | [69B6CDCC-ABEA-4088-BBD3-43226FB277A6.pdf](../estimate_templates/69B6CDCC-ABEA-4088-BBD3-43226FB277A6.pdf) | 4 pages; 612 x 792 pt, US Letter | `gutters-fascia-maintenance` / `gutters_fascia_maintenance` |
| C | [F7FEB147-290C-4E64-A303-5E8EA93D6E57.pdf](../estimate_templates/F7FEB147-290C-4E64-A303-5E8EA93D6E57.pdf) | **5 pages**; 612 x 792 pt, US Letter | `solar-tile-repair-maintenance` / `solar_tile_repair_maintenance` |
| D | [FEF7456C-983F-404C-9059-991A0B804551.pdf](../estimate_templates/FEF7456C-983F-404C-9059-991A0B804551.pdf) | 4 pages; 612 x 792 pt, US Letter | `roof-conversion-exterior` / `roof_conversion_exterior` |

### A. Concrete tile roof leak repair and waterproofing

- Page 1: branded cover; two angled property/detail photographs; proposal title; one-repair-option burst; property, city/ZIP, client, email and date table; craftsmanship strip and credentials.
- Page 2: personalized scope heading; one repair scope with **six numbered work stages**; aerial and leak close-up frames; underlayment product image and description; special price, promotion label, original price and discount ribbon; scope warranties and six project inclusions.
- Page 3: two property photographs in the header; two warranty shields; three payment stages; financing and payment methods; credentials and footer.
- Reference values include $2,700 special / $3,200 original, 2-year workmanship / 35-year material, and payment labels 10% / 45% / 45%. These are editable reference defaults, not constants in HTML or automatic business rules.

### B. Rain gutters, fascia board and roof maintenance

- Page 1: cover with two large photographs and **four captioned thumbnails**; four-options burst; client details; credentials.
- Page 2: **four cards in a 2 x 2 grid**: seamless gutters, fascia repair/replacement, roof maintenance, complete exterior protection package. Each has an image, scope list, investment field and warranty strip. The fourth carries a best-value burst.
- Page 3: existing conditions; **eight captioned photographs in a 2 x 4 grid**; header property image, explanatory copy, credentials and footer.
- Page 4: header property image; 3-year workmanship/labor and 5-year material shields; **three payment stages**; financing, accepted payment methods and credentials.
- Investment and payment amount areas are blank in the reference. Preserve blank as a valid reference/draft state; do not replace it with zero or sample prices. The fourth card is a package covering other services, so blindly summing all four cards would double-count work.

### C. Solar panel R&R, tile roof repair and maintenance

- Page 1: cover with aerial property photograph, client information and credentials.
- Page 2: **seven numbered condition photographs around a central annotated aerial**, three-color legend and explanatory caption.
- Page 3: different scope composition with header property photograph, inspection finding and detail image, **three vertical service cards** for maintenance, solar R&R, and tile leak repair/relayment. Includes service photographs, allowance/product illustrations, quantities, unit rates, prices and individual warranties.
- Page 4: warranty/payment page with a different header property image; 10-year workmanship / 30-year material shields; **four progress payment columns**; financing and credentials.
- Page 5: landscape aerial screenshot centered on a portrait white page. Preserve the white areas, image placement and screenshot content in the reference fixture, including the small captured interface edge. It is a real fifth page, not an accidental blank page to discard.
- Reference card prices are $750 / $1,800 / $3,950; solar shows 9 panels x $200; tile repair shows 3 squares / 300 sq. ft., tile and plywood allowances, and an additional-plywood rate. Each displayed number and qualifier needs a data binding.

### D. Complete roof conversion and exterior upgrade

- Page 1: aerial cover and client table.
- Page 2: header property photograph; inspection finding and detail image; **three vertical scope cards**: tear-off/decking, Owens Corning system plus solar R&R, and ventilation/gutters/final details. Each has scope, photograph, allowance/product illustration, price and warranty strip.
- Page 3: **seven numbered condition photographs plus central annotated aerial**, legend and caption; header property panorama and credentials.
- Page 4: warranty/payment page with header photograph; 10-year workmanship / 50-year material shields; four payment columns headed 10% / 30% / 30% / Balance; financing and credentials.
- Reference card prices are $35,750 / $2,700 / $2,820, with 15 solar panels shown. Individual service warranty strips show 2 years while the final page shows 10/50. Keep these separate data fields; do not automatically overwrite one from the other.

### Source details that must survive reproduction

1. A's physical page size is larger than Letter: use its original MediaBox, not the current 816 x 1056 preview dimensions. Its equivalent CSS dimensions at 96 DPI are 1103 x 1426 px.
2. C's cover and appendix identify one property; its page 4 header photograph labels another address. Preserve the reference as supplied. In new estimates, allow a shared property photo or an explicit independent header image/label, with visible link/unlink controls.
3. C's payment labels show $1,000 plus three 30% stages. Do not silently reinterpret this as a valid sum. Preserve reference display strings; require a reconciled schedule before sending a new live proposal with calculated amounts.
4. Preserve visible source spelling, casing, blank fields, captions, contact formats, service-area wording and license variations in the reference fixture. Live data can change those values without changing their design.
5. The sources are mostly flattened raster pages, not editable PDF forms. B and C contain no extractable page text. Sparse Canva Sans text overlays in A and D do not identify all title/body fonts inside the underlying images.
6. Images are already limited by source resolution (many full-page images are roughly 993-1160 px wide). Preserve the supplied quality; do not claim that scaling them creates higher-resolution detail.

## 2. Current implementation: what exists and what needs to change

The audit used the current working tree. There are substantial pre-existing repository changes; implementing this plan must preserve them and recheck the relevant files before editing.

| Area | Verified current behavior | Required change |
|---|---|---|
| Backend registry | `backend/app/services/estimate_template_registry.py` exposes one active two-options template and three `soon` placeholders | Add the four actual source templates and real page metadata. Placeholder names are not a mapping to these PDFs. |
| Frontend registry | `crm/src/shared/config/estimateConstants.ts` independently lists different placeholder IDs/page counts | Consume the backend catalog; remove duplicate authoritative definitions. |
| Selection | `TemplateStep.tsx` checks specifically for `two-options` and only writes that ID | Select any active registered template and initialize its correct schema/defaults. |
| Payload types | `estimateContractTypes.ts` fixes `templateId` to `two-options`, two plans, two add-ons, two standard prices, and preview page `1 \| 2` | Introduce a versioned discriminated union and per-template section/photo definitions. |
| Wizard | `WizardShell.tsx` uses fixed steps, two-options endpoints, default payload and restore paths | Resolve steps, initial state, save, resume and field validation from the selected template. |
| HTML generation | `pdf_generator.py` maps only three existing HTML files. Unknown keys silently fall back to `multi_option_proposal.html` | Explicit registry dispatch, known legacy adapters, and an error for unknown/unavailable keys. |
| Current HTML | `two_options_estimate.html` uses fixed Letter pages, positioned HTML/SVG, embedded Barlow fonts and specific photo selectors | Reuse the rendering approach where appropriate, not its layout or font assumptions. New PDFs have different artwork/compositions. |
| Legacy HTML | `multi_option_proposal.html` and `standard_roofing_estimate.html` still exist; use a different data shape and external Google font imports | Preserve compatibility. Do not rename or replace saved legacy keys while adding the new lineup. |
| Preview/export/send | `/render-html`, `/render-pdf`, and `/send-estimate` specifically call `render_two_options_html`, irrespective of the saved template key | Use one template-aware rendering service for every route. |
| Company data | Preview/specialized routes load company settings; generic two-options dispatch passes empty settings | Resolve company data consistently, then snapshot it for a saved/sent revision. |
| Preview UI | `PreviewPanel.tsx` fixes Letter dimensions, pages 1/2 and two photo selectors | Read dimensions/page count from metadata; browse every page and address photos by stable slot ID. |
| Photos | Upload endpoint saves raw bytes locally; crop UI has pan/zoom and rectangular aspect ratios | Add validated durable assets, all required slot types, stable IDs and per-placement crops/masks. |
| Format handling | Upload accepts HEIC/HEIF/AVIF but can assign `.jpg` without transcoding those bytes | Decode, orient and really transcode supported inputs, or reject them clearly. Match UI accept lists to actual server support. |
| Validation | Existing caps are two-option-specific; autosave returns validation errors while still saving | Separate permissive incomplete-draft validation from strict publish/send validation and layout-fit checks. |
| Persistence | `Estimate` already has `template_key`, `proposal_data` JSONB, `pdf_url`, and `version` | Extend JSONB with schema/template versions. Add migrations only for needed revision/asset records or constraints. |
| PDF freshness | Autosave changes data without invalidating `pdf_url`; send can load that old PDF from disk | Associate artifacts with a render fingerprint and regenerate whenever the revision differs. |
| Draft lookup | `/draft-by-lead/{lead_id}` returns the latest draft for a lead without a template filter | Resume the selected template/draft explicitly; do not overwrite a different template's draft. |
| Public proposal | `backend/app/api/public/proposal.py` returns a fixed summary and signs its single stored total | Keep any portal display/acceptance consistent with chosen services, actual total and saved template revision. Never expose raw internal JSONB. |
| Tests | `test_domain_estimates.py` covers basic routes; current CRM estimate e2e checks mostly the wizard opening | Add meaningful new-template, photo, revision and visual regression coverage. |

Related files: `backend/app/api/admin/estimates.py`, `backend/app/schemas/estimates.py`, `backend/app/models/estimate.py`, `backend/app/services/estimate_caps.py`, `backend/app/core/storage.py`, and the CRM wizard steps including `ReviewSendStep.tsx` and `PhotoFrameEditor.tsx`.

## 3. Data and photo contract

### Every displayed value must have an owner

Create a field-to-page manifest before building templates. Each entry records its data path, page, rectangle, font/weight/size, line-height, allowed lines, formatter, default, required state, edit control, repeated bindings, and validation. There must be no visible customer, commercial, warranty or credential value without an entry.

| Data group | Editable/configurable content |
|---|---|
| Identity | Client name, first-name personalization, property address, city/state/ZIP, email, phone where shown, proposal date and project location. Do not add new printed fields absent from the source. |
| Company snapshot | Logo, address, phone, email, website, service area, license number/classifications, insurance coverage, credentials and related text. Central defaults plus saved per-estimate snapshot. |
| Page copy | Proposal titles/subtitles, headings, slogans, badges, explanatory text, captions, legend labels, inclusion labels and footnotes. Template defaults are editable content; their position/design is fixed. |
| Scope | Stable service IDs, display numbers, names, subtitles, grouped stages, bullet text, findings, inclusions/exclusions and allowance descriptions. Preserve source-specific structures. |
| Quantities | Panels, tiles, plywood sheets, roof squares, sq. ft., rates, allowance limits, additional-work rates and their units/qualifiers. |
| Prices | Blank/null versus zero, service prices, unit-derived prices or explicit overrides, special/original prices, promotion text, displayed cents and discount labels. |
| Warranties | Individual service terms, final-page workmanship/material terms, labels, manufacturers, exclusions and supporting copy; separate where the sources differ. |
| Payment | Stage labels, trigger descriptions, fixed/percentage/balance types, amount or percentage display mode, financing copy/provider asset, accepted methods and fee text. |
| Photos/diagrams | Asset references, slot placements, crop, captions, location pins/labels, annotations and legend content. |

Use a shared envelope with `schemaVersion`, `templateId`, `templateVersion`, date, client, company snapshot, content overrides, pricing, payment schedule, asset references, photo placements and wizard state. Use template-specific payloads for A's six stages, B's four-option grid, and C/D's three-service cards and galleries. Keep existing two-options data readable through an explicit adapter; do not force these PDFs into its two-plan tuple.

Financial rules live in the backend and are mirrored by UI previews. Use decimal currency arithmetic. Store explicit pricing semantics (`alternative`, `bundle`, `component`), selected service IDs and overrides. Do not choose the first card as the total, sum mutually exclusive options, double-count B's package, or apply the generic roof calculator to a repair/gutter proposal without an explicit rule. Separate reference defaults from new-estimate defaults so customer details and old job photographs never silently carry into a new live job.

Repeated values use shared data paths by default, with explicit overrides only where intended. A reference fixture may deliberately preserve a source inconsistency. A live proposal must surface inconsistent addresses, unreconciled payments or contradictory terms for correction before send. This is application validation, not a redesign of the PDF.

### Photo slots: every placement, not just one cover upload

Each placement has a stable semantic ID, page, source reference, frame geometry, clip path, crop/fit, required state, caption and optional link to another placement. An asset is the original image; a placement is one use of it. Reusing an asset must not force the same crop into different shapes.

| Template | Required upload/replace coverage |
|---|---|
| A | Cover aerial and leak detail; page 2 aerial and leak detail; product/underlayment image; both warranty-header photographs. Reuse links are explicit and independently croppable. |
| B | Both large cover images; all four cover thumbnails and captions; each of four service-card images; all eight conditions photographs and captions; all project-photo header strips on pages 3/4. |
| C | Cover aerial; seven conditions photos; central aerial diagram; scope-page header photo, findings close-up and three service photos; allowance/product illustrations wherever shown; warranty header photo; page 5 aerial screenshot. Include any property photograph used in a header/background composition. |
| D | Cover aerial; scope header, findings close-up and three service images; allowance/product illustrations; seven conditions photos; central aerial diagram; conditions header panorama; warranty header photo. |

All four also support configurable company/partner logos and credential artwork through the company/template content editor. Ordinary page decorations can remain fixed artwork; baked-in business values or old property photos cannot.

Photo UI requirements:

1. Upload individually, drag/drop multiple images for galleries, or select an existing permitted job/client image when available. Batch uploads must confirm slot assignments rather than guess which photograph belongs where.
2. Label controls by page and purpose. Provide slot thumbnails, upload progress, retry, replace, remove, reset, reorder/assign gallery images, caption edit, and explicit reuse/unlink.
3. Preview the exact rectangle, diagonal/trapezoid mask or inset used in the PDF, with pan/zoom and identical server crop math. Normalize EXIF orientation before calculating dimensions. Prevent exposed empty edges.
4. Preserve full original files plus normalized derivatives and crop metadata. Provide a contain mode for diagrams/screenshots and source-specific cover mode for photographs. Never stretch to fit.
5. Support uploaded annotated aerials **and** editable normalized-coordinate polygons/lines/pins with editable legend labels. Apply annotations in image coordinates before placement crop so they stay aligned. Swapping an image must explicitly reset or revalidate its annotations.
6. Any address, arrow, colored work area or legend baked into a reference photograph must be extracted/rebuilt or replaced as a whole uploaded diagram; it cannot masquerade as separately editable text. New aerials must not retain the previous customer's map label.
7. Missing images show editor placeholders only. Strict render/send validation blocks required missing/broken slots; it never inserts an unrelated stock house or collapses a frame.

## 4. Phased execution

Execute sequentially. Each phase produces reviewable files and has a concrete exit gate. New templates stay disabled until their own visual and functional gates pass. No broad rewrite of unrelated CRM modules is required.

### Phase 0 - Freeze sources and specify all 16 pages

**Tasks**

- Record original PDFs and SHA-256 hashes in a manifest; never alter the originals. Render fixed-DPI reference pages with a pinned PDF rasterizer.
- Complete the per-page region/field/photo manifest, full copy transcription, image placements, clip paths and source-specific style measurements. Use OCR only as an aid; compare all wording/numbers visually.
- Extract original raster images and available font objects. Inventory repository branding and font assets against the PDFs. Identify the actual fonts for rasterized headings/body text rather than assuming the current Barlow/Inter/Montserrat stack matches.
- Recover clean decorative layers and reusable logos from available source assets; reconstruct only where needed. No generative redrawing of exact logos or artwork. If editable Canva/source artwork is unavailable, first produce one representative reconstructed page to establish whether it can meet the exact-match requirement.
- Record all source anomalies listed above. Keep reference values untouched and define separate live defaults.

**Deliverables:** proposed `backend/tests/fixtures/estimate_templates/manifest.json`, source-data fixtures A-D, region maps, reference renders, reusable asset inventory and unresolved fidelity list. Large raster baselines can live in artifact storage with hashes instead of bloating Git.

**Exit gate:** 16/16 pages accounted for; 100% visible values/photographs mapped; exact page rectangles recorded; font/artwork recovery issues resolved or specifically identified. Do not activate an approximation while calling it exact.

### Phase 1 - Add the shared template catalog and validated payloads

**Tasks**

- Extend the backend registry with the four IDs above, exact page sizes/counts, version, renderer/context builder, schema, wizard sections, photo slots, content defaults and feature status.
- Serve one authoritative catalog through `/estimates/templates`; use generated/typed frontend contracts. Keep preview page numbers as validated integers within each template's range.
- Add discriminated Pydantic/TypeScript payloads, reusable value objects and explicit legacy adapters. Distinguish absent, null, blank and zero; do not use truthy fallbacks for numeric values.
- Create template-aware create/update/draft lookup flows with strict template validation. Allow incomplete drafts; require all mandatory fields, fitted content and financial consistency for final output/send.
- Version JSON payloads; plan a small Alembic migration only if asset/revision/fingerprint persistence needs columns or tables. Do not create four duplicate estimate tables.
- Make draft resume/template switching explicit. Keep saved drafts isolated by estimate/template; switching creates a new initialized draft or an intentional conversion with retained old data, never a destructive default merge.
- Preserve resource access checks for all preview, asset, save, render and send operations; reuse existing permission conventions.

**Primary files:** backend registry/schemas/model and `api/admin/estimates.py`; CRM types, catalog access, estimate queries, `TemplateStep.tsx` and `WizardShell.tsx`.

**Exit gate:** catalog and selected renderer agree; five intended choices are representable; legacy payloads still load; each new schema round-trips its fixture; unknown template keys fail explicitly; changing templates cannot overwrite another draft.

### Phase 2 - Implement durable photo assets and placement editing

**Tasks**

- Extend the existing upload flow and `PhotoFrameEditor` into reusable slot/placement controls. Add masked previews, galleries, captions, linked assets and annotation support described in section 3.
- Decode actual image bytes, validate bounded file size/pixel dimensions, normalize orientation, and transcode supported formats. Preserve source originals and record derivative MIME type, width, height, hash and asset ownership. Reject corrupt or unsupported files clearly.
- Use the existing `backend/app/core/storage.py` abstraction or the deployment's established durable media store, with a compatible adapter for existing `/static/uploads/...` assets. Confirm API and PDF workers can resolve the same assets after restart/deploy.
- Store stable asset IDs/object keys rather than expiring signed URLs. Resolve authorized asset bytes for the renderer; do not make rendering depend on arbitrary external image requests or local workspace paths.
- Define retention for replaced/orphan uploads without deleting media referenced by sent revisions. Mirror actual format support in every file input.

**Exit gate:** every declared slot can upload/replace and survive save/reload; shared images retain separate crops; supported phone-image formats actually render; required missing photos fail clearly; portrait/landscape images and annotations match editor/PDF placement.

### Phase 3 - Unify template rendering, revision handling and previews

**Tasks**

- Introduce one render service: load estimate -> authorize -> select registered template/version -> validate/normalize -> resolve company snapshot/assets -> build context -> render Jinja2 -> render Chromium PDF.
- Make preview, generic download, specialized download and send call that service. Retain old endpoints as adapters where needed. Use a common bounded PDF execution path rather than separate unbounded `to_thread` calls.
- Preserve per-template page sizes via explicit CSS `@page` and renderer metadata. Handle A's custom dimensions and C's appendix exactly. Do not scale every document to Letter or silently crop overflow.
- Embed local fonts and immutable assets. Wait for font readiness and successful image decoding; return actionable errors for missing assets or layout overflow. Use a deterministic Chromium version, print background, zero margins and consistent print styles.
- Implement a preview page navigator with all 3/4/5 pages, correct aspect ratio, and selected-page rendering from the same HTML. Target live photo updates by slot IDs, not `.c-photo`/`.p-photo`.
- Use optimistic revision checks for autosave, discard stale preview responses and flush pending saves/uploads before download/send. Validate the exact saved revision used by the action.
- Compute an artifact fingerprint from canonical payload, company snapshot, asset hashes/crops, template version and rendering version. Invalidate stale PDF links on edits; reuse only a matching artifact.
- Snapshot the sent version and its assets/PDF. Later company settings, photo replacements or template CSS changes must not retroactively modify an already sent document. Editing a sent estimate creates a subsequent revision.

**Exit gate:** changing a field/photo after a previous export changes both the next download and email attachment; preview and PDF use the same context; every source page size/count survives; all existing template keys remain functional.

### Phase 4 - Build A: concrete tile leak repair, end to end

**Tasks**

- Add `concrete_tile_leak_repair.html` and its context/defaults. Reproduce the custom-size cover, angled photos, six-stage scope layout, product panel, special/original prices, warranty/payment page and exact footer variants.
- Build editor sections for identity, photos, six work stages, product, pricing, warranties/payments and review. Use per-region measured text limits, not the old two-option caps.
- Make all prices, promotion copy, allowances, warranty numbers, payment fields and repeated client/company values dynamic.
- Run the complete create -> upload -> edit -> save -> reload -> preview all pages -> download -> simulated-send workflow.

**Exit gate:** all three reference pages pass visual comparison; a second customer/photo dataset changes all relevant regions without old data remaining; oversized text fails visibly instead of clipping; the existing two-options flow still passes.

### Phase 5 - Build B: gutters, fascia and maintenance

**Tasks**

- Add `gutters_fascia_maintenance.html` with the exact four-page order and four-card grid.
- Implement all cover thumbnails, four service photos, eight-gallery placement/caption controls and header photos. Preserve card-specific scope lengths and best-value artwork.
- Implement alternative/package selection and an explicit resulting estimate value without double-counting included services. Preserve null/blank investment and payment fields in the reference fixture.
- Add the 3/5 warranty and three-stage payment variant with dynamic terms, methods, fees and credential text.

**Exit gate:** all four pages pass; every photo placement is replaceable; blank and populated price states preserve geometry; option/package selection produces the documented total; all eight captions persist correctly.

### Phase 6 - Build C: solar/tile repair and maintenance, including appendix

**Tasks**

- Add `solar_tile_repair_maintenance.html` with **five pages** in the source order: cover, conditions, scope, warranty/payment, aerial appendix.
- Implement seven-gallery photos, editable/uploadable central diagram, legend, findings photo, three service photos, product/allowance illustrations, independent header image and appendix placement.
- Bind panel count/rate, tiles, plywood, area, extra-work rates, service amounts, promotion/qualifier copy and service-specific warranties. Support explicit price overrides so source values can be reproduced without invented recalculation.
- Add four-stage payments supporting fixed/percentage/balance types and exact display labels. Preserve the source's mixed labels in the reference fixture while requiring reconciled calculations for live proposals.
- Preserve appendix image placement and white margins; no automatic extra header, footer or page removal. Its screenshot can be replaced as an uploaded asset; its address marker must be replaceable/rebuilt for a new job.

**Exit gate:** all five pages pass; appendix retained; annotation geometry survives crop/save/reload; no old address remains in a new-property render; new financial schedules reconcile before send.

### Phase 7 - Build D: complete roof conversion and exterior upgrade

**Tasks**

- Add `roof_conversion_exterior.html` with cover, scope, conditions and warranty/payment pages in that order.
- Implement tear-off/decking, roofing/solar, ventilation/gutter scopes and their images/illustrations/allowances. Bind panel count, material names, prices and every text region.
- Reuse the gallery/diagram editor from C while retaining D's precise geometry, captions, header panorama and legend wording.
- Preserve separate service-strip versus final-page warranty values. Implement the 10/30/30/balance payment display as data and validate actual balance calculations.

**Exit gate:** all four pages pass; every price/warranty/photo/caption changes independently where intended; no layout drift from sharing C's components; complete new-property workflow passes.

### Phase 8 - Full verification and staged activation

**Tasks**

- Run the visual, data, photo and lifecycle checks below across all five lineup choices plus saved legacy keys.
- Verify lead/client prefill, direct studio navigation, draft restore, archive/reopen, permissions and existing pipeline/client stats integration. Confirm totals use selected services and amounts.
- Check public proposal display/signing and estimate-to-job/contract handoff: the selected scope, amount and accepted revision must agree. If the current portal cannot express a template's selection model, add a safe typed projection and matching acceptance fields before enabling acceptance for it.
- Deploy complete templates disabled to staging; validate representative estimates and all page sizes there, then activate only completed entries. Use simulated/local email tests during development, not real customer dispatches.
- Preserve historical artifacts and legacy routes on rollback. Disable the new template's creation flag if needed without hiding or breaking existing estimates.

**Exit gate:** five usable choices in production; all 16 new source pages and current-template regression checks pass; no placeholder choices are presented as working; deployment and rollback instructions are recorded.

## 5. Verification specification

### Visual fidelity

For each source-data fixture, compare rendered PDFs at identical page dimensions/DPI. Produce a side-by-side image, 50% overlay and difference image for every page. Check the complete pages and close-up regions for title glyphs, diagonal borders, photo crop, gradients, partner logos, shields, bullets, tables, captions, payment columns and footers.

Require exact page count, order and physical sizes; zero added/removed objects; zero clipped/overlapping content; and no unapproved visual change. Measure anchor geometry with a target maximum displacement of 0.5 pt. Use regional pixel/perceptual comparison to locate differences; establish rasterization noise from same-source renders before setting thresholds. A high overall similarity score cannot excuse a wrong logo, font, price, or missing appendix. An imperfect match remains unresolved, not automatically accepted under a percentage score.

### Dynamic-data completeness

- Maintain a test matrix from every field in the manifest to its UI control, saved path and rendered occurrence.
- Mutate every binding with a distinct sentinel value, render, and verify the intended occurrence changes. For flattened source regions now rebuilt as text, verify searchable PDF text where practical and visually check formatting/placement.
- Use a second completely different customer, company snapshot, photo set, scope, quantity, warranty and payment schedule. Confirm zero old customer labels, baked addresses, prices or project photographs remain, including inside raster assets and diagrams.
- Test zero, null, blank, cents, long names/addresses/emails, punctuation, multiline scopes and oversized amounts. Define measured supported lengths per region; reject overflow without ellipsis, font shrinking, hidden clipping or unexpected extra pages.
- Dynamic does not mean unlimited text in a fixed page: preserve exact typography and geometry, show clear limits, and let the estimator shorten content. More scopes/photos than the source supports require a separate explicitly designed variant, not silent rearrangement.

### Photos and diagrams

- Cover every slot: missing, corrupt, unsupported, very large, portrait, landscape, rotated phone image, transparent product asset, linked reuse and independent crop.
- Assert normalized MIME/extension, orientation, dimensions and durable retrieval. Block broken images before printing.
- Verify gallery order/captions, assignment after batch upload, same-image different-crop reuse, annotation alignment and appendix contain placement.
- Verify asset access and cross-estimate ownership. Existing static URLs continue working through their adapter.

### Persistence, financial correctness and delivery

- Create/reopen each template, autosave during slow uploads, refresh mid-edit, switch pages, switch drafts and open two tabs. Confirm no dropped fields or stale overwrites.
- Test alternatives, bundles/components, price overrides, blank prices and schedule rounding; totals agree across estimate list, lead/client stats, portal and job/contract handoff.
- Export revision N, edit to N+1, then send: attachment bytes/fingerprint must match N+1. Test changed company snapshot and replaced photos as well as text changes.
- A sent revision remains reproducible after templates/company settings change. Duplicate send retries do not create inconsistent revision records.
- Backend API tests extend `backend/tests/test_domain_estimates.py` or focused new estimate test modules. Frontend tests cover schema/selection/slot/crop behavior. Expand `crm/e2e/journey_4_estimates.spec.ts` into real parameterized create/edit/reopen/export journeys. Run backend tests against a dedicated test database.
- Run relevant pytest, CRM TypeScript/lint/unit/e2e checks and repository quality gates when implementing. This planning review did not run the application or claim those checks already pass.

## 6. Implementation sequence and completion checklist

Dependency order: **0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 -> 8**. Finish A end to end first to prove the shared platform, custom sizing and fidelity process. B establishes four-card and eight-photo support; C establishes diagrams, four-stage payments and appendix handling; D reuses those capabilities with its own exact composition.

- [ ] Source manifests and all 16 baseline pages frozen.
- [ ] All artwork/fonts needed for exact dynamic reconstruction resolved.
- [ ] One backend catalog, five intended active choices, typed versioned payloads.
- [ ] Every printed value has a tested data binding and editor/configuration source.
- [ ] Every project/photo/product slot has upload or replace controls and durable assets.
- [ ] Preview, export and send use the correct template and saved revision.
- [ ] A: 3 custom-size pages verified.
- [ ] B: 4 Letter pages verified.
- [ ] C: 5 Letter pages, including aerial appendix, verified.
- [ ] D: 4 Letter pages verified.
- [ ] Existing two-options and saved legacy estimates preserved.
- [ ] Visual differences, stale PDFs, draft collisions, financial mismatches and missing assets resolved.
- [ ] Staging validation complete; activate each template only after its gates pass.

The implementation checkpoint above records the current work. The phase acceptance gates below remain the completion criteria; draft layout code alone does not satisfy them.
