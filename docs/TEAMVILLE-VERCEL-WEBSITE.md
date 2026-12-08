# Deploy the Teamville public website first

The agreed stack is Vercel for the website and portal, Supabase for the future portal database/authentication, and Namecheap for the registered domain. Namecheap trial hosting is currently being used for email through Roundcube. No Netlify service is needed for the new deployment.

The main workspace contains other school applications and points to a Skyward Git remote. Do not import or push the whole workspace as the Teamville website.

Run `node scripts/prepare-teamville-vercel.mjs` to prepare a standalone public-website source directory under `artifacts`. The path is recorded in `artifacts/teamville-vercel-website-path.txt`. Only allowlisted public pages, components, contact/profile details and supplied public images are copied. No `.env.local`, SQLite database, historical result CSV, staff/pupil portal or legacy school application is included.

Once the owner has signed up to Vercel and connected their intended GitHub account:

1. Create a dedicated Teamville website repository and push the prepared source, using the intended owner/account and repository visibility.
2. Import that repository in Vercel as a Next.js project. Root Directory is the repository root; build/output use Next.js defaults. The package has a minimal pinned dependency list.
3. Set `NEXT_PUBLIC_SITE_URL=https://teamvillemontessorischool.com`. No Supabase credentials are needed for the public website. Analytics and Google verification can remain blank.
4. Review the initial Vercel URL: public pages, images, mobile navigation, cookie choices, contact links and external Schoolcube entries. Confirm `/api/health`, `/robots.txt` and `/sitemap.xml`.
5. Add the purchased domain and its www alias in the Vercel project, then apply the project-specific DNS values at the active DNS provider. Preserve mail MX/SPF/DKIM/DMARC records and account for the hosting trial's expiry. Do not change nameservers merely to deploy the website.
6. Check website HTTPS and email send/receive after the domain change. Set up the external uptime monitor and Google accounts separately.

The site remains on the external Schoolcube portal links until the replacement portal is deployed and approved. This document does not establish that any Vercel account, GitHub repository, deployment or DNS change has been completed.

Subsequent deployment status is recorded in TEAMVILLE-DEPLOYMENT.md. The public site is deployed and now uses Supabase for its Contact/Admissions enquiry form. Future deployments need the three server-only TEAMVILLE_* enquiry variables documented in TEAMVILLE-WEBSITE-ENQUIRIES.md. The replacement staff/pupil portal remains separate.
