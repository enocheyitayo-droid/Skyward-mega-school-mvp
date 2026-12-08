# Teamville website deployment

Deployed on 2 November 2026 (Africa/Lagos) under the school Vercel account admin@teamvillemontessorischool.com, scope teamville-montessori-school.

- Public website: https://teamville-school-website.vercel.app
- Project: https://vercel.com/teamville-montessori-school/teamville-school-website
- Deployment: dpl_4rbr2BjsqykEzNVw94a9LGXpQYZs (READY, production)
- Standalone source: artifacts/teamville-vercel-website-1793572251204

This was a CLI source deployment. No GitHub repository is connected, so Git pushes do not yet deploy automatically. The standalone directory has its own local Git repository; the main workspace's legacy Git remotes were not changed.

Verified anonymous HTTP 200 responses for the home, about, gallery, head-of-school, contact and cookies pages, robots.txt, sitemap.xml and /api/health. The school logo and head portrait return 200. Home metadata uses the official domain; no Google Analytics script is included before consent. /teamville-portal returns 404 as intended for this public-only package. No pupil records or portal database were uploaded.

## DNS connection

Both teamvillemontessorischool.com and www.teamvillemontessorischool.com are attached to the Vercel project. On 2 November 2026, authoritative Namecheap DNS lookups matched the records below and Vercel reported configured-correctly for both domains. The owner applied the DNS changes. HTTPS requests from this workstation timed out during that check, so end-to-end domain access still needs verification after propagation.

| Type | Host | Value |
| --- | --- | --- |
| A | @ | 216.198.79.1 |
| A | @ | 64.29.17.1 |
| CNAME | www | 6455c1be3334e2fe.vercel-dns-017.com |

Replace the existing conflicting website parking/redirect entries for @ and www. Preserve nameservers and all email records. No Namecheap DNS changes were made by the deployment commands. Recheck Vercel domain verification, HTTPS, redirects and mail delivery after DNS is updated.

Supabase is now connected for the website enquiry form (see the enquiry update below). The replacement portal, analytics account, Search Console and external uptime alerts remain separate follow-up work.

## Public page motion update

On 2 November 2026, production deployment dpl_7PWXk2LkcDYgrghEBXRr3hqsfZUW added a route-keyed logo curtain to the root layout for public website routes. It plays for initial visits and prefetched navigations, independently of the network-loading fallback. The home-only introductory curtain was removed to prevent overlapping intros. Hero and page entrance animations now follow the logo reveal. Reduced-motion users bypass the decorative curtain; the continuous values strip retains its existing behaviour.

The standalone source and the main website source contain the same change; the preparation script includes the new component and stylesheet for future exports. No portal or pupil-data files were added to the deployment.

Verification: lint and production build passed. Headless Edge checks against the live production alias passed at 1280px and 390px: logo on direct entry, logo replay on Gallery and Contact navigation, correct separate page destinations, continuously moving school values, no pause button and no browser errors. Reduced-motion verification passed: the curtain clears and spinning is disabled.

The owner subsequently requested removal of the text “Opening Teamville…”. It was removed from both the decorative page-transition curtain and the network-loading fallback; the logo animation and school name remain.

## Contact and admissions enquiry form

Production deployment dpl_5HZkFuPmFZAsrqRTqK3fwMrf3Msz added the enquiry form to Contact and Admissions. Vercel production secrets connect the server endpoint to the school's existing Supabase project bhruwbwvizegjqzrhxab. No pupil records were imported and no teacher accounts were created in this change.

Six request/database security tests passed. Desktop and mobile browser checks passed, including preserving the form on server failure. A live mobile browser submission returned HTTP 201 and displayed confirmation. A retry returned HTTP 201 and the database still held exactly one test record. That test record was then removed. A direct anonymous API read was denied. Automatic email notification remains unconfigured; authorised school database operators can review public.website_enquiries in Supabase Table Editor. See TEAMVILLE-WEBSITE-ENQUIRIES.md for details.

## Private pupil pilot and mobile website fix

Current production deployment: dpl_3mkLGjyChq5R8CCEQFfHsuwa3AWw. The /school pilot now reads 91 private pupil profiles and 273 unpublished historical records from Supabase. Primary Grades 1–4 advance by one current grade; historical classes remain unchanged and early-years/leaver placements await confirmation. See TEAMVILLE-PUPIL-DASHBOARD.md for the authentication, RLS, import and review boundaries. Normal portal reads use the signed-in user's JWT and low-privilege project key, not the server secret.

The owner-requested slim blue Bodija/School portal strip was removed from the public website; the main navigation remains. Gallery dialogs now centre inside the dynamic viewport with safe-area margins, contain the image and caption, and prevent background scrolling while open. Live checks passed at 390×844, 844×390 and 1280×850, including close and scroll restoration. The previously supplied photographs were not edited.
