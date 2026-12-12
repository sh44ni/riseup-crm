# Panther recording production release — 3 December 2026

The website is deployed by the existing Git integration from
`marc-riseup/riseuproofing`, commit `199444e`. Both existing Vercel project checks
reported success. The CRM remains on Nginx at `crm.riseuprac.com`; its backend
remains on the existing production VPS and Docker network.

## Release and preservation

- Backend image: `riseup-panther-recording:20261203`.
- Code-only fallback image: `riseup-panther-recording-rollback:20261203`.
- The primary Compose file now specifies the deployed image. Environment,
  mounted uploads, port bindings and restart policy are preserved.
- Private server backup and release directory:
  `/opt/riseup-prod/backups/panther-recording-20261203T043000Z`.
- The custom-format database backup was verified with `pg_restore --list`.
  Nothing was restored, reset, truncated or downgraded.
- New CRM hashed assets were added before atomically publishing `index.html`.
  Previous hashed assets and all existing static files were retained for open
  browser tabs. The global CRM stylesheet was unchanged.

The actual database schema was inspected before applying only the additive
upgrade in `0017_panther_conversations.py`, transactionally. This created the
conversation, turn, attachment and event tables. The existing Alembic marker is
`0006`, despite later schema having previously been applied manually. That
legacy marker was preserved; no historical migration chain was replayed. The
backup directory contains `migration-applied.json` documenting this direct
application. Future migration maintenance must account for the actual schema
and this record before replaying migration 0017.

## Validation

The original full implementation passed 73 focused tests and isolated browser
flows for new lead capture, retry after a lost response, existing lead merging,
photo restoration, explicit chat ending and CRM lead navigation. The release
assembled from live CRM source passed its production build and 23 focused
inbox/authentication/navigation tests. Eight production-build navigation cases
passed, including failed hover preload and session recovery.

Production checks confirmed the existing website API and AI keys work, an
actual AI reply is durably recorded, completed retries return the same reply,
reload restores the transcript and private photo, anonymous photo reads fail,
and ending the chat produces “No lead captured.” The authenticated CRM rendered
the transcript and photo, and first-click Web & Marketing and Analytics worked.
Light, dark, tablet and mobile screenshots were inspected. Mobile verification
used the CRM's existing sidebar unpin control. No customer leads or outbound
customer messages were created during production verification.

The original record ID sets were preserved: 18 leads, 18 clients, 1 job,
8 estimates, 7 contracts and 0 invoices. Existing API secrets were reused and
were not included in Git or reports. The temporary verification session was
revoked after testing.

Recording begins with this release. Earlier Panther leads remain available,
but historical chat transcripts cannot be reconstructed from data that was
not previously recorded.

Task-local evidence and the source release manifest are in
`backend/private/panther-production-20261203` (ignored by Git).
