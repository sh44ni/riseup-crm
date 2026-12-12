# Intelligent Estimate & Proposal Studio implementation tracker

Authoritative product requirements: [shared specification](https://chatgpt.com/share/6b0c7494-2d40-83e8-8873-45aa128a1de1). Repository-specific decisions: [Phase 00 audit](../docs/architecture/proposal-studio-discovery.md).

This work replaces new proposal creation through gated implementation. Existing reference-template work remains available and is not automatically activated. The older `estimate-template-expansion-plan.md` describes historical template reproduction; this plan governs the new composition architecture.

Scope correction, November 30, 2026: the user explicitly requested **Estimates only**. Contract and invoice changes introduced during integration were removed, preserving prior workspace edits. Finalization covers estimate creation/editing, AI/manual tools, image and map uploads, catalog snapshots, preview/PDF, sharing, customer estimate acceptance, existing estimate CRM links and legacy compatibility. Contract/invoice redesign and adapters are excluded from the remaining gates.

Later UX correction, November 30, 2026: the user requested a customer-first, chat-only, AI-led page-by-page authoring journey, dynamic revisable pages without review locks, the existing CRM glass style and current branding throughout the CRM. That revision is now implemented and verified locally; the latest direction retains the CRM's desktop layout rather than introducing responsive Estimates navigation. See the [AI-led redesign plan](ai-led-estimates-redesign.md) and its linked verification report. The gates below remain historical evidence for the prior Studio foundations.

| Gate | Scope | Status | Required evidence |
| --- | --- | --- | --- |
| 00 | Discovery, references, latest brand, dependencies, migration/test strategy | PASS | Audit, asset inventory, 16-page reference review, scoped test baseline and browser discovery. |
| 01 | Canonical data, pricing, policies, assets, revisions and additive persistence | PASS | [Phase report](../qa/proposal-studio/phase-01-report.md); 40 tests including isolated PostgreSQL persistence/migration; scoped Ruff. |
| 02A | Brand foundations and alternative visual explorations | PASS | [Phase report](../qa/proposal-studio/phase-02a-report.md); three inspected Letter studies, embedded OFL fonts, measured fit. |
| 02B | Primitive library and development gallery | PASS | [Phase report](../qa/proposal-studio/phase-02b-report.md); seven inspected groups, measured integrity, 43 foundation tests. |
| 02C | Composite document components | PASS | [Phase report](../qa/proposal-studio/phase-02c-report.md); eight visually inspected/fit-checked component groups. |
| 03A | Cover and scope layouts | PASS | [Phase report](../qa/proposal-studio/phase-03a-report.md); 14 page variants, long-title fallbacks, 50 foundation tests. |
| 03B | Evidence, galleries, maps and commercial pages | PASS | [Phase report](../qa/proposal-studio/phase-03b-report.md); 19 variants, 25 cases / 27 pages, image maps and 54 foundation tests. |
| 04 | Deterministic page registry, composition and pagination | PASS | [Phase report](../qa/proposal-studio/phase-04-report.md); eight scenarios / 73 inspected PDF pages, complete coverage, 61 tests. |
| 05 | Durable media, crops, uploaded map images and assignment | PASS | [Phase report](../qa/proposal-studio/phase-05-report.md); immutable private originals, derivative/crop PDF review, 76 foundation tests. |
| 06 | Secure GPT tools, intake and incremental editing | PASS | [Phase report](../qa/proposal-studio/phase-06-report.md); 112 tests, actual synthetic intake/edit/vision API checks, reviewed PDF, immutable turn tracking. |
| 07A | Desktop studio, preview, inspector, revisions | PASS | [Phase report](../qa/proposal-studio/phase-07a-report.md); inspected desktop/tablet/mobile, 12 clean accessibility scans, four state tests, lint/typecheck/build. |
| 07B | Intake, interaction polish, accessibility and mobile | PASS | [Phase report](../qa/proposal-studio/phase-07b-report.md); manual intake after AI failure, exact totals/PDF, media/recovery/history flows, keyboard/mobile and clean accessibility checks. |
| 08 | Estimates replacement and rollback | PASS | [Phase report](../qa/proposal-studio/phase-08-report.md); real-router creation/reload/catalog/sharing/acceptance, scoped permissions, legacy compatibility and rollback. |
| 09 | PDF parity, rendered integrity and reliability | PASS | [Phase report](../qa/proposal-studio/phase-09-report.md); 13 scenarios / 103 Letter pages, zero measured overflow or coverage failures, immutable exports and inspected PDFs. |
| 10 | Product polish and release review | PASS | [Final report](../qa/proposal-studio/phase-10-report.md); 145 backend and 44 frontend tests, real-router browser QA, five clean accessibility scans, both production builds, documented rollout boundaries. |

Each report records implementation, decisions, changed modules, tests, visual findings/artifacts, limitations, migration effects and PASS/FAIL/BLOCKED. Never treat IN PROGRESS, skipped or blocked verification as a passed gate.

## Mandatory scenario matrix

A: solar/tile/maintenance, three prices, hero, gallery/map, service warranties, four payments. B: roof conversion/materials/solar, long scope, four payments. C: one leak repair, hero/damage/product photos, discount, three payments. D: exterior options/package and eight photos, never summed as included work. E: no photos. F: excessive photos/continuation. G: missing commercial data. H: targeted conversational edits/undo. I: failed AI call/manual recovery. J: legacy CRM records. K: conflicting identity, warranties or payment totals.

## Restart instructions

Read the audit and the last phase report, inspect the current working tree, rerun only checks needed for changed areas, and continue the earliest unpassed gate. Do not replace creation UI or expose new delivery endpoints while earlier gates remain incomplete. Use the attached files in `riseupfinalbranding/`; no additional branding confirmation is needed.

Map workflow: maps are supplied as uploaded images. Preserve their existing labels and markings and use the normal image placement/fit controls, with contain as the map default. A drawing editor or map-provider integration is not a release requirement for this implementation. Preserve the existing legacy estimate annotation features and data.
