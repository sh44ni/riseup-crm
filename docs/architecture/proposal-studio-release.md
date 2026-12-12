# Estimates Studio — operation and release scope

The finalized implementation covers Estimates: manual/AI composition, photos and uploaded image maps, service/policy snapshots, history, review, preview/PDF, estimate sharing and customer acceptance. The user's November 30, 2026 correction excludes contract and invoice changes. Existing legacy estimates and annotation tools remain available.

## Configuration

| Setting | Purpose |
| --- | --- |
| `PROPOSAL_STUDIO_ENABLED` | Defaults to false. Enables new Studio creation after migrations and application deployment. Existing canonical records remain available during rollback. |
| `OPENAI_API_KEY` | Server secret only. Missing/unavailable AI leaves manual editing available. Never put this key into a Vite/Next public variable. |
| `OPENAI_PROPOSAL_MODEL` | Defaults to the verified integration model, `gpt-6.2-sol`. |
| `OPENAI_PROPOSAL_TIMEOUT_SECONDS` / `OPENAI_PROPOSAL_MAX_STEPS` | Defaults: 45 seconds per provider call and 16 tool steps; bounded total execution and retry behavior. |
| `PROPOSAL_STORAGE_BACKEND` | `local` or `s3`. |
| `PROPOSAL_PRIVATE_STORAGE_ROOT` | Defaults to `backend/private/proposals` when resolved from the backend. Mount a persistent private volume. Originals, derivatives and artifacts must survive restarts. |
| `PROPOSAL_PRIVATE_S3_BUCKET` | Dedicated private bucket when using S3; must differ from public media/document buckets. |
| `PUBLIC_WEBSITE_URL` | Customer review URL origin, default `https://riseuprac.com`. |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Existing server email configuration. Sender must be configured with the provider. No missing-key simulation is reported as sent. |
| `FASTAPI_BACKEND_URL` | Website API rewrite target for customer estimate pages. |

Company identity/credentials are approved explicitly. No sample license, financing eligibility, warranty duration, price or payment schedule is injected into a new estimate. Required catalog inputs are internal intake values; applicable customer-facing details belong in Work steps or Materials, as the editor explains. Company rate inclusion and global library approval are explicit actions.

## Apply and roll back

From the backend working directory, apply the reviewed Alembic migration chain through **0014** using the configured release database, before enabling new creation. This task tested migrations only in disposable local schemas; it did not apply them to a customer database. Deploy the backend, CRM and website together with a persistent private storage configuration. Enable `PROPOSAL_STUDIO_ENABLED` only after those prerequisites are present.

To roll back new creation, set `PROPOSAL_STUDIO_ENABLED=false` and restart the backend. Keep canonical read/edit/export routes and private storage available for records already created. Preserve revisions, issued artifacts, publication links, delivery receipts and acceptances. Downgrade guards deliberately refuse to destroy issued business records. The legacy estimate path remains available for existing formats and disabled-rollout creation.

Email retries reuse the original frozen recipient/message/PDF and provider idempotency key. The provider documents a 24-hour retention window ([Resend idempotency keys](https://resend.com/changelog/idempotency-keys)). Beyond the window, review provider delivery history before preparing another uncertain send. A successful API receipt confirms provider submission; it does not claim inbox delivery.

## Verification commands

- Backend: `backend/.venv/Scripts/python.exe -m pytest backend/tests/proposal_foundation -q`
- CRM: run `npx eslint src/components/estimates/proposal-studio --max-warnings 0`, `npx vitest run src/components/estimates src/shared/api/client.blob.test.ts` and `npm run build` from `crm`.
- Website: run `npx eslint components/proposals app/proposal/layout.tsx`, `npx tsc --noEmit` and `npm run build` from `website`.
- Browser: start CRM Vite on loopback port 5174, then set `PROPOSAL_BROWSER_QA=1` and run `backend/tests/proposal_foundation/test_estimate_browser.py`. It starts its own loopback API on 8018, disables real email and rolls back all database work.
- PDF: `backend/.venv/Scripts/python.exe scripts/review_proposal_composition.py --final --output qa/proposal-studio/phase-09`

Live S3, real email delivery and a deployed multi-worker load test are deployment-environment checks, not claimed results of this local implementation. Actual synthetic OpenAI intake/edit/vision verification is recorded in the Phase 06 report. No commit, deployment, customer migration or real email was performed by this task.
