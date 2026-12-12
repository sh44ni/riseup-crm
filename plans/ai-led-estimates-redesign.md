# AI-led Estimates redesign — implementation plan

Status: **IMPLEMENTED AND VERIFIED LOCALLY**. The latest approved workflow is brief-first preparation, complete AI generation, then revisable page review. See [brief-first evidence](../qa/proposal-studio/brief-first/README.md). Earlier page-review verification remains in [guided evidence](../qa/proposal-studio/guided/README.md).

Latest visual correction, November 30, 2026: the user requested a cleaner modern layout and rejected decorative gradients/glows. The delivered layout places conversation on the left and the document on the right, with a compact shared header, flat neutral surfaces and fewer nested containers. Existing CRM desktop navigation and branding remain in place. See [clean UI evidence](../qa/proposal-studio/ai-ui-clean/README.md).

This plan replaces the interaction direction of the existing Studio following the user's November 30, 2026 feedback. The existing rendering, finance, private-media and revision foundations remain reusable. The previous manual-editor UI does not satisfy this revised product direction.

## Confirmed decisions

- The AI should behave as a worker assisting the person building the estimate.
- Select the customer first, collect the complete job brief and materials, let the AI generate the entire initial estimate, then review/revise its pages. This supersedes the earlier cover-first setup.
- The AI proposes the next appropriate page based on the job. The human controls progression.
- **Chat only** for scope, amounts, warranties, payments and editing instructions. No financial confirmation cards, inspector forms or advanced manual-editing drawer.
- Every draft page remains dynamic and revisable. Reviewing a page does **not** lock it.
- Retain the CRM's current glass-style design and layout; update branding throughout the CRM using the supplied assets.
- Prepare this complete plan before implementation. The clarification questions have been answered.
- Later user correction: keep the Estimates desktop design consistent with the rest of the CRM; responsive Estimates layouts and mobile-only CRM navigation are excluded.

## 1. Customer-first entry

1. New Estimate opens an in-CRM customer-selection step.
2. Search/select an authorized existing customer or lead; show the selected identity and property for confirmation. Prefilled links from Client 360 or a lead remain usable.
3. If a customer must be created, use the existing CRM customer/lead flow and return to the estimate. Do not ask the AI to guess or silently create an identity.
4. Create the draft once after the selection, preserving idempotent creation and refresh recovery.
5. Open a dedicated preparation surface with the customer/property already known. Collect one freeform job brief covering scope, instructions, measurements/materials, prices/options, warranty and payments.
6. Attach project photos, marked map images and PDF/TXT/MD references before generation. Autosave the brief, retain private files, and recover unfinished instructions after reload.
7. “Check what’s missing” reads the full brief and materials, explains what is ready and asks focused questions in chat. It cannot edit the document. Optional materials may be skipped and explicitly deferred facts stay unresolved.
8. “Create first draft” saves the latest instructions and asks the AI to build the whole estimate: appropriate scope, options, image pages, pricing and terms, composed and checked together. No cover preview or per-page approval interrupts this initial generation.
9. Open the clean conversation-left/document-right review workspace only after a complete first draft succeeds. Missing essentials or partial generation leave preparation, brief and files intact; the model cannot approve or send the estimate.

Acceptance: no blank estimate is created merely by opening the customer picker; selecting a customer and refreshing does not create duplicate drafts or lose the selection.

## 2. The AI's working conversation

- After the complete first draft is created, the assistant introduces the current page and asks the next useful question: for example, “The first draft is ready. Here is the cover—what would you like to change?”
- It reads existing facts, interprets the person's instruction, executes its editing tools, updates the real page and explains what changed.
- It asks one focused question at a time where possible. It does not make the person fill out a large form or supply information the CRM already knows.
- Conversation is continuous across the estimate, with visible page context. Going back to the cover or a scope page preserves earlier answers.
- Actual tool progress describes actual work: reading facts, arranging content, updating a page and checking fit. No simulated generation messages.
- Prices and commercial facts come from explicit human instructions or reviewed company knowledge with clear human confirmation. Missing facts stay unresolved.
- Existing company/credential permissions still apply through conversation; the AI cannot grant itself approval or permission.

Acceptance: the person can create and change an estimate through conversation without opening manual scope, pricing, warranty or payment forms.

## 3. Dynamic page-by-page progression

1. Start review on the cover after generating all applicable pages, and respond to the person's requested changes.
2. When the person is satisfied or asks to continue, the AI suggests the next relevant page and explains its purpose.
3. Review and refine that existing page using the saved job brief, materials and the person's new instructions. Ask only for genuinely missing details.
4. Repeat for the pages the particular job needs: scope/service details, condition photos, image maps, alternatives/pricing, coverage and payments, as appropriate.
5. Combine or extend content using the existing layout registry and measured pagination. Do not force every job into the same page count.
6. Support natural instructions such as “next,” “go back to the cover,” “add a maintenance option” and “change the repair price.” Small navigation controls may also move between pages; they do not expose editing forms.
7. The person can revisit any draft page at any time. Review markers describe the current version rather than creating a lock.
8. A dependent change updates affected pages and totals. Previously reviewed affected content becomes “changed since review,” with an explanation in the conversation.

Shared HTML/PDF artifacts remain immutable. Subsequent drafting creates a new revision rather than changing a document already sent to a customer.

Acceptance: a price change made late in the conversation updates investment and payment figures; the person can revisit and revise the cover after reviewing later pages, without an unlock operation.

## 4. Focused AI-assisting tools

Replace the right inspector and bulk editing tabs with a small set of contextual actions alongside the conversation:

- Upload project photos or a cover image.
- Upload an already marked map image; preserve its labels and use contain by default.
- Attach a reference or job notes for the assistant.
- Ask the assistant to use approved company knowledge, compare options, adjust wording, change the arrangement or prepare the next page.
- Undo an assistant change, revisit history, save/exit and resume.

Actions provide intent and source material to the assistant. They do not open the previous manual editor. Exact changes to amounts and terms continue through chat. Upload classification, replacement and reuse remain permission-scoped and revision-safe.

If the provider fails, retain the draft and conversation, explain the actual failure and offer retry/resume. Do not silently switch to the discarded manual wizard or pretend that content was generated.

## 5. CRM-native workspace

- Keep the CRM navigation/sidebar and Estimates context visible. Remove the Studio's independent full-screen takeover.
- Reuse the CRM's established glass surfaces, borders, shadows, spacing, type hierarchy, buttons, focus styles and light/dark behavior.
- Main desktop arrangement: a clear current-page preview and a focused assistant conversation, with a compact page/progress control.
- Remove the three-region editor, large inspector, dense fields and six manual-editing tabs from the new authoring journey.
- Use the current CRM modal and feedback patterns for history, recovery and sharing.
- Keep the same desktop preview/conversation arrangement and existing CRM sidebar at all viewport sizes. Do not add a mobile navigation drawer or separate responsive Estimates layout.

Acceptance: entering Estimates feels like working inside the same CRM. The person sees the current page, the AI's current question and an obvious way to continue.

## 6. Current branding across the CRM

- Replace the old embedded Branding 2.0 artwork in shared `BrandLogo` and `BrandIcon` with the supplied, pinned SVGs.
- Use the approved colored horizontal logo, white horizontal logo and emblem in the appropriate light/dark/compact contexts.
- Apply the shared components consistently to navigation, login, shared headers, branded loading/empty states and other CRM logo placements. Verify the favicon and eliminate old logo references.
- Update shared brand tokens and branded accents around the supplied sky, sun, roof-red and charcoal palette. Keep readable darker action/text shades and semantic status colors.
- Retain the CRM's glass design, navigation structure, existing business workflows and stored company/legal facts.
- Preserve the approved PDF brand assets and avoid accidental recoloring, stretching or redrawing of supplied artwork.

Acceptance: current artwork is consistent throughout the CRM in light/dark themes and collapsed/expanded navigation, with no old logo appearing in reviewed surfaces.

## 7. Backend and state changes

- Use the dedicated guided-workflow JSON record, separate from the canonical exported document: preparation/review stage, saved human brief, clarification answers, private reference metadata/extracted text, missing questions, active page, proposed next step and page review fingerprints. The intake additions need no schema migration.
- Keep canonical document/renderer fingerprints and existing issued artifacts stable. Any new persistence migration is additive.
- Extend AI request context and its durable nonce identity with the guided stage/current page, so retries and reconnects resume the same operation.
- Supply the worker with the full saved brief, authorized image metadata, bounded reference-reading tools and human clarification answers during preparation; use current-page content and relevant facts during review. Reuse the closed editing, catalog, media, finance, layout and composition tools.
- Add conversational coverage for operations that previously depended on manual forms, including explicit human review of source-backed company details, scope, terms and payment choices.
- Distinguish a request to draft/revise content from explicit human confirmation of the current page/version. Ambiguous messages cause clarification; the AI cannot approve its own proposal. Progression never authorizes sending.
- Reuse page dependency projections to detect meaningful changes after review. Reviews are reversible metadata, not page locks.
- Retain authorization, linked-customer validation, optimistic saves, history, exact-cent arithmetic, private storage and immutable publication behavior.
- Preserve legacy estimate opening, original PDFs and annotation features. Existing drafts reopen safely in the new guided experience; accepted/issued business records retain their integrity rules.

## 8. Implementation order

| Stage | Deliverable | Verification before advancing |
| --- | --- | --- |
| A | Guided state, conversational action contract and customer-first creation | Scoped authorization, idempotency, reconnect, review invalidation and no unintended approval/send tests |
| B | CRM-native cover/conversation workspace and current shared branding | Actual CRM desktop screenshots and light/dark checks; no manual inspector in the new journey |
| C | Real AI page preparation, changes and suggested progression | Cover → scope → relevant following pages; return/edit earlier pages; truthful tool receipts and failure recovery |
| D | Contextual uploads, image maps, company knowledge and history | Real uploads and targeted conversational changes; preserved markings/crops and stable references |
| E | Final conversational review, PDF/export and estimate sharing | Missing facts block finalization; price/payment consistency; original issued artifacts stay unchanged |
| F | Full regression and development handoff | CRM browser journey, desktop/accessibility checks, backend/frontend suites, actual PDFs, production builds; restart and smoke-test the running dev servers |

## Definition of done

The person can select a customer, provide the complete brief/instructions/photos/maps/references, check missing information, generate the whole initial estimate, ask for changes, continue through AI-proposed review pages, revisit any earlier draft page, upload photos/maps, provide exact commercial instructions in chat, and finish a valid estimate without using manual editing panels. The UI matches the CRM's glass design, current branding appears consistently across the CRM, and existing financial, persistence and publication protections remain verified.

This revision does not add or redesign contract or invoice workflows. Branding changes apply to shared CRM presentation; operational changes remain in Estimates.
