# Rise Up Roofing & Construction — Anti-Spam, UTM Analytics, On-Page SEO & Local Page Expansion Specification

**Target Property:** `https://riseuprac.com/`  
**Contractor Identity:** Rise Up Roofing and Construction Inc. (`CSLB #1096492` — Dual-Licensed C-39 Roofing + Class B General Building; Owens Corning Preferred Contractor `#247226`; `2182 S El Camino Real, Oceanside, CA 92054`; `(760) 622-1230`; `info@riseuprac.com`)  
**Status:** Specification Only (no application code modified in this step)  
**Baseline GSC Window:** `2026-09-05` to `2026-12-01` (88 days, exported to `search_console_reports/02-dec-2026/`)

---

## 0. Executive Summary & Architectural Flow

Across the 88-day Search Console baseline (`search_console_reports/02-dec-2026/`), `https://riseuprac.com/` recorded **`225` clicks**, **`109,287` impressions**, **`0.21%` CTR (`0.0020588`)**, and **`20.90` average position** across **`80` pages**, **`4,340` queries**, and **`5,481` query-page pairs**. Month-over-month trajectory shows rapid indexation growth (`2026-09` 26d: `55` clicks / `16,470` impressions / `0.33%` CTR / `25.65` pos → `2026-10` 31d: `82` clicks / `42,190` impressions / `0.19%` CTR / `18.65` pos → `2026-11` 30d: `87` clicks / `49,887` impressions / `0.17%` CTR / `21.18` pos; `2026-12` 1d: `1` click / `740` impressions / `0.14%` CTR / `24.49` pos). The ratchet check (`scripts/gsc_performance_ratchet.py`) against the `11-oct-2026` baseline shows `678` improved queries and `107` regressed queries.

The core challenge is **converting early impression momentum into qualified, accurately attributed San Diego County leads** without triggering ranking volatility on existing pages, without tripping browser autofill false positives in anti-spam filters, and without bloating thin or templated doorway pages.

```mermaid
flowchart LR
  subgraph Phase1["Phase 1: Anti-Spam Replacement"]
    P1A["Step 1.1: Audit spam_attempts"] --> P1B["Step 1.2: Remove Autofill Honeypots"]
    P1B --> P1C["Step 1.3: Server Token + Turnstile"]
  end
  subgraph Phase2["Phase 2: UTM & Funnel Attribution"]
    P2A["Step 2.1: Upgrade tracker.js & Forms"] --> P2B["Step 2.2: Persist UTMs in PostgreSQL"]
    P2B --> P2C["Step 2.3: attribution_service.py & CRM"]
  end
  subgraph Phase3["Phase 3: Existing Page Hardening"]
    P3A["Step 3.1: Fix 404, Headings & Alts"] --> P3B["Step 3.2: Localize Projects & Pricing"]
    P3B --> P3C["Step 3.3: De-Cannibalize & Enrich"]
  end
  subgraph Phase4["Phase 4: One-by-One New Pages (15)"]
    P4A["5 Net-New Services"] --> P4B["6 Net-New SD Sub-Markets"]
    P4B --> P4C["4 Net-New BOF Guides"]
  end

  Phase1 --> Phase2 --> Phase3 --> Phase4
```

### Non-Negotiable Execution Rules

1. **Zero Ranking Disruption on Existing URLs:** No existing canonical URL slugs, top-level `<h1>` intent, or URL structure in `website/app/sitemap.ts` (`81` URLs) may be altered during Phases 1–4.
2. **Respect Quality Ratchet Limits (`scripts/quality_ratchet.py`):**
   - Backend files MUST stay `<= 400` lines (`be.files_over_400`). Note that `backend/app/services/marketing_analytics_service.py` (`386` lines) and `backend/app/services/marketing_reports_service.py` (`433` lines) are already near/over the cap — **all new attribution queries and channel grouping belong in a new `backend/app/services/attribution_service.py` module**, never stuffed into existing services.
   - Zero raw SQL `text()`/`execute()` inside `backend/app/api/*` (`be.sql_in_api`). Every route defines an explicit Pydantic `response_model` (`be.routes_without_response_model`). Avoid bare `except Exception` (`be.except_exception`).
   - Frontend CRM files MUST stay `<= 300` lines (`fe.files_over_300`). Since `crm/src/pages/MarketingPage.tsx` (`472` lines) is already over the cap, build new UI in a dedicated component (`crm/src/components/marketing/MarketingAttributionFunnelCard.tsx`). Zero `any` (`fe.any_count`), zero raw `fetch(` (`fe.raw_fetch`), and zero inline hex colors (`fe.hex_colors`).
3. **Serialized One-by-One Page Rollout in Phase 4:** Every new page (Service, Service-Area, or Guide) MUST be authored, built (`npm --prefix website run build`), and passed against `scripts/verify_seo_page_gates.py` **individually before starting the next page**.
4. **No Fake Proof or Restricted Coverage (`website/PRODUCT.md`):** Never invent client names, fake addresses, synthetic reviews, or Orange County coverage claims. Strictly align with C-39 + Class B (`CSLB #1096492`), Owens Corning Preferred (`#247226`), `CRC R908`, and California `Title 24` Cool Roof standards across San Diego County only.

---

## 1. Phase 1 — Anti-Spam Modernization & Retiring Outdated Honeypots

### 1.1 Empirical Diagnosis of Current Failures

Reviewing the current 6-layer anti-spam stack across `website/` and `backend/` identifies three structural flaws causing lost legitimate leads and bot bypasses:

| Layer / Mechanism | Current Implementation & File Location | Concrete Defect Observed |
| :--- | :--- | :--- |
| **Client & Server Field Honeypots** | `ClosingLeadForm.tsx` (`L532–557`), `HeroBallparkBar.tsx` (`L585–606`), `ContactForm.tsx` (`L233–237`), validated in `backend/app/utils/spam.py` `check_honeypots(body)` (`L74–99`) | Renders offscreen inputs named `business_fax` / `businessFax`, `company_website` / `companyWebsite`, and `contact_secondary_email` / `secondary_email`. Modern password managers and browser autofill profiles aggressively populate `fax`, `website`, and `secondary_email` fields, silently discarding real homeowner/commercial leads, while headless bots routinely inspect CSS visibility or skip unknown fields. |
| **Client-Trusted Speed Trap** | `backend/app/utils/spam.py` `check_speed_trap` (`L111–142`) with `MIN_FORM_FILL_TIME_MS = 1000`, fed raw client `formStartedAt` / `formElapsedMs` from `website/lib/ballpark.ts` `submitLead()` (`L178–237`) | Any script can forge `formElapsedMs: 4200` and `formStartedAt` directly in a `POST /api/estimate` or `POST /api/contact` JSON payload. Client-side timestamps without an HMAC signature provide zero replay or timing resistance. |
| **Fail-Open Turnstile Verification** | `backend/app/services/antispam.py` (`L102–132`) | When `settings.CLOUDFLARE_TURNSTILE_SECRET_KEY` is configured, `if turnstile_token:` verifies the token — **`else: logger.warning(...)` and allows the request to proceed**. Bots simply omit `turnstileToken` from JSON requests to bypass Cloudflare Turnstile completely. |

### 1.2 Mandatory Pre-Deployment Step 1.1: Rescue Autofill False Positives

Before removing the `business_fax`, `company_website`, and `contact_secondary_email` honeypots, run a **read-only production audit** on `spam_attempts` to recover any legitimate leads blocked by browser autofill over the last 90 days.

```sql
-- Run read-only against production PostgreSQL prior to Step 1.2 deployment
SELECT
    id,
    created_at,
    endpoint,
    reason,
    payload ->> 'name' AS lead_name,
    payload ->> 'phone' AS lead_phone,
    payload ->> 'email' AS lead_email,
    payload ->> 'city' AS lead_city,
    payload ->> 'business_fax' AS caught_fax,
    payload ->> 'company_website' AS caught_website,
    payload ->> 'contact_secondary_email' AS caught_secondary_email
FROM spam_attempts
WHERE created_at >= NOW() - INTERVAL '90 days'
  AND (
    reason ILIKE '%honeypot%'
    OR reason ILIKE '%business_fax%'
    OR reason ILIKE '%company_website%'
    OR reason ILIKE '%secondary_email%'
  )
ORDER BY created_at DESC;
```

- Manually review rows containing valid San Diego area codes (`619`, `760`, `858`, `442`) and real project descriptions, and import recovered prospects into `leads` / CRM follow-up before deploying Phase 1 changes.

### 1.3 Complete Removal of Legacy Honeypots

1. **Frontend Form Components (Removal Targets):**
   - `website/components/home/ClosingLeadForm.tsx` (`L532–557`): Remove `business_fax` and `company_website` inputs and state bindings.
   - `website/components/home/HeroBallparkBar.tsx` (`L585–606`): Remove `business_fax` and `company_website` inputs and state bindings.
   - `website/components/marketing/ContactForm.tsx` (`L233–237`): Remove `business_fax`, `company_website`, and `contact_secondary_email` inputs and state bindings.
   - `website/lib/ballpark.ts` (`submitLead()`, `L178–237`): Remove `business_fax`, `company_website`, raw `formStartedAt`, and raw `formElapsedMs` from the outbound payload.
2. **Backend Cleanup (`backend/app/utils/spam.py`):**
   - Delete `check_honeypots()` (`L74–99`) and remove all references from `backend/app/services/antispam.py`, `backend/app/api/public/estimate.py`, and `backend/app/api/public/contact.py`.
   - Maintain a clean schema migration/Pydantic `extra="ignore"` behavior on incoming lead schemas so cached browser bundles submitting old keys do not throw `422 Unprocessable Entity` during rollout.

### 1.4 Replacement Architecture: Multi-Layer Server-Verified Anti-Spam

Replace the brittle honeypot + trust-the-client model with four orthogonal server-enforced layers:

| Layer | Design Specification | File Targets | Rejection / Scoring Behavior |
| :--- | :--- | :--- | :--- |
| **L1: Server-Signed Form Challenge Token (`form_token`)** | Add `GET /api/public/form-token` (short-lived, zero-PII, `Cache-Control: no-store`). Server issues an HMAC-SHA256 signed payload `{ nonce, issued_at_ms, form_id }` using `settings.FORM_TOKEN_SECRET` (`TTL = 3600s`, minimum age `MIN_HUMAN_ELAPSED_MS = 1800ms`). Nonce stored in Redis (`SETNX nonce 1 EX 3600`) to prevent replay attacks on submit. | New helper in `backend/app/services/form_token.py`; endpoint exposed in `backend/app/api/public/track.py` or dedicated public router; fetched on form mount in `ClosingLeadForm.tsx`, `HeroBallparkBar.tsx`, `ContactForm.tsx`. | Missing/invalid/expired signature → HTTP `400` (`invalid_form_token`). Elapsed `< 1800ms` → HTTP `400` (`submitted_too_fast`). Replayed `nonce` → HTTP `409`/`400` (`replay_detected`). Logged to `spam_attempts`. |
| **L2: Strict Fail-Closed Cloudflare Turnstile** | In `backend/app/services/antispam.py` (`L102–132`), when `settings.CLOUDFLARE_TURNSTILE_SECRET_KEY` is set, **missing `turnstileToken` MUST fail closed** instead of logging a warning and continuing. Verify `remoteip`, `hostname` (`riseuprac.com` / allowed preview hosts), and `action`. Allow bypass ONLY when `ENV == "development"` and secret key is explicitly unset, or via test dependency override in pytest. | `backend/app/services/antispam.py`, `backend/app/api/public/estimate.py`, `backend/app/api/public/contact.py`, `ClosingLeadForm.tsx`, `HeroBallparkBar.tsx`, `ContactForm.tsx`. | Omitted or rejected Turnstile token in production → hard block (`turnstile_missing` / `turnstile_failed`), logged to `spam_attempts`. |
| **L3: Trusted DOM Interaction Telemetry (`telemetry`)** | Replace honeypots with passive, privacy-safe interaction counters sent alongside `form_token`: `{ trustedPointerEvents: number, trustedKeyEvents: number, focusTransitions: number, pasteCount: number, viewportWidth: number }` measured solely from DOM events where `event.isTrusted === true`. | Lightweight hook/helper `website/lib/formTelemetry.ts` consumed by the 3 lead forms and validated in `backend/app/utils/spam.py` `score_interaction_telemetry()`. | Programmatic scripts filling values without `isTrusted` keystrokes/pointer events score high risk (`0` trusted key/focus events on non-empty text inputs triggers challenge/block when combined with velocity signals; note assistive autofill with real pointer click still emits `pointerdown`/`focus` transitions). |
| **L4: Redis Phone & IP Velocity Rate Limiter + Content Classifier** | Normalize US phones to 10-digit E.164 (`+1XXXXXXXXXX`) and apply Redis sliding-window caps (`<= 3` submissions / 10 min / IP, `<= 2` submissions / 24h / normalized phone) plus URL/crypto/SEO-pitch regex & disposable-domain rules already present in `spam.py`. | `backend/app/utils/spam.py`, `backend/app/services/antispam.py`. | Rate-limit exceeded → HTTP `429` (`rate_limited`) without creating duplicate `leads` rows or firing conversion pixels. |

### 1.5 Phase 1 Verification Gates

- Update and expand `backend/tests/test_antispam_regression.py` to assert:
  1. Legacy fields (`business_fax`, `company_website`, `contact_secondary_email`) populated with realistic autofill strings (`"(760) 555-0199"`, `"https://example-autofill.com"`, `"alt@gmail.com"`) **pass** when accompanied by valid `form_token` + mocked passing Turnstile + trusted telemetry.
  2. Omitting `turnstileToken` when `CLOUDFLARE_TURNSTILE_SECRET_KEY` is active is **rejected (fail-closed)**.
  3. Submitting a `form_token` younger than `1800ms`, expired, tampered, or replayed (`nonce` reused) is **rejected**.
  4. Submitting with `0` trusted focus/key/pointer interactions and fast velocity triggers spam rejection.
- Gate command: `pytest backend/tests/test_antispam_regression.py` and `python scripts/quality_ratchet.py`.

---

## 2. Phase 2 — End-to-End Analytics & UTM Attribution Architecture

Because UTM tagging (`gbp_oceanside`, `apple_maps`, `bing_places`, `yelp_profile`, `oc_preferred`, `chamber_directory`, `ig_bio`, `fb_profile`, `nd_profile`, `cpc`, `paid_social`, QR codes, `email_signature`) is live across external profiles on the user's side, the site, API, database, GA4, and CRM must capture and persist **both first-touch and last-touch** attribution without losing `utm_content`, `utm_term`, click IDs, or landing URLs across multi-page sessions.

```mermaid
flowchart TD
  EXT["External UTM Links (gbp_oceanside, apple_maps, cpc, qr...)"] --> LAND["Next.js Landing Page (tracker.js First + Last Touch)"]
  LAND -->|"sendBeacon /api/track"| TRACK["FastAPI POST /api/track (analytics_events)"]
  LAND -->|"GA4 G-82QZ88P6TK"| GA4["GA4 Property (generate_lead & phone_click)"]
  LAND -->|"Form Submit"| LEADAPI["FastAPI POST /api/estimate & /api/contact"]
  LEADAPI -->|"Persist Lead + Attribution"| DB["PostgreSQL (leads, clients, call_events, activity_log)"]
  DB -->|"Query"| ATTRSVC["attribution_service.py (Classifier & Funnel Rollup)"]
  ATTRSVC --> CRM["CRM MarketingPage (MarketingAttributionFunnelCard.tsx)"]
```

### 2.1 Audit Gaps in Current Pipeline

1. **`website/public/tracker.js` (`L1–285`):** Captures 5 `utm_*` parameters into `sessionStorage._utm_*`, but only forwards `utmSource`, `utmMedium`, and `utmCampaign` in `/api/track` beacons. It drops `utmContent`, `utmTerm`, `gclid`/`fbclid`/`msclkid`, and original `landingPage` / `firstTouchAt`, and relies on `sessionStorage` (lost if the user bookmarks or opens a new tab the next day) and loads via `strategy="lazyOnload"` in `website/app/layout.tsx`, which can miss fast bounces on mobile.
2. **`website/lib/ballpark.ts` (`submitLead()`, `L178–237`) & `ContactForm.tsx`:** Lead submission payloads do NOT attach UTM parameters, `sessionId`, `visitorId`, or `landingPage` to `POST /api/estimate` or `POST /api/contact`. Consequently, submitted leads cannot be deterministically stitched back to `utm_content` or `gbp_oceanside` campaigns when IP/UA heuristics drift.
3. **Database & CRM Services:** `backend/app/services/marketing_analytics_service.py` (`386` lines) and `marketing_reports_service.py` (`433` lines) lack a unified canonical channel classifier distinguishing Google Business Profile (`utm_campaign LIKE 'gbp%'`) from Organic Search and Paid Ads (`cpc`), and lack conversion funnel attribution (sessions → leads → estimates → won revenue) per tagged source.

### 2.2 Step 2.1 — Frontend Attribution Upgrade (`tracker.js`, `layout.tsx`, Lead Forms)

1. **`website/app/layout.tsx`:** Change `<Script src="/tracker.js" strategy="lazyOnload" />` to `strategy="afterInteractive"` so initial pageview beacons and UTM parameter capture run immediately after hydration rather than waiting for all below-the-fold images.
2. **`website/public/tracker.js` Upgrades:**
   - Capture first-touch into a 30-day first-party cookie (`ru_ft`, `SameSite=Lax; Path=/; Max-Age=2592000`) + `localStorage` fallback, and last-touch into `sessionStorage` + 30-minute rolling cookie (`ru_lt`).
   - Extract full attribution envelope: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, click IDs (`gclid`, `gbraid`, `wbraid`, `fbclid`, `msclkid`), `landing_page` (pathname + sanitized query), `referrer_host`, and `visitor_id` / `session_id`.
   - Expose `window.__ruGetAttribution()` returning `{ firstTouch, lastTouch, visitorId, sessionId }` for consumption by all lead forms and click-to-call tracking.
   - Fire GA4 `gtag('event', 'phone_click', { link_url, channel_source, utm_campaign, page_path })` alongside existing `/api/track` beacon on any `tel:` anchor click.
   - Expose `window.__ruTrackConversion(eventName, params)` fired **only after `2xx` HTTP response** from `/api/estimate` or `/api/contact` so GA4 `generate_lead` never double-counts rejected spam or failed validations.
3. **`website/lib/ballpark.ts`, `ClosingLeadForm.tsx`, `HeroBallparkBar.tsx`, `ContactForm.tsx`:**
   - Attach `attribution: window.__ruGetAttribution?.()` cleanly inside `submitLead()` and `ContactForm.tsx` submit handlers.

### 2.3 Step 2.2 — FastAPI & PostgreSQL Schema Extensions

Add an Alembic migration expanding attribution persistence across existing models (`backend/app/models/analytics.py`, `backend/app/models/client.py`):

| Table | Columns to Add (Nullable + Indexed) | Purpose |
| :--- | :--- | :--- |
| `analytics_events` | `utm_content VARCHAR(128)`, `utm_term VARCHAR(128)`, `click_id VARCHAR(128)`, `landing_page VARCHAR(512)` | Preserve creative/placement (`utm_content`), keyword (`utm_term`), ad click IDs, and entry URL on every session/pageview/phone click event. |
| `leads` | `visitor_id VARCHAR(64)`, `session_id VARCHAR(64)`, `utm_source VARCHAR(128)`, `utm_medium VARCHAR(128)`, `utm_campaign VARCHAR(128)`, `utm_content VARCHAR(128)`, `utm_term VARCHAR(128)`, `first_touch_source VARCHAR(128)`, `first_touch_campaign VARCHAR(128)`, `landing_page VARCHAR(512)`, `attributed_channel VARCHAR(64)` | Guarantee every lead stores both direct last-touch and 30-day first-touch UTMs + deterministic normalized channel bucket at write time. |

- **API Schemas & Routes:**
  - `backend/app/api/public/track.py` (`POST /api/track`): Accept and persist `utmContent`, `utmTerm`, `clickId`, `landingPage` with explicit `max_length` truncation (`128`/`512`) so malformed external query strings never trigger `500` DB errors.
  - `backend/app/api/public/estimate.py` & `contact.py`: Read `attribution` object from request body; fallback to lookup by `visitor_id`/`session_id` in `analytics_events` within 30 days if client payload missed UTMs; compute `attributed_channel` server-side before saving `leads`.

### 2.4 Step 2.3 — Canonical Channel Classifier & CRM Attribution UI

Implement deterministic channel grouping in a **brand-new file** `backend/app/services/attribution_service.py` (keeping `marketing_analytics_service.py` and `marketing_reports_service.py` untouched below bloat limits):

| Normalized Channel Key | Display Label | Deterministic Precedence Rules |
| :--- | :--- | :--- |
| `google_business_profile` | Google Business Profile | `utm_campaign ILIKE 'gbp%'` OR (`utm_source = 'google'` AND `utm_medium = 'organic'` AND `utm_campaign IN ('gbp_oceanside', 'gbp_san_diego', 'gbp_services', 'gbp_products')`) |
| `google_ads` | Google Ads (CPC) | `gclid`/`gbraid`/`wbraid` present OR (`utm_source IN ('google', 'adwords')` AND `utm_medium IN ('cpc', 'ppc', 'paid_search')`) |
| `google_organic` | Google Organic Search | `utm_source = 'google'` without paid/GBP flags OR `referrer_host LIKE '%google.%'` |
| `directories_trust` | Trust Directories & Maps | `utm_source IN ('apple_maps', 'bing_places', 'yelp', 'owens_corning', 'chamber')` OR `utm_campaign IN ('apple_maps', 'bing_places', 'yelp_profile', 'oc_preferred', 'chamber_directory')` |
| `paid_social` | Paid Social | `fbclid` present OR `utm_medium IN ('paid_social', 'cpc_social')` |
| `organic_social` | Organic Social | `utm_source IN ('instagram', 'facebook', 'nextdoor')` OR `utm_campaign IN ('ig_bio', 'fb_profile', 'nd_profile')` |
| `offline_qr_email` | QR / Print / Email Sig | `utm_medium IN ('qr', 'print', 'email_signature', 'truck_wrap', 'yard_sign')` OR `utm_campaign = 'email_signature'` |
| `direct_referral` | Direct / Other Referral | Fallback bucket for untagged traffic |

- **New Admin API Endpoint (`backend/app/api/admin/marketing.py`):**
  - `GET /api/admin/marketing/attribution-funnel?days=30&touch=last` with explicit Pydantic `AttributionFunnelResponse` (`response_model`), calling `attribution_service.py` to return per-channel `sessions`, `phoneClicks`, `leads`, `qualifiedLeads`, `wonJobs`, `wonRevenue`, and `conversionRate`.
- **New CRM Component (`crm/src/components/marketing/MarketingAttributionFunnelCard.tsx`, `<= 250` lines):**
  - Uses existing CRM API client (no raw `fetch(`), strict TypeScript interfaces in `crm/src/types/marketingTypes.ts` (zero `any`), Tailwind semantic tokens (zero inline `#hex`), and toggleable `First Touch` vs `Last Touch` attribution view rendered cleanly inside `MarketingPage.tsx`.

### 2.5 Phase 2 Verification Gates

- Unit & API tests covering all 8 channel classifier branches (specifically verifying `gbp_oceanside` maps to `google_business_profile` while untagged Google organic maps to `google_organic`), cookie persistence, and `/api/estimate` attribution fallback.
- `python scripts/quality_ratchet.py` passes with zero new violations (`fe.files_over_300`, `be.files_over_400`, `be.sql_in_api`, `be.routes_without_response_model`, `fe.any_count`, `fe.raw_fetch`, `fe.hex_colors`).

---

## 3. Phase 3 — Existing-Page Ranking & CTR Improvements (Zero Slug Disruption)

All fixes in Phase 3 protect the `81` existing canonical URLs in `website/app/sitemap.ts` while eliminating technical crawl friction, image bloat, CTR mismatches, and internal cannibalization.

### 3.1 Technical Hygiene & Broken Link Repairs

| Issue Identified | Exact File & Line Reference | Concrete Remediation |
| :--- | :--- | :--- |
| **Broken External `404` Link (`Escondido Chamber`)** | `website/components/layout/Footer.tsx` (`L90–91` `ESCONDIDO_CHAMBER_URL`) & `website/lib/seo/metadata.ts` (`L202` `sameAs` array) | Remove the `404` URL (`https://business.escondidochamber.org/list/member/rise-up-roofing-and-construction-inc-9925`) from both `Footer.tsx` and JSON-LD `sameAs` (or replace only after verifying an active live chamber directory URL with HTTP `200`). Re-verify zero outbound `4xx`/`5xx` links in Footer and JSON-LD. |
| **Heading Hierarchy Skips (`13` `h2 -> h4` Violations)** | `website/app/(marketing)/services/[slug]/page.tsx` (`L307`, `L335`, `L359`, `L516` `<h4>` elements under `<h2>` sections) + related marketing section components | Demote skipped `<h4>` elements to `<h3>` (preserving visual typography classes `text-...`) so every marketing page maintains strict `h1 -> h2 -> h3` semantic order without gaps. |
| **Missing `alt` Attributes on Homepage (`4` of `36` images)** | Homepage components rendered under `website/app/(marketing)/page.tsx` (audit flagged `images_missing_alt: 4`) | Inspect every `<img>` / `<Image>` rendered on `/` (`Hero.tsx`, `LocalProofSection.tsx`, accreditation/badge strips, gallery cards) and add descriptive `alt` text (or `alt=""` with `aria-hidden="true"` strictly for purely decorative SVG/divider icons). Verify `0` missing `alt` attributes across all built HTML routes. |
| **External Image Dependencies in Case Studies** | `website/lib/data/projects.ts` (Unsplash / Base44 external URLs) | Download/export verified Rise Up job photos or local optimized `.webp`/`.jpg` assets into `website/public/img/projects/<slug>-*.webp`, update `projects.ts` to local paths, and remove unused external stock URLs from `next.config.ts` `remotePatterns` once no component references them. |

### 3.2 Copy & Schema Consistency Fixes

- **Inspection Fee Consistency (`roof-inspection`):** Resolve the mismatch observed in `website/lib/data/services.ts` where `roof-inspection` alternates between `\$650` and `"nominal escrow inspection fee"`. Standardize copy across `services.ts` and inspection guide text: state the exact transparent fee (`\$650` comprehensive C-39 + Class B photo-documented roof inspection, **credited 100% toward roof replacement or structural repair** contracted within 60 days — verify current office rate before final copy lock).
- **GSC Page-2 CTR & Title/Meta Tuning:** Inspect the top Page-2 queries (`avg position 11–20`) in `search_console_reports/02-dec-2026/QueryPages.csv` and tune `seoTitle` (<= `60` chars, front-loaded primary keyword + `San Diego` / city + `(CSLB #1096492)` or trust hook) and `seoDescription` (`135–155` chars, clear CTA + warranty/licensing signal) without changing page `<h1>` primary entity keywords.

### 3.3 De-Cannibalization, Existing-City Enrichment & Internal Link Strengthening

1. **Commercial vs. Industrial Roofing Boundary + `/services/roof-coating` Enrichment:** In `website/lib/data/services.ts`, sharply separate `commercial-roofing` (`2` clicks / `12,083` impr / pos `31.19` — retail plazas, HOA multifamily, office buildings, medical clinics, TPO/PVC, Title 24 compliance) from `industrial-roofing` (`1` click / `10,214` impr / pos `31.56` — warehouses, tilt-up concrete distribution facilities, manufacturing plants, loading docks, high-bay structural decking & skylight safety). Enrich existing `/services/roof-coating` (`4` clicks / `741` impr / pos `19.51`) directly with Title 24 CRRC silicone/acrylic restoration copy instead of creating a competing coating slug.
2. **Existing Zero-Click City CTR & FAQ Enrichment (`website/app/(marketing)/service-area/[city]/page.tsx`):** Because `la-jolla` (`523` impr, pos `10.59`, `0` clicks), `del-mar` (`1,046` impr, pos `20.56`, `0` clicks), `solana-beach` (`1,044` impr, pos `15.82`, `0` clicks), `santee` (`684` impr, pos `10.94`, `0` clicks), `el-cajon` (`154` impr, pos `25.15`, `0` clicks), and `chula-vista` (`64` impr, pos `21.00`, `0` clicks) already exist alongside zero-click North County hubs (`carlsbad` `3,351` impr, `san-marcos` `2,277` impr, `encinitas` `2,268` impr, `poway` `1,453` impr pos `9.92`), upgrade those existing entries directly (expanding 3-FAQ stubs to 5 localized FAQs, adding salt-air/WUI/HOA failure specifics, tightening `seoTitle`/`seoDescription` for CTR, and adding priority sub-markets to `PRIMARY_CITY_SLUGS` in `website/app/sitemap.ts`).
3. **Protect Page-1 Guides & Add Contextual Interlinking:** Keep existing Page-1 guides `/guides/tile-roof-relay-vs-replacement` (pos `7.80`) and `/guides/coastal-tile-roof-underlayment-lifespan` (pos `9.22`) intact in URL/slug/intent, and add concise `2–3` contextual body links inside `roof-inspection`, `tile-roofing`, and `roof-repair` pointing to those ranking guides and new BOF guides (`roof-replacement-cost-san-diego`, `california-title-24-cool-roof-guide`, `c39-vs-class-b-roofing-contractor-california`).

---

## 4. Phase 4 — Serialized Rollout Plan for 15 Net-New Local Pages

Every net-new page in Phase 4 (`81` existing → `96` canonical sitemap URLs with zero slug collisions or Page-1 cannibalization) MUST strictly match the existing Next.js route structure, TypeScript data contract, visual layout, JSON-LD schema helpers (`website/lib/seo/metadata.ts`), and **empirical built-HTML parity baselines** (Section 5) — built and verified **one page at a time** before moving to the next page.

### 4.1 Human SEO Engineer Copywriting Standard (Anti-AI / Anti-Doorway Rules)

Every word on all 15 pages must read like an experienced Southern California roofing estimator and C-39 + Class B field superintendent wrote it:

- **Concrete Technical Grounding (Mandatory per Page):** Cite applicable code/standard facts from `website/PRODUCT.md` where relevant (`CSLB #1096492` dual C-39 + Class B licensing, Owens Corning Preferred `#247226`, California `CRC R908` reroofing rules, California `Title 24 Part 6` Cool Roof CRRC SRI requirements, Class A fire assembly ratings for Very High Fire Hazard Severity Zones / WUI, coastal stainless-steel fastener grades vs galvanized inland fasteners).
- **Local San Diego Specificity:** Name exact neighborhoods, arterials, soil/salt/sun exposure realities, and municipal inspection realities (e.g., City of San Diego DSD, Oceanside Development Services, Carlsbad Building Division, Poway/Rancho Bernardo HOA architectural committees) without inventing fake customer names or fake street jobs.
- **Explicit Banned AI/Template Clichés (Auto-Failed by Gate Script):** Reject any draft containing *"in today's fast-paced world"*, *"look no further"*, *"at the end of the day"*, *"your trusted partner"*, *"seamless experience"*, *"elevate your home"*, *"dive into"*, *"testament to"*, *"comprehensive suite"*, *"robust solution"*, *"game-changer"*, *"peace of mind"*.
- **Service-Area Uniqueness Rule:** Even though `service-area/[city]/page.tsx` shares a layout grid, the custom copy slots (`seoTitle`, `seoDescription`, `h1`, `intro`, `neighborhoods`, `faqs`, plus localized climate/housing stock copy) MUST contain **`>= 45%` unique domain tokens** relative to sibling cities — zero find-and-replace city swaps.

### 4.2 Phase 4A — 5 Net-New Service Pages (`website/lib/data/services.ts` → `/services/[slug]`)

Must populate every required field of `Service` (`website/types/service.ts:1–30`): `slug`, `name`, `shortDescription`, `heroImage` (verified local `/img/services/*.webp`), `icon`, `includes`, `processSteps`, `faqs`, `relatedProjectSlugs`, `highlightBadge`, `warranty`, `keyMaterials`, `accentColor`, `category`, `seoTitle`, `seoDescription`, `detailedOverview`, `investmentRange`, `typicalDuration`, `materialSpecs`; plus add `SERVICE_TO_BALLPARK` mapping in `website/app/(marketing)/services/[slug]/page.tsx` (`L18–35`), `website/app/sitemap.ts`, and `website/public/llms.txt`.

| # | Slug (`/services/...`) | Target Search Intent & Sub-Market Angle | Key Technical & San Diego Copy Anchors | Required Target Baseline |
| :--- | :--- | :--- | :--- | :--- |
| **1** | `tile-roof-underlayment-replacement` | Homeowners searching *"tile roof lift and reset San Diego"*, *"broken underlayment under clay tile"* (transactional complement paired reciprocally with `/guides/tile-roof-relay-vs-replacement`) | Distinguish intact clay/concrete S-tiles & flat tiles from `20–30`-year-old failed #30 organic felt (`lift-and-reset` with double-layer 40-mil SBS modified synthetic underlayment + new bird-stop/ridge mortar + Title 24 breathable radiant options; `CRC R908` batten & flashing replacement). | `<main>` words `1,400–2,050` (target `~1,767`); Full Text/HTML `5.4%–6.3%`; `<main>` Text/HTML `14.0%–16.0%`; `>= 4` FAQs; `>= 3` related projects. |
| **2** | `spanish-tile-roofing` | High-value estate owners searching *"Spanish clay tile roofer Carlsbad / Rancho Santa Fe / La Jolla"* (`clay` `26` impr) | Compare traditional two-piece Mission barrel clay, one-piece S-tile, and lightweight concrete tile blends; mortar-set hips & ridges, custom copper/painted sheet-metal pan valleys, Class A ember-blocking eave closures for inland WUI zones. | Same Service Gate (`1,400–2,050` `<main>` words, `5.4%–6.3%` full ratio, `14.0%–16.0%` `<main>` ratio). |
| **3** | `emergency-roof-leak-repair` | Urgent buyers searching *"emergency roof leak repair San Diego"*, *"24/7 roof tarping"* (`leak` `6,005` impr + `emergency` `3,701` impr; distinct from scheduled `roof-repair`) | Rapid moisture-meter/IR leak tracing, breathable storm tarping during atmospheric-river rains, valley/flashing/chimney saddle emergency stabilization, insurance photo documentation, and clean credit toward permanent repair. | Same Service Gate. |
| **4** | `flat-roof-repair-replacement` | Residential & commercial owners searching *"flat roof repair San Diego"*, *"TPO flat roof replacement"* (`flat roof` `1,199` impr + `tpo` `101` impr) | Ponding-water taper insulation, residential mid-century/beach low-slope & small commercial TPO/PVC/modified-bitumen assemblies (`<= 2:12` pitch), heat-welded seams, Title 24 CRRC membranes, and skylight/parapet counter-flashing. | Same Service Gate. |
| **5** | `gutter-downspout-installation` | Combined exterior buyers searching *"seamless rain gutters Oceanside / San Diego"*, *"fascia & gutter replacement roofer"* (`fascia` `55` impr + `gutter` `33` impr) | Why pairing C-39 drip-edge aprons with Class B fascia carpentry (`CSLB #1096492`) eliminates behind-the-gutter rot during winter storms; `5"` and `6"` seamless aluminum K-style / box profiles and heavy-gauge leaf guards. | Same Service Gate. |

### 4.3 Phase 4B — 6 Net-New San Diego Metro Sub-Market City Pages (`website/lib/data/serviceAreas.ts` → `/service-area/[city]`)

All `6` slugs below are verified absent from `website/lib/data/serviceAreas.ts` (`32` existing cities) and backed directly by live GSC queries in `search_console_reports/02-dec-2026/Queries.csv`. Must populate `ServiceArea` (`website/lib/data/serviceAreas.ts:1–12`: `slug`, `name`, `county`, `description`, `seoTitle`, `seoDescription`, `h1`, `intro`, `neighborhoods`, `faqs`) plus entries in `PRIMARY_CITY_SLUGS` (`website/app/sitemap.ts:13–24`) and `website/public/llms.txt`. *(Pending Confirmation Question #2: evaluate whether `descanso` with `343` GSC query impressions should be added as an optional 7th corridor page or swapped with `4s-ranch`.)*

| # | City Slug (`/service-area/...`) | GSC Evidence & Core Neighborhoods / ZIPs | Local Roofing Failure Mode & Dual-License Copy Angle | Required Target Baseline |
| :--- | :--- | :--- | :--- | :--- |
| **6** | `leucadia` | `226` GSC impr — Coastal Highway 101 corridor, Beacon's/Grandview bluffs, Vulcan Ave, Saxony Rd border (`92024`) | Severe Pacific marine salt spray corroding standard galvanized fasteners/valleys (`316` stainless + `16`-oz copper upgrades), coastal wind uplift on older cottages, and flat-roof modern beach remodels. | `<main>` words `1,220–1,600` (target `~1,309`); Full Text/HTML `5.3%–6.2%`; `<main>` Text/HTML `14.1%–16.6%`. |
| **7** | `mira-mesa` | `192` GSC impr — Lopez Ridge, Camino Ruiz corridor, Westview Pkwy, Sorrento Mesa border (`92126`) | `1970s–1990s` residential composition-shingle & concrete-tile tract homes needing full tear-off + Class B rafter-tail carpentry, paired with adjacent Sorrento Mesa / Carroll Canyon low-slope TPO commercial roofs. | Same Service-Area Gate. |
| **8** | `carmel-valley` | `93` GSC impr — Del Mar Highlands, Pacific Highlands Ranch, Torrey Hills, Ashley Falls (`92130`) | `1990s–2000s` master-planned concrete & clay S-tile estates reaching the `20–25` year felt underlayment failure window; strict HOA architectural submittals, dual-layer SBS synthetic tile relay, and Title 24 compliance. | Same Service-Area Gate. |
| **9** | `scripps-ranch` | `66` GSC impr — Scripps Lake, Miramar Reservoir corridor, Stonebridge, Cypress Valley (`92131`) | High-severity WUI wildfire corridor requiring Class A non-combustible roof assemblies, metal ember-blocking bird-stops, canyon wind-uplift nailing, and carrier insurance photo certification. | Same Service-Area Gate. |
| **10** | `tierrasanta` | `30` GSC impr — Mission Trails border, Villa Portofino, Clairemont Mesa East, Murphy Canyon (`92124`) | Canyon-rim Santa Ana winds + steep roof pitches bordered by open brush requiring Class A fire-rated architectural shingles, sealed ridge/soffit ember vents, and solar detach-and-reset coordination. | Same Service-Area Gate. |
| **11** | `4s-ranch` | `20` GSC impr — Alva Rd, Dove Canyon, Monterey Ridge, Del Norte High border (`92127`) | Master-planned concrete tile tracts (`2000s` builds) developing slipped tiles & valley felt wear beneath active NEM solar arrays; clean HOA packet prep + C-39/Class B single-contractor solar R&R. | Same Service-Area Gate. |

### 4.4 Phase 4C — 4 Net-New Bottom-of-Funnel Technical Guides (`website/lib/data/guides.ts` → `/guides/[slug]`)

Must follow the exact `guides/[slug]/page.tsx` layout (`hero header`, sticky TOC, related services, consultation box, `<main>` sections, FAQs) and register in `website/app/sitemap.ts` + `website/public/llms.txt` without overlapping Page-1 winners `/guides/tile-roof-relay-vs-replacement` (`pos 7.80`) or `/guides/coastal-tile-roof-underlayment-lifespan` (`pos 9.22`).

| # | Guide Slug (`/guides/...`) | High-Intent Commercial / BOF Question Answered | Detailed Content Blueprint | Required Target Baseline |
| :--- | :--- | :--- | :--- | :--- |
| **12** | `roof-replacement-cost-san-diego` | *"How much does a new roof cost in San Diego County in 2026/2027?"* (`cost` `669` impr + `estimate` `519` impr; distinct from general `home-remodeling-costs-san-diego`) | Square-foot ballpark ranges across Owens Corning architectural cool shingles, concrete/clay tile lift-and-reset vs full replacement, and flat TPO/modified-bitumen; City DSD / County PDS permit fees, plywood deck allowances, and financing options. | `<main>` words `900–1,450` (target `~1,195`); Full Text/HTML `5.8%–7.8%`; `<main>` Text/HTML `28.5%–34.5%`. |
| **13** | `solar-detach-and-reset-roofing-san-diego` | *"Who removes and reinstalls solar panels when I get a new roof?"* (`solar` `2,997` impr) | Coordinating roof replacement under active NEM 2.0 / NEM 3.0 arrays without voiding inverter/panel or roof warranties: racking stanchion flashing upgrades (QuickMount/IronRidge), single-contract C-39 + Class B accountability vs split finger-pointing. | Same Guide Gate. |
| **14** | `c39-vs-class-b-roofing-contractor-california` | *"Why does hiring a dual C-39 + Class B contractor matter during tear-off?"* | Concrete field breakdown of CSLB scope limits: why C-39-only roofers stall or charge change-order markups when tear-off uncovers rotted rafters, fascia, sub-fascia, parapet walls, or skylight framing (`CSLB #1096492` single-crew authority). | Same Guide Gate. |
| **15** | `san-diego-home-insurance-roof-inspection-guide` | *"Why is my California home insurer threatening non-renewal over my roof?"* | Practical guide to California FAIR Plan / carrier 4-point & drone roof inspections: what adjusters flag (granule loss, moss, slipped tiles, exposed felt, missing Class A documentation), how a C-39 photo-documented certifiable repair/replacement package satisfies underwriting. | Same Guide Gate. |

---

## 5. Empirical HTML/Text Parity Baselines & Automated Verification Gates

### 5.1 Measured Production Build Baselines (`website/.next/server/app`)

Every new page's compiled Next.js static HTML file MUST fall inside the measured production envelope of its template family **before the next page is authored**:

| Template Family (Sample Size) | Total HTML Bytes (Min–Max / Median) | Full-Page Text/HTML Ratio | `<main>` Text/HTML Ratio | Total Words (Min–Max / Median) | `<main>` Words (Min–Max / Median) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Services (`/services/[slug]`, `16` pages)** | `233,028–284,403` (med `265,047`) | `5.48%–6.10%` (med `5.85%`) | `14.03%–15.73%` (med `15.03%`) | `1,854–2,543` (med `2,232`) | `1,388–2,076` (med `1,767`) |
| **Service Area (`/service-area/[city]`, `32` pages)** | `206,453–229,379` (med `207,991`) | `5.36%–6.08%` (med `5.67%`) | `14.16%–16.47%` (med `15.37%`) | `1,680–2,101` (med `1,773`) | `1,214–1,636` (med `1,309`) |
| **Guides (`/guides/[slug]`, `9` pages)** | `148,809–169,665` (med `160,715`) | `5.88%–7.63%` (med `6.77%`) | `28.81%–34.08%` (med `31.33%`) | `1,350–1,955` (med `1,664`) | `878–1,485` (med `1,195`) |
| **Projects (`/projects/[slug]`, `11` pages)** | `150,251–156,449` (med `155,244`) | `4.19%–4.43%` (med `4.30%`) | `11.13%–12.26%` (med `11.67%`) | `928–1,017` (med `979`) | `456–547` (med `510`) |

### 5.2 Automated Per-Page Gate Script Contract (`scripts/verify_seo_page_gates.py`)

Before Phase 4 begins, build `scripts/verify_seo_page_gates.py` (modeled cleanly after `scripts/gsc_performance_ratchet.py`). For every `--type service|service-area|guide --slug <slug>` run immediately after `npm --prefix website run build`, the script parses `website/.next/server/app/.../<slug>.html` and enforces **100% PASS across all 10 checks (non-zero exit on any failure)**:

1. **Indexability Meta Check:** `<meta name="robots">` is absent or allows `index, follow` (never `noindex`/`nofollow`), and HTTP-equivalent `<title>` (`<= 65` chars, non-empty) + `<meta name="description">` (`120–160` chars) are unique across all pages.
2. **Self-Referencing Canonical Check:** `<link rel="canonical" href="https://riseuprac.com/<route>">` exactly matches the target route (trailing slash rule consistent with `next.config.ts`).
3. **Sitemap & `llms.txt` Registration:** Built `website/.next/server/app/sitemap.xml` (or source `sitemap.ts` output) and `website/public/llms.txt` contain the exact URL `https://riseuprac.com/<route>`, and `website/app/robots.ts` does not disallow it.
4. **Heading Hierarchy Check:** Exactly `1` `<h1>` tag; zero skipped heading levels (`h1 -> h2 -> h3`, no `h2 -> h4` skips anywhere in DOM).
5. **Text-to-HTML Ratio & Word-Count Parity Check:** Full-page Text/HTML ratio, `<main>` Text/HTML ratio, and `<main>` word count fall within `[family_min - 0.30pp, family_max + 0.50pp]` / word range of Section 5.1.
6. **JSON-LD Validity Check:** Every `<script type="application/ld+json">` parses cleanly as JSON, uses `@context: "https://schema.org"`, matches expected schema helper (`buildServiceJsonLd`, `buildTechArticleJsonLd`, `buildFAQJsonLd`), and contains zero `undefined`/`null` strings or dead Chamber URLs.
7. **Image Hygiene Check:** Zero `<img>` tags missing non-empty `alt` (unless explicitly decorative `aria-hidden="true"`), zero broken local `/img/...` asset paths in `website/public/`, and zero third-party stock URLs.
8. **Human Copy Quality Check:** Zero matches against banned AI-slop phrases list and at least `2` local San Diego/code entity anchors (`CSLB #1096492`, `Title 24`, `CRC`, neighborhood/city names, etc.).
9. **Unique Cross-Page Copy Check (Service-Area):** Jaccard/n-gram similarity of `<main>` prose against existing sibling cities confirms `>= 45%` unique wording beyond shared template chrome.
10. **Internal Link Integrity Check:** Page links cleanly to `>= 2` related services/guides/projects with valid target routes (`200` static files in build output) and contains zero broken internal hrefs.

### 5.3 Post-Deploy Production Indexability & GSC Ratchet Protocol

Once each batch deploys to Vercel (`https://riseuprac.com/`):

1. **Live Production HTTP Smoke Check:** Verify `HTTP 200` on `<url>`, `https://riseuprac.com/sitemap.xml`, and `X-Robots-Tag` headers (confirming zero accidental `noindex` from Vercel preview/header rules).
2. **Google Search Console URL Inspection API:** Immediately after deploy, call the GSC URL Inspection API (`https://searchconsole.googleapis.com/v1/urlInspection/index:inspect`) using the read/inspect credentials for each newly deployed URL to verify:
   - `robotsTxtState == "ALLOWED"`
   - `indexingState == "INDEXING_ALLOWED"`
   - `googleCanonical == userCanonical`
   - `pageFetchState == "SUCCESSFUL"`
   - Mobile usability & rich results (FAQ / Service / Article schema) pass without errors.
   *(Note: if URL is freshly published, submit sitemap ping / request indexing via Search Console UI for any URL returning `URL is unknown to Google` until crawled.)*
3. **Weekly GSC Performance Ratchet (`D+7`, `D+14`, `D+30`):** Export fresh Search Console CSV reports and execute `python scripts/gsc_performance_ratchet.py --latest <new_Queries.csv>` to confirm existing core queries do not regress (`regressed == 0` on existing top-20 pages) while new long-tail city and service impressions climb monotonically.

---

## 6. Execution Sequence Summary & Open Decisions

| Order | Phase | Owner / Primary Files | Exit Gate |
| :---: | :--- | :--- | :--- |
| **1** | Phase 1: Pre-deploy Audit & Anti-Spam Upgrade | Prod SQL `spam_attempts`; `spam.py`, `antispam.py`, `form_token.py`, 3 FE forms | Lead rescue run; `pytest test_antispam_regression.py` + `quality_ratchet.py` pass |
| **2** | Phase 2: UTM & Funnel Attribution | `layout.tsx`, `tracker.js`, `ballpark.ts`, Alembic migration, `attribution_service.py`, `MarketingAttributionFunnelCard.tsx` | Classifier unit tests + API schema validation + `quality_ratchet.py` pass |
| **3** | Phase 3: Existing-Page Hardening | `Footer.tsx`, `metadata.ts`, `services/[slug]/page.tsx`, `services.ts`, `projects.ts`, homepage alts | Zero `404` outlinks, zero heading skips, zero missing alts, GSC Page-2 titles updated |
| **4** | Phase 4: Build Gate Script + 15 Serialized Pages | `scripts/verify_seo_page_gates.py`, `services.ts`, `serviceAreas.ts`, `guides.ts`, `sitemap.ts`, `llms.txt` | Each of the 15 pages passes 10/10 build gates individually before next starts; live GSC URL inspection passes |

### Decisions Needed Before Starting Implementation

1. **GBP Channel Classification:** Confirm separating `utm_campaign LIKE 'gbp%'` into its own `google_business_profile` CRM funnel bucket (rather than rolling it into generic `google_organic`) — recommended in Section 2.4 so Google Maps ROI is tracked distinctly from organic web search.
2. **East County `descanso` Sub-Market:** Confirm whether to add `descanso` (`343` existing GSC query impressions in the baseline export) as an optional 7th net-new sub-market or swap it into Phase 4B (`leucadia`, `mira-mesa`, `carmel-valley`, `scripps-ranch`, `tierrasanta`, `4s-ranch`).
3. **Production PostgreSQL Access for Step 1.1:** Confirm when you are ready to run the read-only `spam_attempts` autofill-rescue query against production PostgreSQL prior to deploying `business_fax` / `company_website` removal.
