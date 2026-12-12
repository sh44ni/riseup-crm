-- Step 1.1 Pre-Deployment Audit (READ-ONLY)
-- Run against production PostgreSQL before deploying Phase 1 honeypot removal
-- to rescue legitimate leads previously blocked by autofill in legacy honeypot fields.
-- Schema source: backend/scripts/add_spam_attempts_table.sql

SELECT
    id,
    submitted_at,
    form_type,
    block_reason,
    block_detail,
    payload_snapshot ->> 'fullName' AS lead_name,
    payload_snapshot ->> 'name' AS alt_name,
    payload_snapshot ->> 'phone' AS lead_phone,
    payload_snapshot ->> 'email' AS lead_email,
    payload_snapshot ->> 'city' AS lead_city,
    payload_snapshot ->> 'serviceType' AS lead_service,
    payload_snapshot ->> 'business_fax' AS caught_fax,
    payload_snapshot ->> 'company_website' AS caught_website,
    payload_snapshot ->> 'contact_secondary_email' AS caught_secondary_email
FROM spam_attempts
WHERE submitted_at >= NOW() - INTERVAL '90 days'
  AND (
    block_reason = 'honeypot'
    OR block_detail ILIKE '%honeypot%'
    OR block_detail ILIKE '%business_fax%'
    OR block_detail ILIKE '%company_website%'
    OR block_detail ILIKE '%secondary_email%'
  )
ORDER BY submitted_at DESC;
