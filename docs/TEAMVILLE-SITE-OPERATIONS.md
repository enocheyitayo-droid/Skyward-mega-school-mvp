# Teamville health, search and visitor analytics

The local implementation is ready for account configuration. No external monitor, Google account or Vercel project has been created by these changes. No alert messages have been sent.

## Health

- `/teamville-portal/status` is restricted to the Teamville head/admin. Teachers are redirected to their workspace. It shows current check results, Lagos check time and configuration links. It does not invent historical uptime or visitor numbers.
- `/api/health` is uncached application liveness. GET returns status and time only; HEAD is supported.
- `/api/health/ready` checks portal database readiness and returns 200 when available or 503 when unavailable/unconfigured. It never returns database errors, secrets, personal data or record counts. The local check is a minimal `SELECT 1`, not a full login, write or backup test.
- Hosted Teamville storage has not been connected yet. Vercel readiness deliberately returns 503 until its adapter is implemented; Supabase keys alone do not make the SQLite portal hosted-ready.

After deployment, create external HTTP monitors for the website home page, `/api/health`, and the live portal's `/api/health/ready` using a service such as UptimeRobot. Use the actual deployed host for each URL if the portal is on a subdomain. Enable downtime and recovery notifications to an established email address independent of the school's temporary mail hosting. Add SSL/domain expiry checks where the selected service supports them. Uptime percentages, incident history and delivery channels live in the external monitoring account until an authenticated provider integration is added. If the whole app or database is down, its own admin screen may also be inaccessible.

Vercel runtime logs and Observability are complementary error/performance diagnostics after the app is deployed. They are not replaced by the health endpoint.

## Visitor analytics

1. Create the school's GA4 property and web data stream for the official website.
2. **Disable Enhanced Measurement on this stream**, including automatic history-based pageviews, outbound clicks, form interactions, scroll and file-download events. This integration deliberately sends only controlled manual public pageviews; automatic collection must not be enabled alongside it.
3. Add the `G-...` measurement ID as `NEXT_PUBLIC_GA_MEASUREMENT_ID` in Vercel and redeploy. It is a public identifier, not a service key.
4. Analytics loads only after consent, in a production build on `teamvillemontessorischool.com` or its `www` hostname. It does not load on localhost, preview deployments, portal subdomains or private portal paths. No public measurement ID means no analytics requests.
5. Manually generated pageviews omit query strings, inbound referrers, activation tokens, admission numbers, names and account IDs. Google Signals and advertising personalisation are disabled in configuration.
6. Validate an accepted public visit in GA Realtime/DebugView, then verify rejection and withdrawal in browser network tools before launch. Google account-side settings and delivery are not verified by source tests.

Visitor counts are measured estimates affected by consent, ad blockers, device changes and bots. They are not proof of an exact number of distinct people. Historical visits cannot be reconstructed by enabling analytics later. Google Analytics reports remain in its dashboard; the admin page links there and reports whether an ID is configured rather than displaying fabricated counts.

## Cookie choices

Public pages show equal accept/reject choices and a settings option. Essential sign-in cookies remain separate from optional analytics. The first-party `teamville_cookie_choice` preference is stored for 180 days; optional analytics is off until granted. The footer's Cookie settings button reopens preferences. Withdrawing consent disables Google collection, removes accessible analytics cookies and reloads the page if the tag was already active. No consent choice is requested again on private portal pages, and private pages do not load analytics.

The contact page loads its Google Maps iframe only after the visitor selects Load Google map. TikTok and Schoolcube are external sites with separate policies. `/cookies` describes the actual implemented behaviour; it is not a claim of legal certification.

## Search setup

- Public pages have distinct titles/descriptions, official-domain canonical links, social share metadata and a school logo favicon.
- The home page includes School structured data using the supplied address and contact details, without fabricated ratings or examination claims.
- `/sitemap.xml` lists public routes only. `/robots.txt` discourages crawling portal, API, demo and administrative routes; authentication and noindex metadata provide separate protections. Robots rules are not access control.
- Public canonical URLs default to the purchased domain, even when the local environment uses localhost. Set `NEXT_PUBLIC_SITE_URL=https://teamvillemontessorischool.com` for the live website.
- Create a Search Console Domain property and add Google's verification TXT record at the active DNS provider, or use an HTML verification token for a URL-prefix property through `GOOGLE_SITE_VERIFICATION`. The configured tag is not proof that Google verified ownership.
- After the domain is live, verify ownership, submit the sitemap and inspect key URLs. Sitemap submission and structured data do not guarantee indexing or rankings. Confirm the school's Google Business Profile separately if desired.

Production keys, analytics account setup, DNS verification, uptime monitoring and alert delivery still need configuring. The current work does not change Namecheap DNS or purchase services.

References: [Google manual pageviews](https://developers.google.com/analytics/devguides/collection/ga4/views), [Google privacy controls](https://developers.google.com/tag-platform/security/concepts/privacy), [Google sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview), [Vercel Observability](https://vercel.com/docs/observability), [UptimeRobot](https://uptimerobot.com/).
