# Website enquiries

The Contact and Admissions pages include an enquiry form. The school-visit and enquiry calls to action lead to the Contact page's enquiry section. Fields are name, email, optional phone, topic, class of interest, message and permission to respond. The form asks visitors not to provide medical details, passwords or confidential pupil records.

Submissions POST to /api/enquiries on the same website origin. The server validates the origin, content type, actual payload size and all fields, then calls a restricted Supabase RPC. A honeypot filters basic bots. Successful retries reuse the same random request ID and do not create duplicate records. Missing storage, upstream failures and timeouts produce an error and preserve the form rather than claim delivery.

The school Supabase project is bhruwbwvizegjqzrhxab, in organisation dwtakpxwjbjyvxivplan. Only the website enquiry migration was applied; the old school application's other migrations were not run. The migration is supabase/migrations/20261102003000_website_enquiries.sql.

Tables:

- public.website_enquiries stores the enquiry and workflow status (new, in_progress or resolved).
- public.website_enquiry_limits stores a keyed hash of the source IP and an hourly counter, never the raw IP. Entries older than seven days are pruned on submission.

Both tables enable RLS and revoke anon/authenticated grants. The submission RPC revokes public/anon/authenticated execution and grants it only to service_role. Anonymous visitors cannot read or write enquiries directly. The server rate limit allows at most five successful submissions per source-IP hash per hour; a daily per-email quota further limits repeated messages. The server-only project secret is used on the apikey header and never sent to visitors.

Vercel production secrets:

- TEAMVILLE_SUPABASE_URL
- TEAMVILLE_SUPABASE_SECRET_KEY
- TEAMVILLE_ENQUIRY_RATE_SECRET (random HMAC key, at least 32 characters)

No raw credentials are stored in this document or the deployment source. Secrets were passed from the authenticated Supabase CLI to Vercel through process memory/stdin and stored as Vercel secrets.

Until the school admin inbox is implemented, authorised school Supabase dashboard users can review website_enquiries in Table Editor. Automatic email notifications are not configured. Teacher portal accounts are a separate authenticated workflow and do not gain access to these records automatically.

Verification includes request validation, failure handling without false success, hashed IPs, retry deduplication, quotas and database access grants in a disposable PostgreSQL-compatible test database. Check the live form after deployment and remove only the deliberately created deployment-test record after verifying persistence.

Completed verification on 2 November 2026: all six request/database tests passed; production build and lint passed; desktop and mobile form checks passed. A real browser submission to the deployed endpoint returned HTTP 201 and showed the thank-you screen. The same request was retried successfully and only one row existed afterward. That test row was removed with an ID-and-test-email-scoped deletion. An anonymous read of the live table was denied.
