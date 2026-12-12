# Proposal Studio: Phase 00 discovery

Source: [shared implementation specification](https://chatgpt.com/share/6b0c7494-2d40-83e8-8873-45aa128a1de1). Discovery started November 29, 2026. Gate 00: **PASS**, with the limitations below recorded. This report describes the working tree, including pre-existing uncommitted work.

## Existing workflow and dependency map

| Boundary | Current implementation | Integration requirement |
| --- | --- | --- |
| Estimates listing | `crm/src/pages/EstimatesPage.tsx`; TanStack Query and graph invalidation | Keep list, filters, historical records and lead/client entry links. Replace creation choices only at Gate 08. |
| Creation | `NewEstimateChooserModal`, uploaded PDF workflow, `EstimateStudio`, `MockAiEstimateStudio` | The AI option is explicitly a disposable demo with sample prices and timed simulated progress. It is not the production assistant. |
| Editing | Existing two-options wizard and four reference studios; shared preview, navigation, crop and annotation components | Reuse proven preview/image controls, preserve old document discriminators, introduce a separate composed-document format. |
| Catalog | Backend `estimate_template_registry.py`, consumed by frontend | Whole-document catalog: one active two-options design, four reference designs awaiting visual approval. A page-layout registry must be a distinct concept. |
| Schema | `ReferenceEstimate`, fixed service/stage/photo counts and maximum four payments | Keep legacy schemas unchanged. New canonical documents need variable services, offers, payments and pages. |
| Persistence | `estimates.proposal_data` JSONB, `template_key`, integer `version` | Existing business columns feed other modules. Build additive document/revision storage; link to estimates through a deliberate Gate 08 adapter. |
| Save | Reference drafts use optimistic revisions and invalidate cached PDF URLs | Extend this discipline to every new mutation; restoration appends history instead of overwriting it. |
| Render | `estimate_rendering.py`, Jinja2 and Chromium/Playwright | Reuse the renderer; do not introduce a second preview design. Existing four reference exports remain gated. |
| Media | Validated/normalized image bytes, local estimate uploads, per-placement crops and normalized vector annotations | Reuse decoding and annotation math. Durable originals, access checks and retention require further work. |
| Permissions | Module permissions plus record scope checks for estimates and linked clients/leads | Apply both at the new API boundary. Never infer authorization from a supplied customer ID. |
| Contact sync | `sync.py` updates estimate columns and known JSON shapes, including sent records | New drafts must use a typed adapter. Approved/exported snapshots must stay immutable. Existing reference `client.property` differs from legacy `client.address`. |
| Delivery | Saved-template HTML/PDF/send dispatch; email, follow-up reminders, lead state, client statistics | Preserve side effects and delivery gates. New creation must never automatically send. |
| Acceptance | `api/public/proposal.py` exposes one total, captures signature, creates/reuses a job, updates lead and client | Selected offer, accepted total and immutable revision must be the same. Never sum mutually exclusive offers. |
| Contracts/invoices | Contract estimate links and prefill; invoice `estimate_id`; jobs `estimate_id` | Existing identifiers and financial projections must survive migration. |

## Branding and reference inventory

The originally specified folder was absent. The user supplied three replacement SVGs; their unchanged bytes are now in `riseupfinalbranding/`. These are the current approved source for this work:

- `riseupbranding-basickit-01.svg`: colored horizontal lockup, 216.83 × 73.19 viewBox.
- `riseupbranding-basickit-02.svg`: white horizontal lockup, 245.11 × 73.19; requires a dark background.
- `riseupbranding-basickit-03.svg`: circular mark/favicon, 71.9 × 71.9.

Extracted artwork colors: charcoal `#1F1F1F`, sky `#5BC3EF`, yellow `#F8C512`, red `#E63A2E`, white. Outlined logo lettering does not establish a licensed body font. Typography and document grid are selected and verified in Phase 02A. Do not derive business credentials from logo artwork.

All four local PDFs match the frozen source SHA-256 hashes and page dimensions. All 16 pages were visually reviewed using the existing source raster baselines, assembled into new contact sheets in `qa/proposal-studio/phase-00/`. These are discovery references, not approved regression baselines for the new renderer.

| Scenario | Source prefix | Pages | Composition to retain |
| --- | --- | --- | --- |
| Local tile leak repair | 418DCBD4 | 3, custom 827.25 × 1069.5 pt | Angled hero/detail cover, six numbered stages, material illustration, discount strip, two warranty shields, three payments. |
| Exterior options | 69B6CDCC | 4, Letter | Split hero and four thumbnails; 2 × 2 offer cards including a combined package; eight-condition-photo gallery; three payments. |
| Solar/tile/maintenance | F7FEB147 | 5, Letter | Hero cover, seven photos around a central annotated map, three service columns, four payments, aerial appendix. |
| Roof conversion | FEF7456C | 4, Letter | Hero cover, three service columns, seven-photo/map evidence, four-payment/warranty page. |

Reusable primitives: compact/hero headers, angular photo frames, section headings, numbered service headers, scope lists, captions, price/discount panels, inclusion strips, warranty shields, milestone icons, financing and credential strips, map legends and footers. Page compositions and business values must remain separate.

Historical addresses, warranty inconsistencies, different printed license numbers, a package overlapping component services, and a non-reconciling sample payment schedule must not become live defaults. Reference fixtures preserve historical evidence; the new engine validates confirmed values.

## Architecture decisions and migration strategy

1. Keep FastAPI/Pydantic/SQLAlchemy/PostgreSQL and Jinja2/Playwright. No rendering-stack rewrite.
2. Add a distinct canonical document discriminator. Existing `schemaVersion: 1` alone cannot distinguish reference payloads from composed documents.
3. Store variable services once. Represent alternative offers as references to those services, with an explicit selected offer and selected add-ons. Price a single offer at a time. Package overrides are explicit.
4. Use integer cents and decimal quantities, with documented rounding. Blank prices remain unknown, never silently zero.
5. Pin company, warranty, payment and branding snapshots to each document revision. No live lookup may change an exported revision.
6. Add document/revision tables without changing legacy rows. Test migrations in an isolated local PostgreSQL schema. Keep storage internal until authorization and CRM adapters are ready.
7. New document creation and revision restoration are transactional. Stale writes fail; restoration creates another revision. History is append-only.
8. Development galleries/fixtures are separate HTML entries; production `index.html` does not import them. They must never call live CRM APIs.
9. Gate 04 must pass before GPT integration. One runtime tool-calling assistant operates validated document commands. Current mock generation code is not a source of prices or scope.
10. Gate 08 introduces listing/legacy adapters and rollback controls. Unknown document formats must fail explicitly; never fall back to the two-options renderer.

## Verification and limitations

- Existing backend unit baseline: **39 passed, 12 skipped** (`tests/unit`, isolated from repository integration fixtures). Skipped tests are not a pass.
- Existing frontend estimate baseline: **22 passed across 9 files** (reference, mock and shared wizard components).
- Source verification: four SHA-256 hashes, all 16 page counts/dimensions match the frozen manifest, checked with `pypdf`.
- The existing full source-inspection command needs PyMuPDF (`fitz`), which is absent in the inspected Python runtimes. No source manifest was rewritten to bypass this.
- Browser baseline: listing, three creation choices, five-template chooser, and all three attached brand assets inspected with the browser's Playwright locators and screenshots. Viewport: 1280 × 720. Current baseline is the isolated Estimates page with synthetic data, not authenticated production E2E.
- Browser screenshots are present in the review session; persistent UI screenshot files/regression baselines remain to be captured by the later QA suite. Source contact sheets and asset fingerprints are persisted.
- Initial discovery harness omitted the CRM canvas context; that fixture defect was corrected and re-inspected. It is not a reported production contrast defect.
- Docker is not running. Local PostgreSQL listens on port 5432; database test access is evaluated in Phase 01 without running global test bootstrapping or migrating existing customer tables.
- No OpenAI integration or live API test has been performed. API configuration belongs to Phase 06.
- Brand/policy source is identified; precise typography, approved service wording, commercial policy defaults, and deployment topology remain explicit later-phase inputs. Missing commercial data blocks finalization rather than being invented.

Gate 00 passes for architecture and source discovery. This does not certify production functionality, a completed redesign, migration execution, or any subsequent gate.

Map implementation boundary: uploaded map images are authoritative, including any markings already present. New map pages use the media pipeline and preserve the full image by default. Legacy annotation functionality remains compatible; new map creation does not depend on vector drawing or an external map provider.
