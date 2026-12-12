# Rise Up Roofing & Construction — Surgical Multi-Agent Orchestrated Execution Plan

**Master Spec:** [seo-analytics-antispam-expansion-spec.md](file:///a:/Riseup%20Roofing%20Main%20Dir/plans/seo-analytics-antispam-expansion-spec.md)  
**Target Property:** `https://riseuprac.com/` (`CSLB #1096492` — Dual C-39 + Class B, Owens Corning Preferred `#247226`)  
**Status:** Ready-to-Execute Plan (zero changes to `website/`, `backend/`, or `crm/` in this step)  
**North Star Rule:** **Up-only progression** — zero metric regressions on `scripts/quality_ratchet.py`, zero cannibalization of existing Page-1 rankings, zero autofill false positives, and 10/10 gate pass per page before moving to the next page.

---

## 0. Pre-Flight Audit Catches & Up-Only Non-Regression Charter

Before delegating a single edit to subagents, pre-flight inspection across `website/lib/data/{services,serviceAreas,guides}.ts`, `search_console_reports/02-dec-2026/{Pages,Queries}.csv`, `quality-baseline.json`, and `scripts/quality_ratchet.py` uncovered **two critical catches** that protect rankings and build health from day zero:

### Catch 1 — Duplicate Slug & Page-1 Cannibalization Prevention (`81 -> 96` Canonical URLs)

Checking existing slugs in `website/lib/data/` against live Search Console performance prevented creating duplicate slugs or competing with Page-1 winners:

1. **6 Cities Already Exist (`website/lib/data/serviceAreas.ts`, 32 existing cities):** `la-jolla` (`523` impr, pos `10.59`, `0` clicks), `del-mar` (`1,046` impr, pos `20.56`, `0` clicks), `solana-beach` (`1,044` impr, pos `15.82`, `0` clicks), `santee` (`684` impr, pos `10.94`, `0` clicks), `el-cajon` (`154` impr, pos `25.15`, `0` clicks), and `chula-vista` (`64` impr, pos `21.00`, `0` clicks) are already live URLs. They move into **WP-5 (Existing-City CTR & 5-FAQ Enrichment)** alongside `carlsbad` (`3,351` impr, `0` clicks, pos `13.68`), `san-marcos` (`2,277` impr, `0` clicks, pos `17.83`), `encinitas` (`2,268` impr, `0` clicks, pos `13.83`), and `poway` (`1,453` impr, `0` clicks, pos `9.92`). **Phase 4B** now ships **6 net-new sub-markets** backed by `Queries.csv` demand: `leucadia` (`226` impr), `mira-mesa` (`192` impr), `carmel-valley` (`93` impr), `scripps-ranch` (`66` impr), `tierrasanta` (`30` impr), and `4s-ranch` (`20` impr).
2. **`/services/roof-coating` Already Exists (`4` clicks, `741` impr, pos `19.51`):** Instead of splitting Page-2 authority with a competing `silicone-roof-coating-restoration` URL, `/services/roof-coating` gets enriched in **WP-5**, freeing a net-new **Phase 4A** slot for high-demand `emergency-roof-leak-repair` (`leak` `6,005` impr + `emergency` `3,701` impr) and `flat-roof-repair-replacement` (`flat roof` `1,199` impr + `tpo` `101` impr).
3. **Protect Page-1 Guides (`/guides/tile-roof-relay-vs-replacement` pos `7.80` & `/guides/coastal-tile-roof-underlayment-lifespan` pos `9.22`):** Both remain untouched in slug/H1 intent while **Phase 4C** targets four distinct non-overlapping bottom-of-funnel topics (`roof-replacement-cost-san-diego`, `solar-detach-and-reset-roofing-san-diego`, `c39-vs-class-b-roofing-contractor-california`, `san-diego-home-insurance-roof-inspection-guide`).

### Catch 2 — Dirty Working-Tree Isolation & Two-Tier Monotonic Ratchet

Running `python scripts/quality_ratchet.py --skip-routes` against the current repo surfaced pre-existing uncommitted proposal-studio work above `quality-baseline.json`:

| Metric | `quality-baseline.json` | Observed Current Tree | Surgical Enforcement Rule (`WP-0` Guard) |
| :--- | :---: | :---: | :--- |
| `be.authz_xfails` | `0` | `0` (`=`) | Must stay `0` |
| `be.except_exception` | `180` | `191` (`REGRESSED`) | **Stage ratchet ceiling <= `191`**, `0` added in our diff |
| `be.files_over_400` | `20` | `25` (`REGRESSED`) | **Stage ratchet ceiling <= `25`**, every touched/new BE file `<= 400` lines |
| `be.sql_in_api` | `1155` | `1225` (`REGRESSED`) | **Stage ratchet ceiling <= `1225`**, `0` `text()`/`.execute()` in any touched API file |
| `be.routes_without_response_model` | `210` | unmeasured (`--skip-routes`) | **Baseline ceiling measured in WP-0**; `0` untyped routes added |
| `fe.any_count` | `152` | `151` (`improved`) | **Stage ratchet ceiling <= `151`**, `0` `any` in our diff |
| `fe.axe_serious_critical` | `54` | `54` (`=`) | Must stay `<= 54` |
| `fe.files_over_300` | `65` | `69` (`REGRESSED`) | **Stage ratchet ceiling <= `69`**, every new CRM file `<= 250` lines, `MarketingPage.tsx` strictly `<= 472` lines (net-negative delta required) |
| `fe.hex_colors` | `772` | `797` (`REGRESSED`) | **Stage ratchet ceiling <= `797`**, `0` `#hex` literals in our diff |
| `fe.raw_fetch` | `0` | `0` (`=`) | Must stay `0` (use existing CRM API client only in `crm/src/`) |

Because we must **not touch** pre-existing uncommitted work, `WP-0` hashes all pre-existing dirty paths into `<artifact_dir>/scratch/dirty_baseline_hashes.json` and records exact starting counts in `<artifact_dir>/scratch/stage_ratchet_state.json`. Every gate lowers the stage ceiling when a metric improves and **fails immediately** if any metric rises by even `1`.

```mermaid
flowchart TD
  WP0["WP-0: Freeze Baseline + Build 3 Gate Engines"] --> WP1["WP-1: Phase 1 Anti-Spam Replacement + Prod Rescue Query"]
  WP1 --> WP2["WP-2: Phase 2 Backend UTM Pipeline + Alembic 0016"]
  WP2 --> WP3["WP-3: Phase 2 Frontend tracker.js + CRM Funnel Card"]
  WP3 --> WP4["WP-4: Phase 3A Tech Hygiene on 81 URLs"]
  WP4 --> WP5["WP-5: Phase 3B Existing CTR, Fee Sync & Enrichments"]
  WP5 --> WP6["WP-6: Pre-Expansion Staging + Browser E2E Gate"]
  WP6 --> WP7["WP-7: Phase 4 Serialized 15-Page Pipeline"]
  WP7 --> WP8["WP-8: 96-Page Audit, Ordered Deploy & GSC Ratchet"]
```

---

## 1. Subagent Roster (`define_subagent`) & `run_workflow` Topology

### 1.1 Specialist Subagent Definitions

Define 4 purpose-built subagents once at execution start via `define_subagent`, paired with built-in `research` (read-only) and `browser` (`Model: "flash"`):

| Subagent Name | Permissions & Tool Guardrails | Owned Modules / Allowlist | Standing Role & Mandatory Self-Checks |
| :--- | :--- | :--- | :--- |
| **`backend-surgeon`** | `EnableWriteTools: true`, `EnableSubagentTools: false`, `EnableMCPTools: false` | Only WP-assigned paths under `backend/**` | FastAPI + SQLAlchemy + Alembic engineer (`0016` on `down_revision = "0015"`). Keeps every touched module `<= 400` lines, puts zero SQL in `backend/app/api/*`, adds explicit Pydantic `response_model` on every route, writes/runs targeted `pytest`, removes unused code cleanly. |
| **`frontend-surgeon`** | `EnableWriteTools: true`, `EnableSubagentTools: false`, `EnableMCPTools: false` | Only WP-assigned paths under `website/app/layout.tsx`, `website/components/**`, `website/lib/ballpark.ts`, `website/lib/formTelemetry.ts`, `website/public/tracker.js`, `crm/src/**` | Next.js 16 + React 19 + CRM TypeScript engineer. Zero `any`, zero raw `fetch(` in `crm/`, zero inline `#hex` classes, keeps `MarketingAttributionFunnelCard.tsx <= 250` lines and shrinks `MarketingPage.tsx`, runs `npm --prefix website test`, `npm --prefix crm run typecheck`, and Vitest. |
| **`seo-copy-engineer`** | `EnableWriteTools: true`, `EnableSubagentTools: false`, `EnableMCPTools: false` | `website/lib/data/{services,serviceAreas,guides,projects}.ts`, `website/app/(marketing)/services/[slug]/page.tsx`, `website/app/sitemap.ts`, `website/public/llms.txt`, `website/lib/seo/metadata.ts` | Senior San Diego C-39 + Class B (`CSLB #1096492`) estimator & field superintendent. Strictly enforces `website/PRODUCT.md` (no Orange County, no fake clients/reviews, Owens Corning `#247226`, `CRC R908`, `Title 24`), zero banned AI phrases, `<= 65` char titles / `120–160` char descriptions, and exact empirical `<main>` word + Text/HTML budgets. |
| **`ponytail-gate-reviewer`** | `EnableWriteTools: true` strictly for `run_command` read/test/ratchet verification; system prompt forbids `write_file`/`edit_file`/mutating git | Read-only auditor across diff & built artifacts | Runs the `ponytail-review` checklist (`Bug`, `Risk`, `Scale`, `Missing test`, `Speed`, `Lean`), inspects callers, verifies `stage_ratchet_guard.py` and `verify_seo_page_gates.py`, and finishes with strict JSON `{ "verdict": "SHIP" \| "FIX_REQUIRED", "must_fix": [], "should_fix": [], "lean_lines_removable": N, "ratchet_passed": bool, "seo_gate_passed": bool }`. |
| **Built-in `research` & `browser`** | `research`: read-only sandbox; `browser`: `Model: "flash"` | Discovery audits & live localhost UI/form/DOM checks | `research` runs parallel pre-edit codebase audits (`WP-1`, `WP-4`). `browser` runs UI/Turnstile/UTM/a11y verification in `WP-1`, `WP-6`, and `WP-8` (claims verified only against `BROWSER_HOST_FACTS`). |

### 1.2 Concurrency & Conflict Rules (`pipeline()` vs `parallel()`)

- **Writers ALWAYS run serially (`pipeline()` in `workspace="inherit"`):** Because the repository already holds uncommitted changes, running multiple write-enabled agents in parallel branches or the shared working tree creates merge friction and dirty-hash ambiguity. Every file-modifying work package executes strictly sequentially with an explicit file-touch allowlist verified afterward by `git diff --name-only`.
- **Readers & Multi-Angle Reviewers ALWAYS run concurrently (`parallel()`):** Pre-edit audits (e.g., scanning all `Footer`/`metadata` links, all `13` skipped headings, all homepage `alt=""` candidates, and all `projects.ts` remote URLs in `WP-4`) and post-WP review angles (**Security & Scale Review** + **Ponytail Lean Review** + **SEO Parity & Schema Review**) fan out via `parallel()` before merging verdicts cleanly in the coordinator.
- **Max 2 Automated Fix Loops per Gate:** If `ponytail-gate-reviewer` returns `"FIX_REQUIRED"` or a ratchet script exits non-zero, the owning surgeon gets **one** targeted fix pass (`Retry #1`) followed by re-verification. If a gate fails twice on the same issue, halt execution immediately and escalate to planning/user (`enter_plan_mode` / blocker report) rather than guessing.

---

## 2. The Three Automated Ratchet & Gate Engines (Built First in `WP-0`)

All three scripts must exist and pass self-checks in `WP-0` before touching any product file.

| Gate Script | Primary Purpose | Inputs & Baseline Artifact | Hard Fail Conditions (Non-Zero Exit) |
| :--- | :--- | :--- | :--- |
| **`scripts/stage_ratchet_guard.py`** | Enforces **"up-only" code quality** atop pre-existing dirty tree + protects unrelated uncommitted files | Calls `scripts/quality_ratchet.py` logic; compares against `<artifact_dir>/scratch/stage_ratchet_state.json` & `<artifact_dir>/scratch/dirty_baseline_hashes.json`; `--stage <wp_id>` + `--allowlist <paths...>` | (1) Any tracked ratchet metric exceeds stage ceiling; (2) any untouched pre-existing dirty file changed SHA-256; (3) any modified/new file outside `--allowlist`; (4) any newly edited/created BE file `> 400` lines or FE file `> 300` lines (except `MarketingPage.tsx` which fails if line count increases); (5) any new `any`, raw `fetch(`, inline `#hex`, API-layer SQL, or bare `except Exception` inside touched diff. Automatically lowers stage ceilings when metrics improve. |
| **`scripts/verify_seo_page_gates.py`** | Enforces **100% first-try indexability + empirical Text/HTML parity** on compiled Next.js static HTML | Parses `website/.next/server/app/.../<slug>.html` against `<artifact_dir>/scratch/html_parity_baseline.json` using `--type service\|service-area\|guide --slug <slug>` (or `--all-built`) | Fails on ANY of the 10 checks: (1) missing/blocking `robots` meta or duplicate/out-of-range `<title>` (`<=65` chars) / `<meta name="description">` (`120–160` chars); (2) missing/mismatched self-canonical `https://riseuprac.com/...`; (3) URL missing from `sitemap.xml` / `website/public/llms.txt` or disallowed by `robots.txt`; (4) `h1` count != `1` or any skipped heading level (`h2 -> h4`); (5) `<main>` words or Full/`<main>` Text-to-HTML ratio outside template band (`Services`: `1,388–2,076`w / `14.03%–15.73%` ± `[-0.30pp, +0.50pp]`; `Service-Area`: `1,214–1,636`w / `14.16%–16.47%` ± band; `Guides`: `878–1,485`w / `28.81%–34.08%` ± band); (6) invalid JSON-LD or `undefined`/`null`/dead Chamber URL; (7) missing `<img>` `alt`, missing local `/img/...` asset on disk, or external stock URL; (8) banned AI cliché match or `< 2` local San Diego/CSLB/code anchors; (9) Service-Area `<main>` Jaccard token uniqueness `< 45%` vs siblings; (10) `< 2` valid internal links or any broken internal route. |
| **`scripts/inspect_live_gsc_urls.py`** + **`scripts/gsc_performance_ratchet.py`** | Verifies **production indexability & weekly ranking progression** after deploy | OAuth creds (`officialprojekts@gmail.com`) -> Search Console URL Inspection API `https://searchconsole.googleapis.com/v1/urlInspection/index:inspect` + `search_console_reports/02-dec-2026/Queries.csv` | URL Inspection fails if `robotsTxtState != "ALLOWED"`, `indexingState != "INDEXING_ALLOWED"`, `googleCanonical != userCanonical`, `pageFetchState != "SUCCESSFUL"`, or rich-result error occurs. Performance ratchet fails if existing top-20 core queries suffer unexpected cluster drops at `D+7`/`D+14`/`D+30`. |

---

## 3. Surgical Work-Package Playbook (`WP-0` through `WP-8`)

### `WP-0` — Baseline Freeze & Gate Harness Construction
- **Orchestration:** Direct coordinator / `backend-surgeon` (for `scripts/*.py` only; `<= 250` lines each).
- **Allowlist:** `scripts/stage_ratchet_guard.py`, `scripts/verify_seo_page_gates.py`, `scripts/inspect_live_gsc_urls.py`, `<artifact_dir>/scratch/{dirty_baseline_hashes.json,stage_ratchet_state.json,html_parity_baseline.json}`.
- **Surgical Actions:**
  1. Snapshot SHA-256 hashes of every pre-existing modified/untracked file under `website/`, `backend/`, and `crm/`.
  2. Run `python scripts/quality_ratchet.py` (with full route check — verify whether local Python env has FastAPI/backend deps or run inside backend venv/container) to lock `stage_ratchet_state.json`.
  3. Capture built-HTML parity baselines from existing `website/.next/server/app/{services,service-area,guides,projects}` into `html_parity_baseline.json`.
  4. Build & unit-test `stage_ratchet_guard.py` and `verify_seo_page_gates.py` against existing known-good pages (e.g., `/services/tile-roofing`, `/service-area/oceanside`, `/guides/tile-roof-relay-vs-replacement`) and known-bad fixtures (confirming `h2 -> h4` skip catches `/services/tile-roofing` right now before `WP-4` fixes it!).
- **Exit Gate:** `stage_ratchet_guard.py --verify-init` exits `0`; `verify_seo_page_gates.py` passes control guides/cities and accurately flags known pre-`WP-4` skipped-heading & Chamber-404 defects.
- **Rollback:** Delete the 3 new `scripts/*.py` and `<artifact_dir>/scratch/*` files (zero product impact).

---

### `WP-1` — Phase 1: Autofill Lead Rescue + Modern Server-Verified Anti-Spam
- **Human Checkpoint (`WP-1.0`):** Before deploying any Phase 1 change to production, execute the read-only `spam_attempts` 90-day audit query (Spec Section 1.2) against production PostgreSQL to rescue any legitimate San Diego leads caught by `business_fax`, `company_website`, or `contact_secondary_email`.
- **Orchestration Pipeline:** Parallel read audit (`research`: grep all callers of `check_honeypots`, `check_speed_trap`, `business_fax`, `company_website`, `contact_secondary_email`, `turnstileToken`) → `backend-surgeon` (`WP-1A`) → `frontend-surgeon` (`WP-1B`) → `parallel()` review (`ponytail-gate-reviewer` Security + Lean) → `browser` smoke check (`Model: "flash"`) on local staging forms.
- **Strict File Allowlist:**
  - Backend: `backend/app/services/form_token.py` (new, `<= 120L`), `backend/app/utils/spam.py`, `backend/app/services/antispam.py`, `backend/app/api/public/track.py` (or `estimate.py` router exposing `GET /api/public/form-token`), `backend/app/api/public/estimate.py`, `backend/app/api/public/contact.py`, `backend/app/core/config.py` (only if `FORM_TOKEN_SECRET` setting needed with safe fallback to `SECRET_KEY`), `backend/tests/test_antispam_regression.py`.
  - Frontend: `website/lib/formTelemetry.ts` (new, `<= 100L`), `website/lib/ballpark.ts`, `website/components/home/ClosingLeadForm.tsx`, `website/components/home/HeroBallparkBar.tsx`, `website/components/marketing/ContactForm.tsx`.
- **Surgical Changes:**
  1. Remove offscreen `business_fax`, `company_website`, and `contact_secondary_email` DOM inputs from all 3 forms and from `submitLead()` (`website/lib/ballpark.ts:178–237`), plus delete `check_honeypots()` (`backend/app/utils/spam.py:74–99`). Keep Pydantic schemas tolerant (`extra="ignore"`) so cached client bundles submitting legacy keys never `422`.
  2. Implement `form_token.py`: `GET /api/public/form-token` issues HMAC-SHA256 `{ nonce, issued_at_ms, form_id }` (`TTL = 3600s`, `MIN_HUMAN_ELAPSED_MS = 1800ms`); Redis `SETNX` single-use nonce consumption prevents replay; replaces easily forged client `formElapsedMs`.
  3. Fix fail-open Turnstile (`backend/app/services/antispam.py:102–132`): when `settings.CLOUDFLARE_TURNSTILE_SECRET_KEY` is configured, missing or invalid `turnstileToken` **fails closed** (`400`/`403` logged to `spam_attempts`), checking `remoteip`, `hostname`, and `action`.
  4. Wire `website/lib/formTelemetry.ts` (`event.isTrusted === true` pointer/key/focus counts) and Redis E.164 phone/IP velocity limits (`<= 3` / 10 min / IP, `<= 2` / 24h / normalized `+1XXXXXXXXXX`).
- **Automated Gate:**
  - `pytest backend/tests/test_antispam_regression.py -q` (asserts autofill-populated legacy keys PASS, missing Turnstile FAILS, tampered/fast/replayed `form_token` FAILS, `0` trusted telemetry + fast burst FAILS).
  - `npm --prefix website test`, `npm --prefix website run lint`, `python scripts/stage_ratchet_guard.py --stage WP-1`.
  - `browser` subagent verifies form mount fetches `form-token` cleanly and autofilled hidden inputs no longer exist in DOM.
- **Ponytail Review Focus:** Verify `check_honeypots` has zero orphaned callers, Redis outage handling in `form_token` fails safely without leaking stack traces, and zero unnecessary client boilerplate.
- **Rollback:** Revert WP-1 allowlist files (`git checkout -- <allowlist>`). Cached client JS remains compatible via Pydantic `extra="ignore"`.

---

### `WP-2` — Phase 2A: Backend UTM & Funnel Attribution (`attribution_service.py` + Alembic `0016`)
- **Orchestration Pipeline:** `backend-surgeon` (sequential write) → `parallel()` review (`ponytail-gate-reviewer` SQL/Schema + Scale/Index Review).
- **Strict File Allowlist:** `backend/alembic/versions/0016_lead_and_event_utm_attribution.py` (new, `down_revision = "0015"`), `backend/app/models/analytics.py`, `backend/app/models/client.py`, `backend/app/services/attribution_service.py` (new, `<= 280L`), `backend/app/api/public/track.py`, `backend/app/api/public/estimate.py`, `backend/app/api/public/contact.py`, `backend/app/api/admin/marketing.py`, `backend/tests/test_attribution_service.py` (new). *(Explicitly DO NOT modify bloated `marketing_analytics_service.py` `386L` or `marketing_reports_service.py` `433L`!)*
- **Surgical Changes:**
  1. Alembic `0016`: add nullable indexed columns to `analytics_events` (`utm_content`, `utm_term`, `click_id`, `landing_page`) and `leads` (`visitor_id`, `session_id`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `first_touch_source`, `first_touch_campaign`, `landing_page`, `attributed_channel`).
  2. Implement the 8-bucket deterministic channel classifier in `attribution_service.py` (`google_business_profile` prioritizing `utm_campaign ILIKE 'gbp%'`, `google_ads`, `google_organic`, `directories_trust`, `paid_social`, `organic_social`, `offline_qr_email`, `direct_referral`), plus 30-day `visitor_id`/`session_id` fallback lookup when client payload omits UTMs.
  3. Update `track.py`, `estimate.py`, and `contact.py` with explicit `max_length` truncation (`128`/`512`) so long external query strings never cause `500` errors.
  4. Add `GET /api/admin/marketing/attribution-funnel?days=30&touch=last` in `backend/app/api/admin/marketing.py` with explicit `response_model=AttributionFunnelResponse` and zero SQL inside the router.
- **Automated Gate:** `pytest backend/tests/test_attribution_service.py backend/tests/test_authz_matrix.py -q` + `python scripts/stage_ratchet_guard.py --stage WP-2` (confirming `be.files_over_400`, `be.sql_in_api`, and `be.routes_without_response_model` did NOT regress).
- **Rollback:** `alembic downgrade 0015` + revert WP-2 allowlist files.

---

### `WP-3` — Phase 2B: Frontend `tracker.js`, Lead Form Attribution & CRM Funnel Card
- **Orchestration Pipeline:** `frontend-surgeon` (`WP-3A` website tracking + `WP-3B` CRM component) → `ponytail-gate-reviewer` (Bundle size, `0 any`, `0 fetch(`, `0 #hex`, line-count delta).
- **Strict File Allowlist:** `website/app/layout.tsx`, `website/public/tracker.js`, `website/lib/ballpark.ts`, `website/components/marketing/ContactForm.tsx`, `website/lib/__tests__/homepage-logic.test.mts` (or new `attribution-tracker.test.mts`), `crm/src/types/marketingTypes.ts`, `crm/src/components/marketing/MarketingAttributionFunnelCard.tsx` (new, `<= 220L`), `crm/src/pages/MarketingPage.tsx`, `crm/src/components/marketing/MarketingAttributionFunnelCard.test.tsx` (new).
- **Surgical Changes:**
  1. Switch `tracker.js` `<Script>` in `website/app/layout.tsx` from `lazyOnload` to `afterInteractive`.
  2. Upgrade `website/public/tracker.js`: persist 30-day first-touch cookie `ru_ft` (`SameSite=Lax; Path=/; Max-Age=2592000`) + 30-min rolling last-touch `ru_lt`; capture `utm_content`, `utm_term`, click IDs (`gclid`/`gbraid`/`wbraid`/`fbclid`/`msclkid`), and `landing_page`; expose `window.__ruGetAttribution()` and post-`2xx` `window.__ruTrackConversion()`; emit GA4 `phone_click` on `tel:` clicks.
  3. Wire `attribution` into `submitLead()` and `ContactForm.tsx`, firing GA4 `generate_lead` strictly after `2xx` HTTP confirmation.
  4. Build `MarketingAttributionFunnelCard.tsx` (`<= 220` lines, semantic Tailwind tokens only, `First Touch` / `Last Touch` toggle) using existing CRM API client, and integrate into `MarketingPage.tsx` while removing/extracting at least `15` lines if inline section exceeds clean composition so `MarketingPage.tsx` moves **downward** in line count.
- **Automated Gate:** `npm --prefix website test`, `npm --prefix website run build`, `npm --prefix crm run typecheck`, `npm --prefix crm run test`, `python scripts/stage_ratchet_guard.py --stage WP-3`.
- **Rollback:** Revert WP-3 allowlist files (`GET /api/admin/marketing/attribution-funnel` safely ignored by old UI).

---

### `WP-4` — Phase 3A: Technical Hygiene on Existing 81 URLs
- **Orchestration Pipeline:** `parallel()` `research` discovery across 4 audit targets (broken Chamber links, `13` heading skips, `4` missing homepage `alt` attrs, `projects.ts` remote images) → `seo-copy-engineer` + `frontend-surgeon` (sequential write) → `ponytail-gate-reviewer` + `verify_seo_page_gates.py --all-built`.
- **Strict File Allowlist:** `website/components/layout/Footer.tsx`, `website/lib/seo/metadata.ts`, `website/app/(marketing)/services/[slug]/page.tsx`, `website/components/home/*` (only files missing `alt`), `website/lib/data/projects.ts`, `website/public/img/projects/*`, `website/next.config.ts`.
- **Surgical Changes:**
  1. Remove `404` `ESCONDIDO_CHAMBER_URL` (`https://business.escondidochamber.org/list/member/rise-up-roofing-and-construction-inc-9925`) from `Footer.tsx:90-91` and `metadata.ts:202` `sameAs`.
  2. Demote all `13` skipped `<h4>` elements under `<h2>` sections (including `services/[slug]/page.tsx:307,335,359,516`) to `<h3>` keeping exact visual Tailwind classes.
  3. Add descriptive `alt` text (or `alt="" aria-hidden="true"` if strictly decorative) to the `4` flagged images on `/`.
  4. Replace external Unsplash/Base44 URLs in `website/lib/data/projects.ts` with verified local `.webp` assets under `website/public/img/projects/`, and prune unused external `remotePatterns` in `next.config.ts`.
- **Automated Gate:** `npm --prefix website run build` + `python scripts/verify_seo_page_gates.py --all-built` confirms **0 skipped headings, 0 missing `alt` attributes, 0 `404` Chamber URLs, and 0 external stock URLs across all 81 existing built HTML pages**, plus `stage_ratchet_guard.py`.
- **Rollback:** Revert WP-4 allowlist files.

---

### `WP-5` — Phase 3B: Existing-Page CTR, Fee Consistency & City Enrichment
- **Orchestration Pipeline:** `seo-copy-engineer` (sequential batch editing existing copy only — **0 new slugs added yet**) → `parallel()` review (`ponytail-gate-reviewer` SEO Copy & Anti-Cannibalization Review + Schema JSON-LD Check).
- **Strict File Allowlist:** `website/lib/data/services.ts`, `website/lib/data/serviceAreas.ts`, `website/app/sitemap.ts` (`PRIMARY_CITY_SLUGS` set only).
- **Surgical Changes:**
  1. Standardize `roof-inspection` fee copy in `services.ts` (`\$650` comprehensive photo-documented C-39 + Class B inspection, **credited 100% toward roof replacement or structural repair** within 60 days — replacing inconsistent `"nominal escrow inspection fee"` phrasing).
  2. Sharply differentiate `commercial-roofing` (retail plazas, HOA multifamily, office/medical, TPO/PVC) vs `industrial-roofing` (tilt-up warehouses, manufacturing, high-bay decking/loading docks), and enrich `/services/roof-coating` (pos `19.51`) with Title 24 CRRC silicone restoration copy.
  3. Tune `seoTitle` (`<= 60` chars) & `seoDescription` (`135–155` chars) on high-impression, low-CTR Page-1/Page-2 assets without modifying URLs or primary `<h1>` entities, and upgrade the zero-click existing cities (`carlsbad`, `san-marcos`, `encinitas`, `poway`, `la-jolla`, `del-mar`, `solana-beach`, `santee`, `el-cajon`, `chula-vista`) from 3-FAQ stubs to `5` locally specific FAQs + micro-climate specs (`>= 45%` Jaccard uniqueness). Update `PRIMARY_CITY_SLUGS` in `sitemap.ts`.
  4. Add contextual body links inside `roof-inspection`, `tile-roofing`, and `roof-repair` pointing to Page-1 guides (`tile-roof-relay-vs-replacement`, `coastal-tile-roof-underlayment-lifespan`).
- **Automated Gate:** `npm --prefix website run build` + `python scripts/verify_seo_page_gates.py --all-built` (`81/81` PASS, including `>= 45%` cross-city uniqueness across all `32` existing cities and zero Page-1 title cannibalization) + `stage_ratchet_guard.py`.
- **Rollback:** Revert `services.ts`, `serviceAreas.ts`, `sitemap.ts`.

---

### `WP-6` — Pre-Expansion Staging & `browser` Subagent Sign-Off Gate
- **Orchestration:** Start local Next.js production server (`npm --prefix website run start` on `localhost:3000`, FastAPI if local stack active) as daemon/background → invoke `browser` subagent (`Model: "flash"`) → inspect `BROWSER_HOST_FACTS` & screenshot evidence.
- **Verification Checklist Before Any Net-New Page Is Created:**
  1. Visit `/`, `/services/roof-inspection`, `/services/roof-coating`, `/service-area/la-jolla`, and `/guides/tile-roof-relay-vs-replacement` with UTM query (`?utm_source=google&utm_medium=organic&utm_campaign=gbp_oceanside&utm_content=primary_website_btn`).
  2. Confirm zero console/hydration errors, zero horizontal mobile overflow (`390px` viewport), `ru_ft` cookie & `window.__ruGetAttribution()` populated, sticky CTA & Turnstile rendered properly, and zero legacy `business_fax`/`company_website` inputs in DOM.
- **Exit Gate:** `browser` checks pass (`BROWSER_HOST_FACTS` confirmed) + `81/81` pages green on `verify_seo_page_gates.py` + `stage_ratchet_guard.py` green. Stop background server cleanly after verification.

---

### `WP-7` — Phase 4: Serialized 15 Net-New Local Pages via `run_workflow` `pipeline()`
Every page (`P01` through `P15`) runs **strictly one at a time** in `pipeline()` using a saved script `<artifact_dir>/scratch/run_phase4_page_pipeline.py`. **Page `k+1` cannot begin until Page `k` passes 10/10 build parity gates AND `ponytail-gate-reviewer` returns `"SHIP"`.**

#### Ordered 15-Page Manifest (`81 -> 96` Canonical URLs)

| Seq | Type | Net-New Slug | File Targets | Empiric `<main>` Target (Words / Ratio) |
| :---: | :--- | :--- | :--- | :--- |
| `P01` | `service` | `tile-roof-underlayment-replacement` | `services.ts`, `[slug]/page.tsx` (`SERVICE_TO_BALLPARK`), `sitemap.ts`, `llms.txt`, `/img/services/*` | `1,400–2,050` words (`~1,767`), `14.0%–16.0%` |
| `P02` | `service` | `spanish-tile-roofing` | same (`+ services` schema & project crosslinks) | same Service band |
| `P03` | `service` | `emergency-roof-leak-repair` | same | same Service band |
| `P04` | `service` | `flat-roof-repair-replacement` | same | same Service band |
| `P05` | `service` | `gutter-downspout-installation` | same | same Service band |
| `P06` | `service-area` | `leucadia` | `serviceAreas.ts`, `sitemap.ts` (`PRIMARY_CITY_SLUGS`), `llms.txt` | `1,220–1,600` words (`~1,309`), `14.1%–16.6%`, `>=45%` unique |
| `P07` | `service-area` | `mira-mesa` | same | same Service-Area band |
| `P08` | `service-area` | `carmel-valley` | same | same Service-Area band |
| `P09` | `service-area` | `scripps-ranch` | same | same Service-Area band |
| `P10` | `service-area` | `tierrasanta` | same | same Service-Area band |
| `P11` | `service-area` | `4s-ranch` *(or swap `descanso`)* | same | same Service-Area band |
| `P12` | `guide` | `roof-replacement-cost-san-diego` | `guides.ts`, `sitemap.ts`, `llms.txt`, `/img/...` | `900–1,450` words (`~1,195`), `28.5%–34.5%` |
| `P13` | `guide` | `solar-detach-and-reset-roofing-san-diego` | same | same Guide band |
| `P14` | `guide` | `c39-vs-class-b-roofing-contractor-california` | same | same Guide band |
| `P15` | `guide` | `san-diego-home-insurance-roof-inspection-guide` | same | same Guide band |

#### Per-Page `run_workflow` Orchestration Script Blueprint (`<artifact_dir>/scratch/run_phase4_page_pipeline.py`)

```python
PAGES = [
    {"id": "P01", "type": "service", "slug": "tile-roof-underlayment-replacement", "brief": "..."},
    # ... P02..P15 in strict serial order
]

REVIEW_SCHEMA = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": ["SHIP", "FIX_REQUIRED"]},
        "seo_gate_passed": {"type": "boolean"},
        "ratchet_passed": {"type": "boolean"},
        "must_fix": {"type": "array", "items": {"type": "string"}},
        "should_fix": {"type": "array", "items": {"type": "string"}},
        "lean_lines_removable": {"type": "integer"},
    },
    "required": ["verdict", "seo_gate_passed", "ratchet_passed", "must_fix"],
}

reviewer = agent(
    "You are ponytail-gate-reviewer. Inspect git diff, run npm build, verify_seo_page_gates.py, and stage_ratchet_guard.py.",
    role="Gate Reviewer",
    type_name="ponytail-gate-reviewer",
)

async def run_single_page(p):
    phase(f"{p['id']}: {p['type']} / {p['slug']}")
    for attempt in (1, 2):
        fix_note = "" if attempt == 1 else f"Fix review findings: {rev['must_fix']}"
        await agent(
            f"Implement ONLY {p['id']} ({p['type']} `{p['slug']}`) per spec + parity bands. {p['brief']} {fix_note}",
            schema={"type": "string"},
            role=f"Author {p['id']}",
            type_name="seo-copy-engineer",
        )
        rev = await reviewer(
            f"Run build + `python scripts/verify_seo_page_gates.py --type {p['type']} --slug {p['slug']}` "
            f"+ `python scripts/stage_ratchet_guard.py --stage {p['id']}` and review copy quality & lean diff.",
            REVIEW_SCHEMA,
        )
        log(f"{p['id']} attempt={attempt} verdict={rev['verdict']} seo={rev['seo_gate_passed']}")
        if rev["verdict"] == "SHIP" and rev["seo_gate_passed"] and rev["ratchet_passed"]:
            return {"id": p["id"], "slug": p["slug"], "status": "SHIPPED", "attempt": attempt}
    raise RuntimeError(f"{p['id']} ({p['slug']}) failed gate twice: {rev['must_fix']}")

results = await pipeline(PAGES, run_single_page)
```

*(Note: After each batch of 5 pages—`P01–P05`, `P06–P11`, `P12–P15`—also run `verify_seo_page_gates.py --all-built` to guarantee cross-page `<title>`, `<meta name="description">`, and `>= 45%` uniqueness remain `100%` green across the full growing site.)*

---

### `WP-8` — Whole-Site `96/96` Audit, Ordered Deployment & Post-Deploy GSC Ratchet

1. **Pre-Deploy Final Gate (Full Suite):**
   - `npm --prefix website test && npm --prefix website run lint && npm --prefix website run build`
   - `python scripts/verify_seo_page_gates.py --all-built` → **`96/96` PASS**
   - `npm --prefix crm run typecheck && npm --prefix crm run test && npm --prefix crm run build`
   - `pytest backend/tests -q` (affected suites + `test_antispam_regression.py` + `test_attribution_service.py` + `test_authz_matrix.py`)
   - `python scripts/stage_ratchet_guard.py --final` (zero regressions; lower `quality-baseline.json` ONLY for improvements achieved cleanly across the repo)
2. **Strict Production Deploy Order (Zero Downtime / Zero `422`):**
   - **Step A:** Run `WP-1.0` `spam_attempts` rescue audit on prod PostgreSQL → apply Alembic `0016` migration (`alembic upgrade head`).
   - **Step B:** Deploy FastAPI backend (ships fail-closed Turnstile, `GET /api/public/form-token`, lenient Pydantic `extra="ignore"`, `POST /api/track` + `attribution_service.py`).
   - **Step C:** Deploy Next.js website + CRM to Vercel (wires `form-token`, `tracker.js` `ru_ft`/`ru_lt`, CRM Funnel Card, Phase 3 fixes, and the 15 new pages).
3. **Post-Deploy Verification & `browser` Prod Smoke:**
   - Run `HTTP 200` & `X-Robots-Tag` header checks on `https://riseuprac.com/sitemap.xml` and all `15` new URLs.
   - Execute `python scripts/inspect_live_gsc_urls.py` against all `15` new URLs + top `10` modified existing URLs (confirming `ALLOWED`, `INDEXING_ALLOWED`, `googleCanonical == userCanonical`, `SUCCESSFUL`), and request indexing for any `URL is unknown to Google` status.
   - Verify live CRM `MarketingPage` displays populated `google_business_profile` vs `google_organic` vs `directories_trust` rows via a test lead & test click verification.
4. **Weekly GSC Performance Ratchet & Auto-Rollback Trigger (`D+7`, `D+14`, `D+30`):**
   - Export fresh Search Console CSVs and run `python scripts/gsc_performance_ratchet.py --latest <new_Queries.csv>`.
   - **Rollback Trigger:** If any existing Page-1 asset (`/` `pos 7.65`, `/guides/tile-roof-relay-vs-replacement` `pos 7.80`, `/guides/coastal-tile-roof-underlayment-lifespan` `pos 9.22`, `/service-area/oceanside` `pos 11.60`) drops `> 4` positions for `7+` days after `WP-5`/`WP-7` deploys, immediately inspect canonical/title diffs via `git log -p website/` and restore prior `seoTitle`/`seoDescription` on the affected item.

---

## 4. Ready-to-Execute Confirmation Defaults

To start **`WP-0` → `WP-8`** immediately without extra back-and-forth, the plan locks these three sensible defaults (say **"Proceed"** to accept all three, or specify an override):

1. **GBP Classifier (`WP-2`):** Separate `utm_campaign ILIKE 'gbp%'` into its own `google_business_profile` CRM funnel channel (recommended).
2. **6th Sub-Market City (`WP-7` / `P11`):** Include `4s-ranch` (`92127`) as `P11` while keeping `descanso` (`343` GSC query impressions) ready to swap in or append as `P16`.
3. **Step 1.1 Prod SQL Rescue (`WP-1`):** Build and test `WP-0` + `WP-1` locally first, then **pause cleanly before deploying `WP-1` to production** until you run or grant read-only access for the `spam_attempts` autofill-rescue query.
