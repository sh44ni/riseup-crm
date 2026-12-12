# Silent AI lead intake — 2026-12-03

Production is deployed. Website commit `42880ca` was pushed to `marc-riseup/riseuproofing` main; both existing Vercel checks succeeded. CRM/backend remain on the VPS.

## Behavior

- All four website inquiry forms submit without Turnstile or interaction/timing tokens. Legacy CAPTCHA, honeypot, keyword and per-phone velocity decisions no longer reject these submissions. Basic contact/phone area and exchange validation and infrastructure request limits remain.
- A durable `lead_intakes` receipt is committed before the visitor sees the same neutral acknowledgement for either destination. Retry keys and recent payload matching prevent duplicate lead creation.
- Server-side `claude-haiku-5-5` classifies the inquiry and associated recorded Panther conversation. Clear service requests become Leads; unmistakable unsolicited pitches become retained Spam. Ambiguous or unavailable AI decisions remain Leads needing review.
- Lead persistence, conversation links, conversion tracking and the notification outbox are committed together. Notifications follow approved routing and use stable provider idempotency keys.
- CRM Web & Marketing → AI Screening & Spam shows the retained inquiry, destination, private reason, model and attribution. Restore to Leads retains the original spam record. Panther displays screening/spam outcomes privately while preserving neutral visitor receipts.
- Existing CRM glass panels, cards, selects, modal, badges, colors and branding were reused. Global CRM styles and existing static assets were preserved.

## Migration and deployment

Only additive migration `0018_ai_lead_intake` was applied directly through Alembic Operations in one transaction. Production has a legacy revision marker, which was deliberately preserved. Do not run the full historical migration chain to replay this release.

Backend image: `riseup-ai-intake:20261203`; previous image is tagged `riseup-ai-intake-predecessor:20261203`. Scoped source files were overlaid on the running production baseline, preserving unrelated work. Upload mounts, ports, existing runtime settings and other services were unchanged.

The Anthropic credential is server-only in `/opt/riseup-prod/private/lead-screening.env` (mode 0600, directory 0700), referenced by the backend service. `LEAD_INTAKE_NOTIFICATIONS_ENABLED=true` in production. No website credential or Vercel sign-in was needed for screening. Do not copy this file or credential into source or browser configuration.

CRM hashed assets were added, then index.html published last. All 289 previous static files were retained for existing browser tabs. Legacy Panther clients receive compatible outcomes unless they send `X-CRM-Screening-Version: 1`.

Release evidence is in `/opt/riseup-prod/releases/ai-intake-20261203-v1` and the ignored local `backend/private/ai-intake-20261203` directory. To roll back code, restore the preceding image and CRM index, retaining the additive tables and records; never restore an old database or run a downgrade.

## Verification

- 14 database integration tests passed: durable receipts, concurrent retry/phone deduplication, approved conversions, full spam retention, AI failure/review, stale lease fencing, permissions, idempotent restoration, notification claims and Panther visitor/private outcome compatibility.
- 30 website tests and the website/CRM production builds passed. Local website build used webpack because this checkout resolves dependencies from a parent directory; the normal Vercel build succeeded independently.
- Nine actual Haiku cases passed, including genuine repairs, short/Spanish inquiries, a marketer needing their own roof repaired, property links, unsolicited pitches, prompt injection and ambiguity.
- Actual browser flow passed for contact, lost-response retry, hero, closing and Panther inline forms, reload recovery, real Haiku Lead/Spam routing, scoped CRM detail and Restore to Leads. Desktop/mobile screenshots were inspected.
- Live website contact submitted the clearly marked vendor-pitch verification `76f8beca-4504-48b2-b383-c9af3a6abc04`. Haiku routed it to Spam in one attempt, preserving the full inquiry; no lead/client or notification was created. It remains visible as a verification record in Spam.
- Live CRM Web & Marketing and Analytics opened on the first click; Analytics reload retained its route. Live AI details and Restore control rendered correctly, with no browser page errors.
- Health and readiness returned 200. Every existing business record ID was preserved: 16 leads, 16 clients, 1 job, 8 estimates, 7 contracts, 0 invoices and 0 warranties. No historical submissions were reclassified and no existing business data was deleted.
- The short-lived production verification login was removed, including its session cache. Local preview servers were stopped.

## Panther composer repair — 2026-12-04

Website commit `d78c529` fixes a disabled composer after restoring an ended conversation and a close/reopen race during initial restoration. The composer remains typeable after a chat ends; sending starts a new recorded conversation and retains the previous recording. A visible Start new chat action is also available. Before a new turn, the session gateway checks for expiry; retries retain the original conversation and turn ID. Non-chat network requests have a bounded timeout. No backend deployment, migration or deletion was needed.

All 34 website tests and the production build passed. Seven browser scenarios passed: ended chat, expiry while open, fresh visitor, restoration error, closing/reopening during loading, explicit restart and lost-response retry. Live verification on the contact page confirmed a real reply, a new conversation ID, continued access to the old ended recording and history restoration after reload, with no lead created or browser errors. Both Vercel deployment checks succeeded. A separate homepage-only React hydration warning was observed before opening the widget; the composer flow on that page still completed. Contact and service pages did not show that warning. Local preview was stopped.
